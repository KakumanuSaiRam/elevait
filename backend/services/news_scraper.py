"""
News Scraper -- fetches career/job news from Google News RSS feeds (free, no API key).
Uses httpx for HTTP requests (handles SSL properly) and feedparser for RSS parsing.
"""

import feedparser
import re
import hashlib
import logging
import ssl
import httpx
from typing import List, Dict
from urllib.parse import quote_plus

logger = logging.getLogger(__name__)


class NewsScraper:
    """Scrape career/job news from Google News RSS feeds (free, no API key)."""

    BASE_URL = "https://news.google.com/rss/search"

    def __init__(self):
        self._client = httpx.Client(
            timeout=15,
            follow_redirects=True,
            verify=False,  # Google News RSS is safe, skip SSL verify for macOS compat
            headers={
                "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"
            },
        )

    def fetch_news(self, query: str = "job market hiring", count: int = 20) -> List[Dict]:
        """Fetch news articles for a query from Google News RSS."""
        encoded_query = quote_plus(query)
        url = f"{self.BASE_URL}?q={encoded_query}&hl=en-US&gl=US&ceid=US:en"
        try:
            response = self._client.get(url)
            response.raise_for_status()
            feed = feedparser.parse(response.text)

            articles = []
            for entry in feed.entries[:count]:
                source_title = ""
                if hasattr(entry, "source") and isinstance(entry.source, dict):
                    source_title = entry.source.get("title", "")
                elif hasattr(entry, "source") and hasattr(entry.source, "title"):
                    source_title = entry.source.title
                else:
                    source_title = self._extract_source(entry.get("title", ""))

                article = {
                    "id": hashlib.md5(entry.get("link", "").encode()).hexdigest()[:12],
                    "title": self._clean_html(entry.get("title", "")),
                    "source": source_title,
                    "url": entry.get("link", ""),
                    "published": entry.get("published", ""),
                    "summary": self._clean_html(
                        entry.get("summary", entry.get("description", ""))
                    )[:300],
                    "category": "general",
                }

                # Try to extract image from entry
                image_url = ""
                # Check media_content
                if hasattr(entry, 'media_content') and entry.media_content:
                    image_url = entry.media_content[0].get('url', '')
                # Check media_thumbnail
                elif hasattr(entry, 'media_thumbnail') and entry.media_thumbnail:
                    image_url = entry.media_thumbnail[0].get('url', '')
                # Check enclosures
                elif hasattr(entry, 'enclosures') and entry.enclosures:
                    for enc in entry.enclosures:
                        if enc.get('type', '').startswith('image'):
                            image_url = enc.get('href', enc.get('url', ''))
                            break
                # Try to extract from summary HTML
                if not image_url:
                    img_match = re.search(r'<img[^>]+src=["\']([^"\']+)["\']', entry.get("summary", ""))
                    if img_match:
                        image_url = img_match.group(1)

                article["image"] = image_url

                articles.append(article)

            logger.info("Fetched %d articles for query '%s'", len(articles), query)
            return articles

        except Exception as e:
            logger.error("News fetch failed for '%s': %s", query, e)
            return []

    def fetch_role_news(
        self, target_role: str, current_role: str = "", count: int = 15
    ) -> Dict:
        """Fetch categorized news: general + role-specific."""
        results = {
            "trending": self.fetch_news("tech jobs hiring trends 2026", count=8),
            "target_role": (
                self.fetch_news(f"{target_role} jobs hiring career", count=count)
                if target_role
                else []
            ),
            "current_role": (
                self.fetch_news(f"{current_role} career growth opportunities", count=8)
                if current_role
                else []
            ),
            "skills": self.fetch_news("upskilling career development technology", count=6),
        }
        return results

    def _clean_html(self, text: str) -> str:
        """Strip HTML tags from RSS content."""
        return re.sub(r"<[^>]+>", "", text).strip()

    def _extract_source(self, title: str) -> str:
        """Extract source from title like 'Headline - Source Name'."""
        parts = title.rsplit(" - ", 1)
        return parts[-1].strip() if len(parts) > 1 else ""
