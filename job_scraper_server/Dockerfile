# This image includes system dependencies necessary to run playwright's
# headless browsers. Can't use the regular python:3.12-slim
# image because it doesn't include those.
# See https://playwright.dev/python/docs/docker
# TODO: Build custom image which uses the latest LTS Python version.
FROM mcr.microsoft.com/playwright/python:v1.44.0-jammy

# These are separate layers earlier in the Dockerfile in order
# to avoid reinstalling dependencies every time a source file is changed.
COPY pyproject.toml /scraper/
RUN pip install uv \
  && cd /scraper \
  && uv sync --frozen \
  && uv run playwright install

COPY src/*.py /scraper/
WORKDIR /scraper

# TODO: Might make these secret files in Docker compose.
COPY private_config/proxy_config.json private_config/user_agents.json private_config/

ARG FOR_RUNTIME

ENV HOST="0.0.0.0"
ENV RUNTIME_ENV=${FOR_RUNTIME}

EXPOSE 5000

# Using ENTRYPOINT instead of CMD ensures these won't be overwritten
# when using `docker run`.
ENTRYPOINT [ "uv", "run", "python", "server.py" ]