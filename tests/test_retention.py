"""過期紀錄清理與告警自動關閉。"""
from __future__ import annotations

import os
import time
from datetime import date

import pytest
from sqlalchemy import create_engine, text

import ops_incidents
import retention

TODAY = date(2027, 1, 3)


@pytest.fixture
def engine(tmp_path, monkeypatch):
    monkeypatch.setattr(ops_incidents, "USE_SQLITE", True)
    eng = create_engine(f"sqlite:///{tmp_path / 'r.db'}")
    with eng.begin() as c:
        for ddl in (
            "CREATE TABLE ad_packages (id TEXT, racing_date TEXT, poster_png BLOB)",
            "CREATE TABLE ad_archives (racing_date TEXT)",
            "CREATE TABLE background_jobs (status TEXT, created_at TEXT, updated_at TEXT)",
            "CREATE TABLE data_backlog (racing_date TEXT, course TEXT, status TEXT)",
            "CREATE TABLE meeting_pipeline (racing_date TEXT, course TEXT, stage TEXT, status TEXT)",
            "CREATE TABLE meeting_tick_state (racing_date TEXT, course TEXT, fail_count INT)",
            "CREATE TABLE index_sel_snapshots (id INTEGER PRIMARY KEY, race_id TEXT)",
            "CREATE TABLE index_sel_scores (race_id TEXT)",
        ):
            c.execute(text(ddl))
    return eng


def _sql(engine, *stmts):
    with engine.begin() as c:
        for s in stmts:
            res = c.execute(text(s))
        return res.fetchall() if res.returns_rows else None


def _run(engine, tmp_path, apply=True, today=TODAY):
    out = retention.run_retention(
        engine, apply=apply, today=today, output_dir=tmp_path / "out", log_dir=tmp_path / "logs"
    )
    assert out["errors"] == []
    return out


def test_db_retention(engine, tmp_path):
    days = ["2026-10-01", "2026-11-01", "2026-12-20", "2026-12-23", "2026-12-26", "2027-01-01"]
    _sql(
        engine,
        *[f"INSERT INTO ad_packages VALUES ('{d}', '{d}', x'00')" for d in days],
        "INSERT INTO ad_archives VALUES ('2026-10-01')",
        "INSERT INTO background_jobs VALUES ('ok','2026-09-01 00:00:00',NULL), ('running','2026-09-01',NULL), ('ok','2026-12-30',NULL)",
        "INSERT INTO data_backlog VALUES ('2026-09-01','ST','done'), ('2026-09-01','ST','retrying')",
        "INSERT INTO meeting_tick_state VALUES ('1970-01-01','ALL',0), ('2026-09-01','ST',0)",
        "INSERT INTO index_sel_snapshots (race_id) VALUES ('20260901ST01'), ('20260901ST02'), ('20270101ST01')",
        "INSERT INTO index_sel_scores VALUES ('20260901ST01'), ('20270101ST01')",
    )
    preview = _run(engine, tmp_path, apply=False)
    assert preview["db"]["ad_posters"] == 2
    assert _sql(engine, "SELECT COUNT(*) FROM ad_packages")[0][0] == 6

    done = _run(engine, tmp_path)
    assert done["db"] == preview["db"]
    assert set(done["db"].values()) == {1, 2}
    assert tuple(_sql(engine, "SELECT COUNT(*), COUNT(poster_png) FROM ad_packages")[0]) == (6, 4)
    assert _sql(engine, "SELECT COUNT(*) FROM ad_archives")[0][0] == 1
    assert _sql(engine, "SELECT COUNT(*) FROM index_sel_snapshots")[0][0] == 3
    assert _sql(engine, "SELECT COUNT(*) FROM data_backlog")[0][0] == 2
    # 長休賽期仍保留最近 4 個賽日的海報
    assert _run(engine, tmp_path, today=date(2027, 8, 1))["db"]["ad_posters"] == 0


def test_file_retention(engine, tmp_path):
    out = tmp_path / "out"
    days = ["2026-10-01", "2026-10-04", "2026-12-20", "2026-12-23", "2026-12-26", "2027-01-01"]

    def touch(rel):
        p = out / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text("x")
        return p

    for d in days:
        touch(f"packages/{d}-st-day.json")
        touch(f"packages/{d}-st-day.png")
        touch(f"helper_form/packages/{d}-st-helper-form.json")
        touch(f"helper_form/images/{d}-st-helper-form/1.png")
        touch(f"helper_form/images/{d}-st-helper-form/m.json")
    (out / "packages/_latest_id.txt").write_text("2026-10-04-st-day")
    other = touch("packages/notes.txt")
    stamped = touch("archive/2026-10-01_ST/copy_20260930T101010Z.json")
    latest = touch("archive/2026-10-01_ST/copy_latest.json")
    log = tmp_path / "logs" / "a.log"
    log.parent.mkdir()
    log.write_text("x")
    old = time.time() - 30 * 86400
    os.utime(log, (old, old))

    assert _run(engine, tmp_path)["files"]["n"] == 4
    assert not (out / "packages/2026-10-01-st-day.png").exists()
    assert (out / "packages/2026-10-04-st-day.png").exists()
    assert (out / "packages/2026-10-01-st-day.json").exists()
    assert not (out / "helper_form/images/2026-10-04-st-helper-form/1.png").exists()
    assert (out / "helper_form/images/2026-10-04-st-helper-form/m.json").exists()
    assert other.exists() and latest.exists() and stamped.exists() and not log.exists()


def test_auto_resolve(engine):
    svc = ops_incidents.OpsIncidentService(engine=engine)

    def make(code, d="2027-01-01", stage="FORM_AI"):
        return svc.create_incident(reason_code=code, racing_date=d, course="ST", stage=stage, notify=False)["report_id"]

    _sql(
        engine,
        "INSERT INTO meeting_pipeline VALUES ('2027-01-01','ST','FORM_AI','ok'), ('2027-01-01','ST','RESULTS','failed')",
        "INSERT INTO data_backlog VALUES ('2026-12-21','ST','retrying'), ('2027-01-01','ST','retrying')",
    )
    assert svc.expiring_backlog_meetings(TODAY) == {("2026-12-21", "ST")}
    recovered = make("stage_failed")
    still_bad = make("stage_failed", stage="RESULTS")
    false_alarm = make("backlog_expiring", stage="NLP")
    real_alarm = make("backlog_expiring", d="2026-12-21", stage="NLP")
    stale = make("stage_failed", d="2026-11-01")
    manual = svc.record_manual_action(racing_date="2027-01-01", course="ST", stage="RESULTS", action="x")["report_id"]
    _sql(engine, f"UPDATE ops_incident_reports SET created_at='2026-12-01T00:00:00' WHERE report_id='{manual}'")

    assert svc.auto_resolve(TODAY)["n_resolved"] == 4
    status = {i: svc.get_report(i)["status"] for i in (recovered, still_bad, false_alarm, real_alarm, stale, manual)}
    assert [i for i, s in status.items() if s == "open"] == [still_bad, real_alarm]
    assert svc.get_report(manual)["action_taken"] == "x"
