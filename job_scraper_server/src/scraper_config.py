import json
import sys
from playwright.async_api import ProxySettings
from dataclasses import dataclass
from typing import Any


@dataclass
class ProxyProfile:
    username: str
    password: str
    url: str

    def to_proxy_settings(self) -> ProxySettings:
        return {
            "username": self.username,
            "password": self.password,
            "server": self.url,
        }


@dataclass
class ProxyConfig:
    profiles: list[ProxyProfile]


def get_assert_str(some_dict: dict, key: str) -> str:
    return str(some_dict[key])


def map_proxy_profile(raw_json: dict, default_username: str | None, default_password: str | None) -> ProxyProfile:
    username: str | None = raw_json.get("username") or default_username 
    if username is None:
        raise ValueError("Encountered proxy username without a value.")

    password: str | None = raw_json.get("password") or default_password 
    if password is None:
        raise ValueError("Encountered proxy password without a value.")

    return ProxyProfile(
        username=username,
        password=password,
        url=get_assert_str(raw_json, "url"),
    )


def _read_json_file(file_path: str) -> Any:
    try:
        with open(file_path, "r") as file:
            return json.load(file)
    except FileNotFoundError:
        print(f"Error: The file {file_path} was not found.", file=sys.stderr)
        raise
    except json.JSONDecodeError:
        print(f"Error: The file {file_path} contains invalid JSON.", file=sys.stderr)
        raise


def read_user_agents(file_path: str) -> list[str]:
    raw_json = _read_json_file(file_path)
    if not isinstance(raw_json, list):
        raise TypeError(
            f"The user agents file at {file_path} doesn't contain a list of user agents."
        )

    for maybe_ua_string in raw_json:
        if not isinstance(maybe_ua_string, str):
            raise TypeError(
                f"The user agents file at {file_path} must contain only a list of strings."
            )

    return raw_json


def read_proxy_config(
    file_path: str,
    default_username: str | None = None,
    default_password: str | None = None,
) -> ProxyConfig:
    raw_json = _read_json_file(file_path)
    return ProxyConfig(profiles=list(map(lambda prof_list : map_proxy_profile(prof_list, default_username, default_password), raw_json["profiles"])))
