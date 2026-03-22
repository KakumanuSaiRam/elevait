"""
Simple file-based JSON cache for job descriptions.
Stores scraped JDs to avoid re-scraping during development / rate-limit windows.
"""

import json
import os
import hashlib
import logging
from typing import List, Dict, Any, Optional
from datetime import datetime

logger = logging.getLogger(__name__)


class JDCache:
    """Read/write JSON files under a cache directory, keyed by role+location."""

    def __init__(self, cache_dir: str = "data/cached_jobs"):
        self.cache_dir = cache_dir
        os.makedirs(self.cache_dir, exist_ok=True)
        logger.info("JDCache initialised  cache_dir=%s", self.cache_dir)

    # ── helpers ──────────────────────────────────────────────────────────

    def _cache_key(self, role: str, location: str) -> str:
        """Deterministic filename from role + location."""
        raw = f"{role.strip().lower()}_{location.strip().lower()}"
        slug = raw.replace(" ", "_").replace("/", "_")
        short_hash = hashlib.md5(raw.encode()).hexdigest()[:8]
        return f"{slug}_{short_hash}.json"

    def _cache_path(self, role: str, location: str) -> str:
        return os.path.join(self.cache_dir, self._cache_key(role, location))

    # ── public API ───────────────────────────────────────────────────────

    def get(self, role: str, location: str) -> Optional[List[Dict[str, Any]]]:
        """Return cached job list or None if cache miss."""
        path = self._cache_path(role, location)
        if not os.path.exists(path):
            logger.debug("Cache miss  role=%s  location=%s", role, location)
            return None
        try:
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
            logger.info("Cache hit  role=%s  location=%s  jobs=%d", role, location, len(data.get("jobs", [])))
            return data.get("jobs", [])
        except (json.JSONDecodeError, IOError) as exc:
            logger.warning("Corrupt cache file %s: %s", path, exc)
            return None

    def put(self, role: str, location: str, jobs: List[Dict[str, Any]]) -> None:
        """Write job list to cache."""
        path = self._cache_path(role, location)
        payload = {
            "role": role,
            "location": location,
            "cached_at": datetime.utcnow().isoformat(),
            "count": len(jobs),
            "jobs": jobs,
        }
        try:
            with open(path, "w", encoding="utf-8") as f:
                json.dump(payload, f, indent=2, default=str)
            logger.info("Cached %d jobs  role=%s  location=%s  path=%s", len(jobs), role, location, path)
        except IOError as exc:
            logger.error("Failed to write cache %s: %s", path, exc)

    def list_cached(self) -> List[str]:
        """Return list of cached file names."""
        try:
            return [f for f in os.listdir(self.cache_dir) if f.endswith(".json")]
        except OSError:
            return []

    def clear(self) -> int:
        """Delete all cached files. Returns count deleted."""
        removed = 0
        for fname in self.list_cached():
            try:
                os.remove(os.path.join(self.cache_dir, fname))
                removed += 1
            except OSError:
                pass
        logger.info("Cleared %d cached files", removed)
        return removed
