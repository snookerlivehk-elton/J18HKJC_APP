"""排程鎖、擴窗掃描與索引補建。"""
from __future__ import annotations

import json
from contextlib import contextmanager
from unittest.mock import MagicMock

import pytest
from sqlalchemy import create_engine, inspect, text

import meeting_tick as mt
from db_indexes import ensure_indexes


@pytest.fixture
def runner(tmp_path, monkeypatch):
    monkeypatch.setattr(mt, "USE_SQLITE", True)
    pipe = MagicMock()
    pipe.engine = create_engine(f"sqlite:///{tmp_path / 't.db'}")
    r = mt.MeetingTickRunner(pipe)
    r.run_all = MagicMock(side_effect=lambda **kw: {"mode": "all", "n_meetings": 0})
    monkeypatch.setattr(mt, "MeetingTickRunner", lambda guards=None: r)
    monkeypatch.setattr("index_selection_feed.refresh_live", lambda: {})
    return r


ARGS = ["--mode", "all", "--lookback-days", "3", "--lookahead-days", "3", "--json"]


def _window(r):
    kw = r.run_all.call_args.kwargs
    return kw["lookback_days"], kw["lookahead_days"]


def test_wide_sweep_once_per_interval(runner):
    assert mt.main(ARGS + ["--wide-sweep"]) == 0
    assert _window(runner) == (14, 7)
    mt.main(ARGS + ["--wide-sweep"])
    assert _window(runner) == (3, 3)
    with runner.pipe.engine.begin() as conn:
        conn.execute(text("UPDATE meeting_tick_state SET last_attempt_at='2026-01-01T00:00:00+00:00'"))
    mt.main(ARGS + ["--wide-sweep"])
    assert _window(runner) == (14, 7)


def test_manual_and_dry_run_keep_window(runner):
    mt.main(ARGS)
    assert _window(runner) == (3, 3)
    mt.main(ARGS + ["--wide-sweep", "--dry-run"])
    assert _window(runner) == (3, 3)


def test_second_tick_skips_while_locked(runner, monkeypatch, capsys):
    @contextmanager
    def busy(_engine):
        yield False

    monkeypatch.setattr(mt, "tick_lock", busy)
    assert mt.main(ARGS) == 0
    runner.run_all.assert_not_called()
    assert json.loads(capsys.readouterr().out)["skipped"] is True


def test_ensure_indexes_is_idempotent(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'i.db'}")
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE payouts (race_id TEXT, bet_type TEXT)"))
    assert ensure_indexes(engine) == {"created": ["idx_payouts_race"], "errors": []}
    assert ensure_indexes(engine) == {"created": [], "errors": []}
    assert inspect(engine).get_indexes("payouts")[0]["name"] == "idx_payouts_race"
