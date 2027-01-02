"""為既有資料庫補上常用查詢索引（可重複執行；資料表未建立時略過）。"""
from __future__ import annotations

from typing import Dict, List

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

INDEXES = (
    ("idx_payouts_race", "payouts", "race_id, bet_type"),
    ("idx_upcoming_runners_race", "upcoming_runners", "race_id"),
    ("idx_upcoming_formguide_race", "upcoming_formguide", "race_id"),
    ("idx_upcoming_form_ai_race", "upcoming_form_ai", "race_id"),
    ("idx_upcoming_speedguide_race", "upcoming_speedguide", "race_id"),
    ("idx_index_sel_snapshots_race", "index_sel_snapshots", "race_id, id"),
)


def ensure_indexes(engine: Engine) -> Dict[str, List[str]]:
    created: List[str] = []
    errors: List[str] = []
    try:
        insp = inspect(engine)
        tables = set(insp.get_table_names())
    except Exception as e:
        return {"created": created, "errors": [str(e)[:200]]}
    for name, table, cols in INDEXES:
        if table not in tables:
            continue
        try:
            if any(i["name"] == name for i in insp.get_indexes(table)):
                continue
            with engine.begin() as conn:
                if engine.dialect.name == "postgresql":
                    conn.execute(text("SET LOCAL lock_timeout = '5s'"))
                conn.execute(text(f"CREATE INDEX IF NOT EXISTS {name} ON {table}({cols})"))
            created.append(name)
        except Exception as e:
            errors.append(f"{name}: {str(e)[:200]}")
    return {"created": created, "errors": errors}
