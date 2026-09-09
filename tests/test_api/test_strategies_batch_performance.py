"""Batch GET /performance: dict keyed by id, null for missing."""
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient


def _client():
    from quant_nanggroe.api.routes import strategies as s

    app = FastAPI()
    app.include_router(s.router, prefix="/api/strategies")
    return TestClient(app, raise_server_exceptions=False)


def test_batch_performance_null_for_missing():
    from quant_nanggroe.api.routes import strategies as s

    wf = {"strat_a": {"status": "ok", "walk_forward_results": [{"test_sharpe": 1.0, "test_return": 2.0}]}}
    with (
        patch.object(s, "_load_wf_registry", return_value=wf),
        patch("quant_nanggroe.engine.strategies.registry.StrategyRegistry.list_strategies", return_value=["strat_a", "strat_b"]),
    ):
        r = _client().get("/api/strategies/performance")
    assert r.status_code == 200
    data = r.json()
    assert set(data) == {"strat_a", "strat_b"}
    assert data["strat_b"] is None
    assert data["strat_a"]["sharpe"] == 1.0
