import aiohttp
import asyncio
from typing import Any


async def send_post(
    session: aiohttp.ClientSession, url: str, data: dict[str, Any], index: int
) -> None:
    """
    Sends a single POST request and prints the response status and body.

    :param session: The aiohttp ClientSession object.
    :param url: The URL to send the POST request to.
    :param data: The JSON payload to send in the POST request.
    :param index: The index of the request (for identification).
    """
    try:
        # await asyncio.sleep(0.5 * index)
        print(f"Sending request {index}")
        async with session.post(url, json=data) as response:
            status: int = response.status
            response_text: str = await response.text()
            print(f"Request {index}: Status {status}")
            print(f"Request {index}: Response {response_text}\n")
    except Exception as e:
        print(f"Request {index}: An error occurred: {e}")


async def main() -> None:
    url: str = "http://localhost:5000"

    queries: list[str] = [
        "Java developer",
        "Python developer",
        "JavaScript dev",
        "web dev",
        "Frontend developer",
        "Attorney",
        "Custodian",
        "Backend dev",
        "Android dev",
        "Teacher",
    ]

    payloads = [
        {
            "searching_for": query,
            "dry_run": True,
            "posted_within": "1-day",
            "distance_from_location": "anywhere",
        }
        for query in queries
    ]

    async with aiohttp.ClientSession() as session:
        await asyncio.gather(
            *[
                send_post(session, url, payload, index)
                for index, payload in enumerate(payloads)
            ]
        )


if __name__ == "__main__":
    asyncio.run(main())
