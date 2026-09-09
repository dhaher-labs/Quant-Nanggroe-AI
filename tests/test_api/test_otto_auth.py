"""Otto route requires auth: 401 without header."""
from unittest.mock import AsyncMock, MagicMock

from starlette.requests import Request

from quant_nanggroe.api.middleware import AuthMiddleware


async def test_otto_requires_auth():
    mw = AuthMiddleware(MagicMock(), auth=MagicMock(), api_key_auth=MagicMock(), exclude_paths=set())
    req = Request({"type": "http", "method": "GET", "path": "/api/otto/test", "headers": [], "client": ("127.0.0.1", 1)})
    nxt = AsyncMock()
    resp = await mw.dispatch(req, nxt)
    assert resp.status_code == 401
    nxt.assert_not_called()
