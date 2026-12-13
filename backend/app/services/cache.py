import json
import logging
from typing import Any

import redis

from app.config import settings

logger = logging.getLogger(__name__)

# Dedicated Redis database for API caching.
CACHE_REDIS_URL = settings.redis_url.rsplit("/", 1)[0] + "/2"

cache_client = redis.Redis.from_url(
    CACHE_REDIS_URL,
    decode_responses=True,
    socket_connect_timeout=2,
    socket_timeout=2,
)


def get_cache(key: str) -> Any | None:
    """Retrieve a cached JSON value."""
    try:
        value = cache_client.get(key)
        if value is None:
            return None
        return json.loads(value)
    except (redis.RedisError, json.JSONDecodeError):
        logger.exception("Redis cache read failed")
        return None


def set_cache(key: str, value: Any, ttl: int = 300) -> None:
    """Store a JSON value with a time-to-live."""
    try:
        cache_client.setex(
            key,
            ttl,
            json.dumps(value, default=str),
        )
    except (redis.RedisError, TypeError):
        logger.exception("Redis cache write failed")


def delete_cache(key: str) -> None:
    """Delete a specific cached value."""
    try:
        cache_client.delete(key)
    except redis.RedisError:
        logger.exception("Redis cache deletion failed")


def delete_cache_pattern(pattern: str) -> None:
    """Delete all cache keys matching a pattern."""
    try:
        keys = cache_client.scan_iter(match=pattern)
        for key in keys:
            cache_client.delete(key)
    except redis.RedisError:
        logger.exception("Redis cache invalidation failed")
