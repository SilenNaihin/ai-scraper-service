from uuid import UUID, uuid4
from quart import Quart, request
import asyncio
from multiprocessing import cpu_count

from dotenv import load_dotenv
from llm_client import OpenAIClient
from scraper_init import (
    AwsProxyConfig,
    ScraperDetails,
    ScraperInitArgs,
    init_scraper_then,
)
from scraper_engine import ScrapeQueueManager
from captcha_solver import CaptchaSolverInterface
from captcha_solver.capsolver_impl import CapSolver
from scraper_types import GeneralScrapeResponse, GeneralScrapeFailure
from scraper_engine_args import ArgumentsContainer, parse_general_engine_args
from scraper_registry import ScraperRegistry
from scrapers.google_jobs_scraper import GoogleJobsScraper
from scrapers.content_scraper import ContentScraper
from selector_healing import HealingCoordinator
from selector_healing.llm_healer import LLMHealer, MockLLMHealer
import os
import sys
import boto3
import json
import signal
import contextlib
from botocore.exceptions import ClientError

load_dotenv()

# Global configuration loaded once at startup
global_is_debug_mode: bool = bool(os.getenv("DEBUG_MODE_ON"))


def init_healing_system() -> HealingCoordinator | None:
    if os.getenv("ENABLE_SELECTOR_HEALING", "false").lower() != "true":
        return None
    
    if OpenAIClient.are_prerequisites_satisfied():
        healer = LLMHealer(OpenAIClient())
        print("✨ Selector healing enabled with OpenAI")
    elif global_is_debug_mode:
        healer = MockLLMHealer()
        print("✨ Selector healing enabled with mock (set OPENAI_API_KEY for production)")
    else:
        raise ValueError(
            "Selector healing is enabled (ENABLE_SELECTOR_HEALING=true) but OPENAI_API_KEY is not set. "
            "Either provide OPENAI_API_KEY or disable healing by setting ENABLE_SELECTOR_HEALING=false."
        )
    
    return HealingCoordinator(
        llm_healer=healer,
        max_retry_attempts=3,
        enable_healing=True
    )


global_healing_coordinator: HealingCoordinator | None = init_healing_system()

app = Quart(__name__)
scrape_queue_manager: ScrapeQueueManager
captcha_solver: CaptchaSolverInterface
scraper_registry = ScraperRegistry()
scraper_registry.register_scraper("google_jobs", GoogleJobsScraper(healing_coordinator=global_healing_coordinator))
scraper_registry.register_scraper("content", ContentScraper())


def make_error_dict(
    message: str, scrape_id: UUID, batch_id: str | None, from_definition_id: int | None
) -> dict:
    return GeneralScrapeFailure(
        message=message,
        batch_id=batch_id,
        scrape_id=scrape_id,
        from_definition_id=from_definition_id,
        custom_data=None,
        callback_url=None
    ).to_json()


@app.post("/scrape/<scraper_name>")
async def do_scrape(scraper_name: str) -> tuple[dict, int]:
    scrape_queue_manager.increment_lock()

    try:
      scrape_id: UUID = uuid4()
      data = await request.get_json()
      if data is None:
          return (
              make_error_dict(
                  "Must specify a request body.",
                  scrape_id,
                  batch_id=None,
                  from_definition_id=None,
              ),
              400,
          )
      
      # Get scraper implementation from registry
      if not scraper_registry.is_registered(scraper_name):
          return (
              make_error_dict(
                  f"Unknown scraper type: {scraper_name}. Available scrapers: {', '.join(scraper_registry.get_available_types())}",
                  scrape_id,
                  batch_id=None,
                  from_definition_id=None,
              ),
              400,
          )
      
      try:
          scraper_impl = scraper_registry.get_scraper(scraper_name)
          
          # Parse general engine arguments centrally
          common_args = parse_general_engine_args(data, global_is_debug_mode)
          
          # Use scraper implementation to parse implementation-specific arguments
          args = scraper_impl.parse_impl_specific_args(data, common_args)
      except ValueError as err:
          return (
              make_error_dict(
                  err.args[0], scrape_id, batch_id=None, from_definition_id=None
              ),
              400,
          )
      except Exception as err:
          return (
              make_error_dict(
                  f"Failed to create scraper instance for '{scraper_name}': {str(err)}",
                  scrape_id, 
                  batch_id=None, 
                  from_definition_id=None
              ),
              500,
          )

      # Use the generic engine with the selected scraper implementation
      future = await scrape_queue_manager.enqueue_scrape_generic(
          args=args,
          scraper_impl=scraper_impl,
          scrape_id=scrape_id,
      )
      result: GeneralScrapeResponse = await future

      response_status: int = 500 if result.is_error() else 200
      return result.to_json(), response_status
    finally:
        scrape_queue_manager.decrement_lock()


@app.get("/status")
async def ping_running_state():
    return {
        "can_shut_down": not scrape_queue_manager.is_in_progress(),
        "full_info": scrape_queue_manager.status_dict(),
        "metadata": scrape_queue_manager.public_scraper_metadata()
      }


@app.get("/list-scrapers")
async def list_scrapers() -> dict:
    available_scrapers = scraper_registry.get_available_types()
    
    return {
        "available_scrapers": available_scrapers,
        "count": len(available_scrapers)
    }


async def run_with_graceful_shutdown(consumer_task, server_task):
    """Handle graceful shutdown on SIGINT/SIGTERM signals."""
    loop = asyncio.get_running_loop()
    shutdown_event = asyncio.Event()

    def _request_shutdown():
        shutdown_event.set()

    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, _request_shutdown)
        except NotImplementedError:
            pass

    shutdown_waiter = asyncio.create_task(shutdown_event.wait())
    await asyncio.wait({server_task, shutdown_waiter}, return_when=asyncio.FIRST_COMPLETED)

    shutdown_event.set()

    if not server_task.done():
        server_task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await server_task

    consumer_task.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await consumer_task


# This is run only once. It initializes the server and its services.
async def run_server(new_scraper: ScraperDetails):
    global scrape_queue_manager
    global captcha_solver

    captcha_solver = CapSolver()
    scrape_queue_manager = ScrapeQueueManager(new_scraper, captcha_solver)
    
    consumer_task = asyncio.create_task(scrape_queue_manager.start_consumer())
    # Seems like HyperCorn production server is used automatically when not in debug mode.
    # https://pypi.org/project/Hypercorn/
    server_task = asyncio.create_task(
        app.run_task(
          debug=global_is_debug_mode,
          host=os.getenv("HOST") or "127.0.0.1",
          port=int(os.getenv("PORT") or 8000)
        )
    )

    await run_with_graceful_shutdown(consumer_task, server_task)


def _require_int_from(value: str, from_key: str) -> int:
    try:
        return int(value)
    except TypeError as err:
        raise TypeError(f'Invalid {from_key} provided: "{str(err)}"')


def get_max_tabs() -> int:
    key: str = "MAX_TABS"
    max_tabs_str: str | None = os.getenv(key)
    if not max_tabs_str:
        return max(1, cpu_count() // 2)
    return _require_int_from(max_tabs_str, key)


def get_ideal_jobs_per_tab() -> int:
    key: str = "JOBS_PER_TAB"
    jobs_per_tab: str | None = os.getenv(key)
    if jobs_per_tab:
        return _require_int_from(jobs_per_tab, key)
    return 50


def require_env(var_name: str) -> str:
    result = os.getenv(var_name)
    if result is None:
        raise ValueError(
            f"The environment variable '{var_name}' is required, but isn't present."
        )
    return result


if __name__ == "__main__":
    try:
        max_tabs: int = get_max_tabs()
        jobs_per_tab: int = get_ideal_jobs_per_tab()
    except (TypeError, ValueError) as err:
        print(str(err), file=sys.stderr)
        exit()

    is_aws = os.getenv("RUNTIME_ENV") == "aws"
    aws_proxy_config: AwsProxyConfig | None = None

    if is_aws:
        secret_name = require_env("AWS_PROXY_SECRET_NAME")
        region_name = require_env("AWS_REGION_NAME")
        client = boto3.client(service_name="secretsmanager", region_name=region_name)

        try:
            # https://boto3.amazonaws.com/v1/documentation/api/latest/reference/services/secretsmanager/client/get_secret_value.html
            secret_response = json.loads(
                client.get_secret_value(SecretId=secret_name)["SecretString"]
            )
            aws_proxy_config = AwsProxyConfig(
                username=secret_response["username"],
                password=secret_response["password"],
            )
        except ClientError as err:
            print(
                f'Failed to start application - unable to retrieve secret: "{str(err)}"'
            )
            raise err

    print(f"Launching scraper server with tab limit {max_tabs} and ideal max {jobs_per_tab} jobs per tab.")

    asyncio.run(
        init_scraper_then(
            ScraperInitArgs(
                debug_mode=global_is_debug_mode,
                aws_proxy_config=aws_proxy_config,
                max_tabs=max_tabs,
                ideal_num_per_tab=jobs_per_tab,
            ),
            run_server,
        )
    )
