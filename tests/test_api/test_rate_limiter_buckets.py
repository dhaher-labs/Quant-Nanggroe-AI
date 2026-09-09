"""Limiter buckets keyed by Authorization fingerprint."""
from unittest.mock import AsyncMock

from fastapi import Response
from starlette.requests import Request

from quant_nanggroe.api.middleware import RateLimitMiddleware


def _req(auth: str | None):
    hdrs = [(b"authorization", auth.encode())] if auth else []
    return Request({"type": "http", "method": "GET", "path": "/", "headers": hdrs, "client": ("127.0.0.1", 1)})


async def _hit(mw, auth):
    return await mw.dispatch(_req(auth), AsyncMock(return_value=Response(status_code=200)))


async def test_different_keys_independent_buckets():
    mw = RateLimitMiddleware(MagicMock_app(), requests_per_minute=1)
    assert (await _hit(mw, "Bearer A")).status_code == 200
    assert (await _hit(mw, "Bearer B")).status_code == 200  # independent bucket


async def test_same_key_shares_bucket():
    mw = RateLimitMiddleware(MagicMock_app(), requests_per_minute=1)
    assert (await _hit(mw, "Bearer A")).status_code == 200
    assert (await _hit(mw, "Bearer A")).status_code == 429


def MagicMock_app():  # ponytail: BaseHTTPMiddleware needs any callable app
    async def app(scope, receive, send):
        pass

    return app
