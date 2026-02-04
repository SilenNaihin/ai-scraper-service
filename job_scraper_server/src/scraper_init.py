from playwright.async_api import async_playwright, Browser
from typing import Callable, Coroutine
from dataclasses import dataclass
from scraper_config import ProxyConfig, read_user_agents, read_proxy_config


@dataclass
class AwsProxyConfig:
    username: str
    password: str


@dataclass
class ScraperInitArgs:
    debug_mode: bool
    max_tabs: int
    ideal_num_per_tab: int
    aws_proxy_config: AwsProxyConfig | None


@dataclass
class ScraperDetails:
    is_debug_mode: bool
    browser: Browser
    user_agents: list[str]
    proxy_config: ProxyConfig
    max_tabs: int
    ideal_num_per_tab: int


async def init_scraper_then(
    args: ScraperInitArgs, run_app: Callable[[ScraperDetails], Coroutine]
):
    default_username: str | None = None
    default_password: str | None = None

    if args.aws_proxy_config:
        default_username = args.aws_proxy_config.username
        default_password = args.aws_proxy_config.password

    user_agents: list[str] = read_user_agents("private_config/user_agents.json")
    proxy_config: ProxyConfig = read_proxy_config(
        "private_config/proxy_config.json", default_username, default_password
    )

    assert len(proxy_config.profiles) > 0

    async with async_playwright() as playwright:
        # TODO: Profile warming system - Production improvements needed:
        # - Support parallel headless + headful browser instances for warming
        # - Consider using playwright server mode (launch_server/connect) for remote control
        # - Implement browser instance management that doesn't require global browser closure
        browser = await playwright.firefox.launch(
            headless=(args.aws_proxy_config is not None) or not args.debug_mode
        )

        # Chromium has to be initialized with a proxy for some reason when using different
        # contexts. Each context will override this proxy config.
        # browser = await playwright.chromium.launch(
        #     headless=not args.debug_mode, proxy={"server": "IGNORED"}
        # )

        await run_app(
            ScraperDetails(
                is_debug_mode=args.debug_mode,
                browser=browser,
                user_agents=user_agents,
                proxy_config=proxy_config,
                max_tabs=args.max_tabs,
                ideal_num_per_tab=args.ideal_num_per_tab,
            )
        )

        await browser.close()
