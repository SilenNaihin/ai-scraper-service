"""
Content scraper implementation.

This module contains the content scraper implementation of the
ScrapeInterface, handling webpage content extraction and optional
markdown conversion.
"""

from dataclasses import dataclass
from typing import Any
from urllib.parse import urljoin, urlparse

from playwright.async_api import Page, Response, TimeoutError as PlaywrightTimeoutError
from markdownify import markdownify as md
from bs4 import BeautifulSoup, Tag

from scraper_interface import ScrapeInterface, PageDetails
from scrapers.content_scraper_args import ContentSpecificArgs, parse_content_specific_args
from scraper_engine_args import ArgumentsContainer, GeneralScrapeArgs


@dataclass
class Link:
    """Represents a link extracted from webpage content."""
    text: str | None
    href: str
    display_type: str
    
    def to_json(self) -> dict:
        return {
            "text": self.text,
            "href": self.href,
            "display_type": self.display_type,
        }


@dataclass
class ContentWorkUnit:
    url: str


@dataclass
class ContentResult:
    url: str
    title: str | None
    html_content: str
    markdown_content: str | None
    links: list[Link]
    
    def to_json(self) -> dict:
        return {
            "url": self.url,
            "title": self.title,
            "html_content": self.html_content,
            "markdown_content": self.markdown_content,
            "links": [link.to_json() for link in self.links],
        }


class ContentScraper(ScrapeInterface[ContentWorkUnit, ContentResult, ContentSpecificArgs]):
    """
    Content scraper implementation.
    
    Handles the extraction of HTML content from webpages, with optional
    markdown conversion. Designed for single-page content extraction.
    """
    
    def calculate_ideal_maximum_num_units_per_tab(self) -> int:
        return 1
    
    def warmed_profile_dir_name(self) -> str:
        """Content scraper profiles are stored in the 'general-scraping' directory."""
        return "general-scraping"
    
    async def build_initial_url(self, args: ArgumentsContainer[ContentSpecificArgs]) -> str:
        return args.specific.url
    
    async def is_page_valid(self, page: Page, response: Response | None) -> bool:
      return response is not None and response.status == 200
    
    async def discover_work_units(self, initial_page: PageDetails, args: ArgumentsContainer[ContentSpecificArgs]) -> list[ContentWorkUnit]:
        """
        Simple scrapes only use one page, so we return only a single work unit.
        """
        return [ContentWorkUnit(url=args.specific.url)]
    
    async def process_work_unit(
        self, 
        page: PageDetails, 
        unit: ContentWorkUnit, 
        args: ArgumentsContainer[ContentSpecificArgs]
    ) -> ContentResult:
        """
        Process a content scraping work unit to extract webpage content.
        
        Extracts HTML content from the page and optionally converts to markdown
        based on the extraction settings.
        """
        # Handle dry run mode
        if args.common.is_dry_run or page.has_dummy_page():
            # Return dummy content for testing
            dummy_links = [
                Link(text="Home", href="https://example.com/", display_type="REGULAR_LINK"),
                Link(text="About", href="https://example.com/about", display_type="REGULAR_LINK"),
                Link(text="Contact", href="https://example.com/contact", display_type="REGULAR_LINK"),
            ]
            return ContentResult(
                url=unit.url,
                title="Dummy Page Title",
                html_content="<html><body><h1>Dummy Content</h1><p>This is dummy content for testing.</p></body></html>",
                markdown_content="# Dummy Content\n\nThis is dummy content for testing.",
                links=dummy_links,
            )
        
        # Ensure we have a real page for scraping
        if not isinstance(page.instance, Page):
            raise ValueError("Cannot process work unit from DummyPage outside of dry run mode")
            
        real_page = page.instance

        try:
            # Extract page title
            title = None
            try:
                title_element = await real_page.query_selector('title')
                if title_element:
                    title = await title_element.text_content()
                    if title:
                        title = title.strip()
            except:
                pass
            
            # Extract HTML content
            html_content = await real_page.content()
            
            # Preprocess HTML for both markdown conversion and link extraction
            cleaned_html = self._preprocess_html(html_content)
            
            # Extract links from the cleaned HTML
            links = self._extract_links(cleaned_html, unit.url)
            
            # Convert to markdown using the cleaned HTML
            markdown_content = self._convert_html_to_markdown(html_content)
            
            return ContentResult(
                url=unit.url,
                title=title,
                html_content=html_content,
                markdown_content=markdown_content,
                links=links,
            )
            
        except PlaywrightTimeoutError:
            raise Exception(f"Timeout while loading page: {unit.url}")
        except Exception as e:
            raise Exception(f"Error extracting content from {unit.url}: {str(e)}")
    
    def _resolve_url(self, base_url: str, link_url: str) -> str | None:
        """Resolve a potentially relative URL to an absolute URL."""
        try:
            link_url = link_url.strip()
            parsed_link = urlparse(link_url)
            
            if parsed_link.scheme in ('http', 'https'):
                return link_url
            
            # If it's a fragment-only link, append to base URL
            if link_url.startswith('#'):
                base_parsed = urlparse(base_url)
                return f"{base_parsed.scheme}://{base_parsed.netloc}{base_parsed.path}{link_url}"
            
            return urljoin(base_url, link_url)
        except Exception:
            return None
    
    def _preprocess_html(self, html_content: str) -> str:
        """Preprocess HTML to extract body content and remove scripts/styles."""
        try:
            soup = BeautifulSoup(html_content, 'html.parser')
            
            # Extract only the body content, fallback to full document if no body
            body = soup.find('body')
            if body:
                soup = BeautifulSoup(str(body), 'html.parser')
            
            # Remove script tags
            for script in soup.find_all('script'):
                script.decompose()
            
            # Remove style tags
            for style in soup.find_all('style'):
                style.decompose()
            
            # Remove inline style attributes
            for element in soup.find_all(attrs={'style': True}):
                if isinstance(element, Tag) and 'style' in element.attrs:
                    del element.attrs['style']
            
            return str(soup)
            
        except Exception as e:
            # If preprocessing fails, return original content as fallback
            print(f"Warning: HTML preprocessing failed: {e}")
            return html_content
    
    def _extract_links(self, cleaned_html: str, base_url: str) -> list[Link]:
        """
        Extract all webpage-navigable links from the cleaned HTML content.
        This is very useful when writing an agentic crawler for enriching details about
        a person or company.
        """
        links: list[Link] = []
        
        try:
            soup = BeautifulSoup(cleaned_html, 'html.parser')
            
            # Find all anchor tags with href attributes
            for anchor in soup.find_all('a', href=True):
                assert isinstance(anchor, Tag)
                    
                href_attr = anchor.get('href')
                if not href_attr:
                    continue
                    
                href = str(href_attr).strip()
                
                if not href or href.startswith(('javascript:', 'mailto:', 'tel:', 'ftp:', 'file:')):
                    continue
                
                absolute_url = self._resolve_url(base_url, href)
                if not absolute_url:
                    continue
                
                text: str | None = anchor.get_text(strip=True) or None
                img = anchor.find('img')

                # Prioritize regular links - only mark as image only if there is no text.
                if text:
                    display_type = "REGULAR_LINK"
                elif img:
                    display_type = "IMAGE_ONLY"
                else:
                    display_type = "UNKNOWN"
                
                links.append(Link(text=text, href=absolute_url, display_type=display_type))
                
        except Exception as e:
            print(f"Warning: Link extraction failed: {e}")
            return []
        
        return links
    
    def _convert_html_to_markdown(self, html_content: str) -> str:
        # Preprocess HTML to extract body and remove scripts/styles
        cleaned_html = self._preprocess_html(html_content)
        
        # Configure markdownify to handle common HTML elements properly
        markdown_content = md(
            cleaned_html,
            # Strip unnecessary tags but keep structure
            strip=['meta', 'link', 'head'],  # Remove script/style from strip list since we handle them in preprocessing
            # Heading style
            heading_style='ATX',  # Use # style headings
            # Bullet style for lists
            bullets='-',
            # Don't escape markdown characters in code blocks
            escape_misc=False,
        )
        
        return markdown_content
    
    def parse_impl_specific_args(self, data: Any, common_args: GeneralScrapeArgs) -> ArgumentsContainer[ContentSpecificArgs]:
        specific_args = parse_content_specific_args(data)
        return ArgumentsContainer(common=common_args, specific=specific_args)
