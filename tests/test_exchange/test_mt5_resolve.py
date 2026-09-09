"""MT5 _resolve: dotted passthrough, bare resolves candidate."""
from unittest.mock import MagicMock

from quant_nanggroe.exchange.base import ExchangeConfig
from quant_nanggroe.exchange.mt5_broker import MT5Broker


def _broker(info_side_effect):
    b = MT5Broker(ExchangeConfig(exchange_id="mt5", api_key="1", api_secret="p"))
    m = MagicMock()
    m.symbol_select.return_value = True
    m.symbol_info.side_effect = info_side_effect
    b._mt5 = m
    return b, m


def test_dotted_returned_unchanged():
    b, m = _broker(lambda c: object())
    assert b._resolve("EURUSD.vxc") == "EURUSD.vxc"
    m.symbol_info.assert_not_called()


def test_bare_returns_candidate():
    b, _ = _broker(lambda c: object() if c == "EURUSD.vxc" else None)
    assert b._resolve("EURUSD") == "EURUSD.vxc"
