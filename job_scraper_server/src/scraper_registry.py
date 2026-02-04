"""
Scraper implementation registry.

Provides a lightweight registry that maps scraper identifiers to their
instantiated scraper implementations.
"""

from typing import Dict
from scraper_interface import ScrapeInterface


class ScraperRegistry:
    def __init__(self):
        self._scrapers: Dict[str, ScrapeInterface] = {}

    def register_scraper(self, scraper_type: str, scraper: ScrapeInterface):
        self._scrapers[scraper_type] = scraper

    def get_scraper(self, scraper_type: str) -> ScrapeInterface:
        try:
            return self._scrapers[scraper_type]
        except KeyError:
            raise ValueError(f"Unknown scraper type: {scraper_type}")

    def get_available_types(self) -> list[str]:
        return list(self._scrapers.keys())

    def is_registered(self, scraper_type: str) -> bool:
        return scraper_type in self._scrapers
