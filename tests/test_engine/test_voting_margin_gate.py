"""Voting margin gate regression (voting.py)."""
from quant_nanggroe.engine.agentic.voting import Bias, Signal, SignalVotingSystem


def test_contested_buy_09_vs_sell_085_neutral():
    vs = SignalVotingSystem()
    res = vs.vote([Signal(Bias.BUY, 0.9, "a"), Signal(Bias.SELL, 0.85, "b")])
    assert res.final_bias == Bias.NEUTRAL


def test_clear_sell_stays_sell():
    vs = SignalVotingSystem()
    res = vs.vote([Signal(Bias.SELL, 0.9, "a")])
    assert res.final_bias == Bias.SELL
