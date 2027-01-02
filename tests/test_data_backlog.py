"""Tests for data_backlog enroll / coverage / process."""
from __future__ import annotations

import json
import tempfile
import unittest
from datetime import date
from unittest.mock import patch

from sqlalchemy import create_engine, text


class DataBacklogTest(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
        self._tmp.close()
        self.engine = create_engine(f"sqlite:///{self._tmp.name}")
        with self.engine.begin() as conn:
            conn.execute(
                text(
                    """
                    CREATE TABLE runners (
                        runner_id TEXT PRIMARY KEY,
                        race_id TEXT,
                        horse_no INTEGER,
                        finish_order_num INTEGER,
                        raw_json TEXT
                    )
                    """
                )
            )
            conn.execute(
                text(
                    """
                    CREATE TABLE text_reports (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        entity_type TEXT,
                        entity_id TEXT,
                        report_type TEXT,
                        report_text TEXT,
                        nlp_result TEXT
                    )
                    """
                )
            )
        from data_backlog import DataBacklogService

        self.svc = DataBacklogService(engine=self.engine)
        # 單測不打外網；覆蓋分母改走 DB canon／呼叫端 keep_race_ids
        self._patch_fetch = patch.object(
            self.svc, "_fetch_results_race_ids", return_value=[]
        )
        self._patch_fetch.start()
        self.addCleanup(self._patch_fetch.stop)
        self._patch_recon = patch.object(
            self.svc,
            "reconcile_meeting_results",
            return_value={
                "ok": True,
                "race_count": 0,
                "pruned_orphan_races": [],
                "pruned_runners": 0,
            },
        )
        self._patch_recon.start()
        self.addCleanup(self._patch_recon.stop)

    def _seed_runners(self, n=10, date_s="20260906", course="ST", *, jjjc=True, race_no=1):
        with self.engine.begin() as conn:
            for i in range(1, n + 1):
                rid = f"{date_s}{course}{int(race_no):02d}"
                runner_id = f"{rid}_{i}"
                raw = (
                    json.dumps(
                        {"synced_via": "jjjc_results_sync", "source": "official_hkjc"}
                    )
                    if jjjc
                    else json.dumps({"source": "j18_history"})
                )
                conn.execute(
                    text(
                        "INSERT INTO runners (runner_id, race_id, horse_no, finish_order_num, raw_json) "
                        "VALUES (:id, :race, :hn, :fo, :raw)"
                    ),
                    {"id": runner_id, "race": rid, "hn": i, "fo": i, "raw": raw},
                )

    def test_coverage_ignores_phantom_races_when_jjjc_present(self):
        """8 場 jjjc + 2 場幽靈（舊爬蟲）→ 分母應為 8×14=112，不是 140。"""
        for rn in range(1, 9):
            self._seed_runners(14, date_s="20260909", course="HV", race_no=rn, jjjc=True)
        for rn in range(9, 11):
            self._seed_runners(14, date_s="20260909", course="HV", race_no=rn, jjjc=False)
        cov = self.svc.measure_comment_coverage(
            "2026-09-09", "HV", "incident_report"
        )
        self.assertEqual(cov["race_n"], 8)
        self.assertEqual(cov["expected_n"], 112)
        self.assertEqual(cov["keep_source"], "db_canon")
        self.assertEqual(cov["keep_race_n"], 8)

    def test_coverage_uses_export_keep_ids(self):
        """即使 DB 有幽靈場，傳入 export race_id 亦只計 8 場。"""
        for rn in range(1, 11):
            self._seed_runners(
                14, date_s="20260909", course="HV", race_no=rn, jjjc=False
            )
        keep = [f"20260909HV{n:02d}" for n in range(1, 9)]
        cov = self.svc.measure_comment_coverage(
            "2026-09-09",
            "HV",
            "incident_report",
            keep_race_ids=keep,
        )
        self.assertEqual(cov["race_n"], 8)
        self.assertEqual(cov["expected_n"], 112)
        self.assertEqual(cov["keep_source"], "arg")

    def _seed_comments(self, horse_nos, date_s="20260906", course="ST"):
        rid = f"{date_s}{course}01"
        with self.engine.begin() as conn:
            for hn in horse_nos:
                conn.execute(
                    text(
                        "INSERT INTO text_reports "
                        "(entity_type, entity_id, report_type, report_text) "
                        "VALUES ('runner', :eid, 'running_comment', :txt)"
                    ),
                    {"eid": f"{rid}_{hn}", "txt": f"沿途走勢 {hn}"},
                )

    def _tick(self, svc, **kw):
        with patch.object(svc, "maybe_run_nlp_pipeline", return_value={}), patch(
            "jjjc_text_reports_sync.sync_meeting",
            return_value={"ok": True, "waiting": True},
        ):
            return svc.run_tick_pass(
                as_of=date(2026, 9, 10), throttle_reconcile=True, **kw
            )

    def test_tick_pass_fetches_results_once_and_throttles(self):
        from data_backlog import DataBacklogService

        self._seed_runners(10)
        svc = DataBacklogService(engine=self.engine)
        synced = {"ok": True, "race_count": 1, "race_ids": ["20260906ST01"]}
        with patch("jjjc_results_sync.sync_meeting", return_value=synced) as sync, patch(
            "jjjc_results_sync.fetch_export"
        ) as fetch:
            first = self._tick(svc)
            self.assertEqual(first["n_processed"], 2)
            self.assertEqual(sync.call_count, 1)

            second = self._tick(svc)
            self.assertEqual(second["n_results_reused"], 1)
            self.assertEqual(sync.call_count, 1)

            # 間隔內入庫的評述仍會即時標為完成
            self._seed_comments(list(range(1, 11)))
            self._tick(svc)
            self.assertEqual(
                svc.get_item("2026-09-06", "ST", "running_comment")["status"], "done"
            )

            # 庫內賽果變動 → 立即重新對齊
            self._seed_runners(3, race_no=2)
            self._tick(svc)
            self.assertEqual(sync.call_count, 2)

            with self.engine.begin() as conn:
                conn.execute(
                    text("UPDATE data_backlog_sync SET synced_at='2026-01-01T00:00:00+00:00'")
                )
            self._tick(svc)
            self.assertEqual(sync.call_count, 3)
            fetch.assert_not_called()

    def test_tick_pass_does_not_cache_failed_sync(self):
        from data_backlog import DataBacklogService

        self._seed_runners(10)
        svc = DataBacklogService(engine=self.engine)
        with patch(
            "jjjc_results_sync.sync_meeting", side_effect=RuntimeError("down")
        ) as sync, patch(
            "jjjc_results_sync.fetch_export", side_effect=RuntimeError("down")
        ) as fetch:
            self._tick(svc)
            self.assertEqual(sync.call_count, 1)
            self.assertEqual(fetch.call_count, 1)
            self._tick(svc)
            self.assertEqual(sync.call_count, 2)

    def test_coverage_and_enroll_open(self):
        self._seed_runners(10)
        self._seed_comments([1, 2, 3])  # 30%
        cov = self.svc.measure_comment_coverage("2026-09-06", "ST", "running_comment")
        self.assertEqual(cov["expected_n"], 10)
        self.assertEqual(cov["covered_n"], 3)
        self.assertFalse(self.svc.coverage_ok(cov))

        actions = self.svc.enroll_meeting(
            "2026-09-06", "ST", as_of=date(2026, 9, 8), retention_days=14
        )
        kinds = {a["data_kind"]: a for a in actions}
        self.assertEqual(kinds["running_comment"]["action"], "enrolled")
        item = self.svc.get_item("2026-09-06", "ST", "running_comment")
        self.assertIsNotNone(item)
        self.assertIn(item["status"], ("open", "retrying"))

    def test_enroll_done_when_coverage_ok(self):
        self._seed_runners(10)
        self._seed_comments(list(range(1, 9)))  # 80%
        actions = self.svc.enroll_meeting(
            "2026-09-06", "ST", as_of=date(2026, 9, 8), kinds=["running_comment"]
        )
        self.assertEqual(actions[0]["action"], "done")
        item = self.svc.get_item("2026-09-06", "ST", "running_comment")
        self.assertEqual(item["status"], "done")

    def test_expire_beyond_retention(self):
        self._seed_runners(5)
        actions = self.svc.enroll_meeting(
            "2026-09-06",
            "ST",
            as_of=date(2026, 9, 25),
            retention_days=14,
            kinds=["running_comment"],
        )
        self.assertEqual(actions[0]["action"], "expired")

    def test_process_item_marks_done(self):
        self._seed_runners(5)
        self.svc.enroll_meeting(
            "2026-09-06", "ST", as_of=date(2026, 9, 8), kinds=["running_comment"]
        )
        item = self.svc.get_item("2026-09-06", "ST", "running_comment")
        self.assertEqual(item["status"], "open")

        def fake_sync(d, c, report_type=None, **kwargs):
            self._seed_comments([1, 2, 3, 4, 5])
            return {"ok": True, "waiting": False, "runner_upserted": 5}

        with patch("jjjc_text_reports_sync.sync_meeting", side_effect=fake_sync):
            out = self.svc.process_item(
                item, as_of=date(2026, 9, 8), retention_days=14
            )
        self.assertEqual(out["action"], "done")
        item2 = self.svc.get_item("2026-09-06", "ST", "running_comment")
        self.assertEqual(item2["status"], "done")

    def test_refresh_open_coverage_fixes_stale_denominator(self):
        for rn in range(1, 11):
            self._seed_runners(
                14, date_s="20260909", course="HV", race_no=rn, jjjc=False
            )
        self.svc.ensure_table()
        with self.engine.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO data_backlog "
                    "(racing_date, course, data_kind, race_id, status, "
                    " expected_n, covered_n, coverage, attempt_count) "
                    "VALUES ('2026-09-09','HV','incident_report','*',"
                    " 'retrying', 140, 91, 0.65, 1)"
                )
            )
        keep = [f"20260909HV{n:02d}" for n in range(1, 9)]
        with patch.object(self.svc, "_fetch_results_race_ids", return_value=keep):
            out = self.svc.refresh_open_coverage(reconcile=True)
        self.assertEqual(out["n_updated"], 1)
        item = self.svc.get_item("2026-09-09", "HV", "incident_report")
        self.assertEqual(int(item["expected_n"]), 112)
        self.assertIn("8場", str(item.get("detail") or ""))

    def test_backoff_seconds(self):
        from data_backlog import backoff_seconds

        self.assertEqual(backoff_seconds(1, 0.5), 6 * 3600)
        self.assertEqual(backoff_seconds(2, 3), 24 * 3600)
        self.assertEqual(backoff_seconds(5, 10), 72 * 3600)

    def test_skip_and_reopen(self):
        self._seed_runners(5)
        self.svc.enroll_meeting(
            "2026-09-06", "ST", as_of=date(2026, 9, 8), kinds=["running_comment"]
        )
        self.svc.mark_skipped("2026-09-06", "ST", "running_comment")
        self.assertEqual(
            self.svc.get_item("2026-09-06", "ST", "running_comment")["status"],
            "skipped_manual",
        )
        self.svc.reopen("2026-09-06", "ST", "running_comment")
        self.assertEqual(
            self.svc.get_item("2026-09-06", "ST", "running_comment")["status"],
            "open",
        )

    def test_maybe_run_nlp_runs_when_pending_even_if_no_upserts(self):
        """賽後已 sync 後 backlog re-sync upsert=0 時，仍應抽 pending NLP。"""
        import pandas as pd

        saved = []

        class _Calc:
            def nlp_status(self):
                return {"total": 2, "done": 1, "pending": 1}

            def load_unprocessed_reports(self, limit=10, skip_trivial=True):
                return pd.DataFrame(
                    [
                        {
                            "id": 99,
                            "entity_type": "runner",
                            "entity_id": "20260916HV01_1",
                            "report_type": "running_comment",
                            "report_text": "沿途受阻於彎位",
                        }
                    ]
                )

            def save_nlp_result(self, rid, parsed):
                saved.append((rid, parsed))

            def run_all_factors(self, persist=True, apply_nlp=True):
                return ("ok",)

        class _NLP:
            def is_ready(self):
                return True

            def analyze_report_sync(self, _text):
                return {"has_excuse": True, "severity": 0.4}

        with patch("factor_calculator.FactorCalculator", _Calc):
            with patch("nlp_processor.NLPProcessor", _NLP):
                out = self.svc.maybe_run_nlp_pipeline(new_upserts=0, dry_run=False)
        self.assertNotIn("skipped", out)
        self.assertEqual((out.get("nlp") or {}).get("parsed"), 1)
        self.assertEqual(saved[0][0], 99)

    def test_maybe_run_nlp_skips_when_no_upserts_and_no_pending(self):
        class _Calc:
            def nlp_status(self):
                return {"total": 0, "done": 0, "pending": 0}

        with patch("factor_calculator.FactorCalculator", _Calc):
            out = self.svc.maybe_run_nlp_pipeline(new_upserts=0, dry_run=False)
        self.assertEqual(out.get("skipped"), "no new upserts and no pending")


class MeetingNlpLoadTest(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
        self._tmp.close()
        self.engine = create_engine(f"sqlite:///{self._tmp.name}")
        with self.engine.begin() as conn:
            conn.execute(
                text(
                    """
                    CREATE TABLE text_reports (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        entity_type TEXT,
                        entity_id TEXT,
                        report_type TEXT,
                        report_text TEXT,
                        nlp_result TEXT
                    )
                    """
                )
            )
            conn.execute(
                text(
                    "INSERT INTO text_reports "
                    "(entity_type, entity_id, report_type, report_text, nlp_result) VALUES "
                    "('runner','20260916HV01_1','running_comment','受阻於直路',NULL),"
                    "('runner','20260916ST01_1','running_comment','他場不應撈到',NULL),"
                    "('runner','20260916HV02_3','incident_report','無特別報告',NULL)"
                )
            )

    def test_load_unprocessed_reports_for_meeting_filters_prefix(self):
        from factor_calculator import FactorCalculator

        calc = FactorCalculator.__new__(FactorCalculator)
        calc.engine = self.engine
        calc.ensure_nlp_result_column = lambda: None
        df = calc.load_unprocessed_reports_for_meeting(
            "2026-09-16", "HV", limit=50, skip_trivial=True
        )
        ids = set(df["entity_id"].tolist())
        self.assertIn("20260916HV01_1", ids)
        self.assertNotIn("20260916ST01_1", ids)
        # trivial skipped
        self.assertNotIn("20260916HV02_3", ids)


if __name__ == "__main__":
    unittest.main()