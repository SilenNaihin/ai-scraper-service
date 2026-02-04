# Google Jobs Scraper

> Modified from <https://github.com/axsddlr/google_jobs_scraper>

## Requires

- Python 3.8 or higher
- [UV](https://docs.astral.sh/uv/) package manager

## Quick Start

For automatic setup, run the setup script:

```sh
./setup.sh
```

This interactive script will:

1. Install all Python dependencies
2. Install Playwright browsers
3. Copy `example.env` to `.env` for environment configuration
4. Create configuration directories
5. **Interactively prompt you to configure proxy settings**
6. Create user agent configuration
7. **Optionally start the server automatically after setup**

The setup script handles everything - just run it and follow the prompts!

## Manual Installation

1. Clone the repository
2. From the project root, run `uv sync` to install dependencies
3. Run `uv run playwright install` to install Playwright browsers
4. [Write private configuration files](#private-configuration)

## Private configuration

### Configure proxies

The scraper requires proxy settings to avoid being blocked by websites. For testing, you can get **10 free datacenter proxies** from [webshare.io](https://www.webshare.io/).

`<project-root-dir>/private_config/proxy_config.json`

Example configuration:

```json
{
  "profiles": [
    {
      "name": "webshare-la-1",
      "url": "http://username:password@142.111.48.xxx:7030",
      "host": "142.111.48.xxx",
      "port": 7030,
      "username": "yvgzi***",
      "password": "95fchbk36***",
      "notes": "Webshare DC proxy, Los Angeles, United States"
    }
  ]
}
```

> **Advanced Proxy Setup:** For production use or advanced anti-detection, see our [Proxy Stack Guide](how-proxies-work.md) which covers datacenter proxies vs scraping APIs, residential proxies, and managed rotation services.

### Configure user agents

> JSON list of user agents

`<project-root-dir>/private_config/user_agents.json`

```json
[
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.3",
  "More user agents..."
]
```

## Usage

> **Note:** The default port has been changed from 5000 to 8000 to avoid conflicts with macOS AirPlay functionality. You can still set a custom port using the `PORT` environment variable.

### Running the server

To start the scraper server:

```sh
uv run python src/server.py
```

### Running with environment variables

You can set environment variables for configuration:

```sh
DEBUG_MODE_ON=1 uv run python src/server.py
```

## Architecture & Execution Flow

When you run the scraper, you'll see output like:

```
Launching scraper server with tab limit 1 and ideal max 50 jobs per tab.
[2025-11-06 08:42:09 -0800] [27563] [INFO] Running on http://127.0.0.1:8000 (CTRL + C to quit)
```

### Startup Stack

The server initialization follows this sequence (see [`src/server.py`](src/server.py) and [`src/scraper_init.py`](src/scraper_init.py)):

1. **Environment Loading**: `.env` file is loaded for configuration variables
2. **Limit Parsing**:
   - `MAX_TABS` (default: half of CPU cores, minimum 1) - Hard upper limit for the number of concurrently open browser tabs.
   - `JOBS_PER_TAB` (default: 50) - Ideal maximum number of work units per tab before the engine tries to allocate multiple tabs for the same scrape task.
3. **Configuration Reading**:
   - [`private_config/user_agents.json`](src/scraper_config.py#L59) - Browser user agents for rotation
   - [`private_config/proxy_config.json`](src/scraper_config.py#L23) - Proxy server credentials
4. **Browser Launch**: Firefox browser is launched via Playwright:
   - **Headless mode** in production/AWS
   - **Headed mode** in debug mode for visual debugging
5. **Server Components**:
   - [`ScrapeQueueManager`](src/scraper_engine.py#L1216) - Manages scraping tasks and tab allocation
   - [`ScraperRegistry`](src/scraper_registry.py#L12) - Routes requests to specific scraper implementations
   - **Quart HTTP server** - Handles API requests on port 8000

### Execution Stack

When a scrape request is received at `/scrape/<scraper_name>`:

1. **Request Routing** ([`src/server.py:84`](src/server.py#L84)):

   - Request is validated and scraper implementation is looked up
   - Arguments are parsed (general engine args + scraper-specific args)

2. **Task Queuing** ([`src/scraper_engine.py:1216`](src/scraper_engine.py#L1216)):

   - Task is added to priority queue in `ScrapeQueueManager`
   - Background consumer processes the queue asynchronously

3. **Tab Management** ([`src/scraper_engine.py:191`](src/scraper_engine.py#L191)):

   - `TabManager` allocates browser tabs up to `MAX_TABS` limit
   - Each tab can process up to `JOBS_PER_TAB` work units

4. **Page Creation** ([`src/scraper_engine.py:704`](src/scraper_engine.py#L704)):

   - New browser context created with random proxy from config
   - User agent rotation applied
   - Warmed profiles loaded (if available)
   - Resource filtering applied (blocks images/fonts for performance)

5. **Scraping Execution** ([`src/scraper_engine.py:1062`](src/scraper_engine.py#L1062)):
   - Scraper implementation processes work units sequentially
   - Results are collected and errors handled
   - Browser contexts are closed after completion

### Available Scrapers

The server supports multiple scraper implementations via the `ScraperRegistry`:

| Scraper | Endpoint | Purpose |
|---------|----------|---------|
| `google_jobs` | `POST /scrape/google_jobs` | Extracts job listings from Google Jobs search results |
| `content` | `POST /scrape/content` | General-purpose page scraper for extracting content and links |

### Key Design Decisions

- **Firefox over Chromium**: Better proxy context handling, though Chromium support exists
- **Single tab default**: Reduces detection risk and memory usage for testing
- **Resource filtering**: Blocks media/fonts to improve performance and reduce bandwidth
- **Generic architecture**: Supports multiple scraper types (Google Jobs, page HTML/Markdown)through a registry pattern
- **Async processing**: Non-blocking request handling with background task processing

### Output

All jobs are saved to `output/jobs.json` in the current working directory. `jobs.json` contains
a single list of objects.

## API Endpoints

### POST /scrape/\<scraper_name\>

Execute a scraping task using the specified scraper implementation.

**Available scrapers**: `google_jobs`, `content`

### GET /status

Returns the current status of the scraper server, including whether it's safe to shut down.

```json
{
  "can_shut_down": true,
  "full_info": { /* detailed queue status */ },
  "metadata": { /* scraper metadata */ }
}
```

### GET /list-scrapers

Returns a list of available scraper implementations.

```json
{
  "available_scrapers": ["google_jobs", "content"],
  "count": 2
}
```

### Configuration

To enable captcha solving, you'll need a [CapSolver](https://www.capsolver.com/) API key. Set it in your environment:

```bash
CAPSOLVER_API_KEY=your-api-key-here
```

> **Note:** Captcha solving adds latency and cost to scraping operations. The system attempts to minimize captcha encounters through proxy rotation and browser fingerprint management.

## Running on AWS

> A Lambda function is used to launch instances dynamically. This just describes how
> to get the Docker image into the ECR registry. The Lambda, AMI, and instance user
> scripts handle the rest.

1. Authenticate against the remote docker registry.

```sh
# Make sure to use us-east-1 region, otherwise SSO will fail with an "invalid grant" error.
aws configure sso
# SSO login will give you a profile like this: MyRole-5409873250932847
# Use the profile to authenticate against ecr with Docker:
aws ecr get-login-password --region '<YOUR-REGION>' --profile '<PROFILE-FROM-SSO-CONFIG-LOGIN>' | docker login --username AWS --password-stdin '<YOUR-REGISTRY-ID>.dkr.ecr.<YOUR-REGION>.amazonaws.com/<IMAGE-NAME>:<IMAGE-TAG>'
```

2. `docker build --build-arg FOR_RUNTIME=aws -t scraper-aws .`
3. Tag and push the image as described in the ECR repository.

### AMI configuration

> The AMI `scraper-base-image` is already configured to run the scraper. Here is
> the user script defined in its launch template (with anonymized information).

```sh
#!/bin/bash
service start docker
docker pull '<YOUR-REGISTRY-ID>.dkr.ecr.<YOUR-REGION>.amazonaws.com/job-scraper:latest'

# TODO: Move keys into environment variables. They shouldn't be this available.
docker run -d -p 8000:8000 --restart unless-stopped --log-driver syslog --log-opt 'syslog-address=udp://<SYSLOG_SERVER_IP>:<SYSLOG_SERVER_PORT>' --log-opt mode=non-blocking -e "AWS_ACCESS_KEY_ID=<YOUR-ACCESS-KEY-ID>" -e "AWS_SECRET_ACCESS_KEY=<YOUR-ACCESS-SECRET>" -e 'AWS_REGION_NAME=<YOUR-REGION-NAME>' -e 'AWS_PROXY_SECRET_NAME=<YOUR-PROXY-SECRET-PATH>' --name scraper '<YOUR-REGISTRY-ID>.dkr.ecr.<YOUR-REGION>.amazonaws.com/job-scraper:latest'
```
