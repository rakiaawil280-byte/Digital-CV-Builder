"""Supabase client (lazily initialised, server-side only)."""

import time

import httpx
from supabase import create_client

import config

_client = None


def get_client():
    """Returns the shared sync Supabase client. Raises RuntimeError if not configured."""
    global _client
    if _client is None:
        if not config.Config.SUPABASE_URL or not config.Config.SUPABASE_KEY:
            raise RuntimeError("Supabase is not configured.")
        _client = create_client(config.Config.SUPABASE_URL, config.Config.SUPABASE_KEY)
    return _client


def retry(fn, retries=4):
    """Runs a Supabase/PostgREST call, retrying transient network errors.

    httpx can raise WSAEWOULDBLOCK-style read errors on Windows (connection
    reuse glitch). Those are safe to retry since PostgREST calls are idempotent
    for reads and upserts performed by this app."""
    last = None
    for attempt in range(retries):
        try:
            return fn()
        except (httpx.ReadError, httpx.ConnectError, httpx.RemoteProtocolError) as exc:
            last = exc
            if attempt == retries - 1:
                break
            time.sleep(0.4 * (attempt + 1))
    raise last