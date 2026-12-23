"""Unit tests for $10 pool-return settlement."""
from __future__ import annotations

import os
import tempfile
import unittest
from datetime import date

from hit_pool_returns import (
    POOL_PLACE,
    POOL_QIN,
    POOL_QPL,
    POOL_WIN,
    add_settle,
    empty_bucket,
    finalize_bucket,
    index_payouts,
    parse_combo,
    settle_pool_bet,
)


DIVS = index_payouts(
    [
        {"race_id": "R1", "bet_type": "WIN", "combination": "13", "payout_amount": 57.5},
        {"race_id": "R1", "bet_type": "PLACE", "combination": "13", "payout_amount": 18},
        {"race_id": "R1", "bet_type": "PLACE", "combination": "7", "payout_amount": 42.5},
        {"race_id": "R1", "bet_type": "PLACE", "combination": "2", "payout_amount": 25},
        {"race_id": "R1", "bet_type": "QUINELLA", "combination": "7,13", "payout_amount": 495.5},
        {"race_id": "R1", "bet_type": "QUINELLA PLACE", "combination": "7,13", "payout_amount": 148},
        {"race_id": "R1", "bet_type": "QUINELLA PLACE", "combination": "2,13", "payout_amount": 106.5},
        {"race_id": "R1", "bet_type": "QUINELLA PLACE", "combination": "2,7", "payout_amount": 171},
    ]
)["R1"]


class HitPoolReturnsTest(unittest.TestCase):
    def test_parse_combo(self):
        self.assertEqual(parse_combo("7,13"), (7, 13))
        self.assertEqual(parse_combo("13"), (13,))

    def test_win_top2_hits_favourite(self):
        out = settle_pool_bet(pool=POOL_WIN, horse_nos=[13, 7], dividends=DIVS[POOL_WIN])
        self.assertIsNotNone(out)
        assert out is not None
        self.assertEqual(out["cost"], 20.0)
        self.assertEqual(out["payout"], 57.5)
        self.assertEqual(out["net"], 37.5)
        self.assertAlmostEqual(out["rate"], 37.5 / 20.0)

    def test_win_miss_costs_twenty(self):
        out = settle_pool_bet(pool=POOL_WIN, horse_nos=[2, 7], dividends=DIVS[POOL_WIN])
        assert out is not None
        self.assertEqual(out["payout"], 0.0)
        self.assertEqual(out["net"], -20.0)

    def test_place_collects_each_placed_pick(self):
        out = settle_pool_bet(pool=POOL_PLACE, horse_nos=[13, 7], dividends=DIVS[POOL_PLACE])
        assert out is not None
        self.assertEqual(out["cost"], 20.0)
        self.assertEqual(out["payout"], 60.5)
        self.assertEqual(out["hits"], 2.0)

    def test_qin_top3_covers_first_second(self):
        out = settle_pool_bet(pool=POOL_QIN, horse_nos=[13, 7, 2], dividends=DIVS[POOL_QIN])
        assert out is not None
        self.assertEqual(out["cost"], 30.0)
        self.assertEqual(out["payout"], 495.5)
        self.assertEqual(out["hits"], 1.0)

    def test_qpl_can_hit_three_tickets(self):
        out = settle_pool_bet(pool=POOL_QPL, horse_nos=[13, 7, 2], dividends=DIVS[POOL_QPL])
        assert out is not None
        self.assertEqual(out["cost"], 30.0)
        self.assertEqual(out["payout"], 148 + 106.5 + 171)
        self.assertEqual(out["hits"], 3.0)

    def test_qpl_two_places_hits_one_ticket(self):
        out = settle_pool_bet(pool=POOL_QPL, horse_nos=[13, 7, 9], dividends=DIVS[POOL_QPL])
        assert out is not None
        self.assertEqual(out["payout"], 148.0)
        self.assertEqual(out["hits"], 1.0)

    def test_missing_pool_skipped(self):
        self.assertIsNone(settle_pool_bet(pool=POOL_WIN, horse_nos=[1, 2], dividends={}))

    def test_qin_combo_order_independent(self):
        indexed = index_payouts(
            [{"race_id": "R1", "bet_type": "QUINELLA", "combination": "13,7", "payout_amount": 100}]
        )
        out = settle_pool_bet(
            pool=POOL_QIN,
            horse_nos=[7, 13, 2],
            dividends=indexed["R1"][POOL_QIN],
        )
        assert out is not None
        self.assertEqual(out["payout"], 100.0)

    def test_finalize_rate(self):
        bucket = empty_bucket()
        add_settle(
            bucket,
            {"cost": 20, "payout": 57.5, "net": 37.5, "hits": 1, "bets": 2},
        )
        add_settle(
            bucket,
            {"cost": 20, "payout": 0, "net": -20, "hits": 0, "bets": 2},
        )
        fin = finalize_bucket(bucket)
        self.assertEqual(fin["場次"], 2)
        self.assertEqual(fin["成本"], 40.0)
        self.assertEqual(fin["派彩"], 57.5)
        self.assertEqual(fin["淨回報"], 17.5)
        self.assertEqual(fin["回報率%"], 43.75)


class EvaluatePoolReturnsDbTest(unittest.TestCase):
    def test_evaluate_pool_returns_from_snapshots_and_payouts(self):
        with tempfile.TemporaryDirectory() as tmp:
            db_path = os.path.join(tmp, "ret.db")
            os.environ["USE_SQLITE"] = "true"

            import etl_pipeline
            import factor_calibration as fc

            etl_pipeline.USE_SQLITE = True
            etl_pipeline.SQLITE_DB_PATH = db_path
            fc.USE_SQLITE = True
            fc.SQLITE_DB_PATH = db_path
            fc.DATABASE_URL_SYNC = f"sqlite:///{db_path}"

            from sqlalchemy import create_engine, text

            eng = create_engine(f"sqlite:///{db_path}")
            cal = fc.FactorCalibration()
            d = date(2026, 9, 6).isoformat()
            with eng.begin() as conn:
                conn.execute(
                    text(
                        """
                        CREATE TABLE IF NOT EXISTS payouts (
                            race_id TEXT,
                            bet_type TEXT,
                            combination TEXT,
                            payout_amount REAL
                        )
                        """
                    )
                )
                conn.execute(
                    text(
                        """
                        INSERT INTO prediction_snapshot_batches
                          (batch_id, racing_date, course, note, settled_at)
                        VALUES ('20260906ST_ret', :d, 'ST', 'test', :d)
                        """
                    ),
                    {"d": d},
                )
                # 分數愈高愈前：13, 7, 2, 9 → 頭兩 13/7，頭三 13/7/2
                rows = [
                    (13, 1, 10.0),
                    (7, 2, 8.0),
                    (2, 3, 5.0),
                    (9, 4, 1.0),
                ]
                for hno, fin, score in rows:
                    conn.execute(
                        text(
                            """
                            INSERT INTO prediction_snapshots (
                              batch_id, race_id, horse_no, horse_name,
                              z_jockey, z_trainer, z_synergy, z_draw,
                              z_horse, z_pace, z_speed, sg_contrib,
                              total_score, model_win_prob, pred_rank,
                              finish_order_num
                            ) VALUES (
                              '20260906ST_ret', '20260906ST01', :hno, :name,
                              0, 0, 0, 0,
                              0, 0, 0, 0,
                              :score, :mp, :rank, :fin
                            )
                            """
                        ),
                        {
                            "hno": hno,
                            "name": f"H{hno}",
                            "score": score,
                            "mp": score / 24.0,
                            "rank": 14 - hno,
                            "fin": fin,
                        },
                    )
                pays = [
                    ("WIN", "13", 57.5),
                    ("PLACE", "13", 18),
                    ("PLACE", "7", 42.5),
                    ("PLACE", "2", 25),
                    ("QUINELLA", "7,13", 495.5),
                    ("QUINELLA PLACE", "7,13", 148),
                    ("QUINELLA PLACE", "2,13", 106.5),
                    ("QUINELLA PLACE", "2,7", 171),
                ]
                for bt, combo, amt in pays:
                    conn.execute(
                        text(
                            """
                            INSERT INTO payouts (race_id, bet_type, combination, payout_amount)
                            VALUES ('20260906ST01', :bt, :combo, :amt)
                            """
                        ),
                        {"bt": bt, "combo": combo, "amt": amt},
                    )

            stats, meta = cal.evaluate_pool_returns(
                batch_ids=["20260906ST_ret"], only_settled=True
            )
            self.assertFalse(stats.empty, meta)
            row = stats[stats["訊號"] == "綜合總分"].iloc[0]
            self.assertEqual(row["獨贏成本"], 20.0)
            self.assertEqual(row["獨贏派彩"], 57.5)
            self.assertEqual(row["獨贏淨回報"], 37.5)
            self.assertEqual(row["位置派彩"], 60.5)
            self.assertEqual(row["WQ派彩"], 495.5)
            self.assertEqual(row["PQ派彩"], 425.5)
            self.assertEqual(row["PQ中獎注數"], 3)


if __name__ == "__main__":
    unittest.main()

