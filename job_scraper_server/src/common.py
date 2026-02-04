import re
from typing import Protocol

_BASIC_DOMAIN_REGEX = r"^((?!-)[A-Za-z0-9\-]{1,63}(?<!-)\.)+[A-Za-z]{2,6}$"


class JsonSerializable(Protocol):
    """Protocol for types that can be serialized to JSON."""
    def to_json(self) -> dict:
        """Convert the object to a JSON-serializable dictionary."""
        ...


def is_domain_format(maybe_domain: str) -> bool:
    if " " in maybe_domain:
        return False
    return re.match(_BASIC_DOMAIN_REGEX, maybe_domain) is not None


# TODO: Make actul tests for this.
if __name__ == "__main__":
    check_list: list[str] = [
        "someone.com",
        "these words.com",
        "subdomain.-example.com",
        "-example.com",
        "example-.com",
        "example-one.com",
        "noice-one.example-one.com",
        "sub.example.com",
        "subdomain.example.com",
        "subdomain.example.com.",
    ]
    for check in check_list:
        print(f"{check}\t\t-> {is_domain_format(check)}")
