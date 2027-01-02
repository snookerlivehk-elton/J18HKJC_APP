"""
定期刪除不再需要的暫存紀錄。賽果、預測、命中率與文案歸檔（ad_archives）一律保留。

  python retention.py            # 預覽會刪除多少
  python retention.py --apply    # 實際刪除
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import time
from datetime import date, timedelta
from pathlib import Path
from typing import Any, Dict, Iterable, Optional, Set

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

ENABLED = (os.getenv("RETENTION_ENABLED", "true") or "true").lower() in ("1", "true", "yes")
# 廣告海報／戰績圖／留言參考資料
AD_DAYS = int(os.getenv("RETENTION_AD_DAYS", "30") or 30)
# 休賽期也至少保留最近幾個賽日
AD_KEEP_MIN_DAYS = 4
# 已關閉的告警、背景工作紀錄
RECORD_DAYS = int(os.getenv("RETENTION_RECORD_DAYS", "90") or 90)
# 已計分場次的賠率快照（計分結果保留）
ODDS_DAYS = int(os.getenv("RETENTION_ODDS_DAYS", "60") or 60)
LOG_DAYS = int(os.getenv("RETENTION_LOG_DAYS", "14") or 14)

_DATE_RE = re.compile(r"^(\d{4}-\d{2}-\d{2})[-_]")
_STAMPED_RE = re.compile(r"_\d{8}T\d{6}Z\.json$")


def _cutoff(today: date, days: int) -> str:
    return (today - timedelta(days=max(1, days))).isoformat()


def _ad_cutoff(dates: Iterable[str], today: date) -> str:
    """早於此日期的廣告可刪；最近 AD_KEEP_MIN_DAYS 個賽日永遠保留。"""
    recent = sorted(set(dates), reverse=True)
    if len(recent) <= AD_KEEP_MIN_DAYS:
        return ""
    return min(_cutoff(today, AD_DAYS), recent[AD_KEEP_MIN_DAYS - 1])


def _delete(engine: Engine, table: str, where: str, params: Dict[str, Any], apply: bool) -> int:
    with engine.begin() as conn:
        if apply:
            return int(conn.execute(text(f"DELETE FROM {table} WHERE {where}"), params).rowcount)
        return int(conn.execute(text(f"SELECT COUNT(*) FROM {table} WHERE {where}"), params).scalar())


def _clean_db(engine: Engine, today: date, apply: bool, out: Dict[str, Any]) -> None:
    tables = set(inspect(engine).get_table_names())
    rec = {"c": _cutoff(today, RECORD_DAYS)}
    jobs = []
    if "ad_packages" in tables:
        with engine.connect() as conn:
            dates = [str(r[0])[:10] for r in conn.execute(text("SELECT DISTINCT racing_date FROM ad_packages"))]
        cut = _ad_cutoff(dates, today)
        if cut:
            jobs.append(("ad_packages", "CAST(racing_date AS TEXT) < :c", {"c": cut}))
    jobs += [
        ("ops_incident_reports", "status = 'resolved' AND CAST(COALESCE(resolved_at, created_at) AS TEXT) < :c", rec),
        ("background_jobs", "COALESCE(status, '') <> 'running' AND CAST(COALESCE(updated_at, created_at) AS TEXT) < :c", rec),
        ("data_backlog", "status IN ('done', 'expired', 'skipped_manual') AND CAST(racing_date AS TEXT) < :c", rec),
        ("data_backlog_sync", "racing_date < :c", rec),
        ("meeting_tick_state", "course <> 'ALL' AND CAST(racing_date AS TEXT) < :c", rec),
    ]
    if {"index_sel_snapshots", "index_sel_scores"} <= tables:
        with engine.connect() as conn:
            latest = conn.execute(text("SELECT race_id FROM index_sel_snapshots ORDER BY id DESC LIMIT 1")).scalar()
        jobs.append((
            "index_sel_snapshots",
            "race_id < :c AND race_id NOT LIKE :keep "
            "AND race_id IN (SELECT race_id FROM index_sel_scores)",
            {"c": _cutoff(today, ODDS_DAYS).replace("-", ""), "keep": f"{str(latest or '')[:10]}%"},
        ))
    for table, where, params in jobs:
        if table not in tables:
            continue
        try:
            out["db"][table] = _delete(engine, table, where, params, apply)
        except Exception as e:
            out["errors"].append(f"{table}: {str(e)[:200]}")


def _dated(folder: Path) -> Dict[Path, str]:
    if not folder.is_dir():
        return {}
    return {p: m.group(1) for p in folder.iterdir() if (m := _DATE_RE.match(p.name))}


def _remove(path: Path, apply: bool) -> int:
    files = [f for f in path.rglob("*") if f.is_file()] if path.is_dir() else [path]
    size = sum(f.stat().st_size for f in files)
    if apply:
        shutil.rmtree(path) if path.is_dir() else path.unlink()
    return size


def _clean_files(base: Path, log_dir: Path, today: date, apply: bool, out: Dict[str, Any]) -> None:
    groups = [
        [base / "packages"],
        [base / "reply_context"],
        [base / "helper_form" / "packages", base / "helper_form" / "images"],
    ]
    n = size = 0
    for folders in groups:
        items: Dict[Path, str] = {}
        pinned: Set[str] = set()
        for folder in folders:
            items.update(_dated(folder))
            marker = folder / "_latest_id.txt"
            if marker.is_file():
                pinned.add(marker.read_text(encoding="utf-8").strip())
        cut = _ad_cutoff(items.values(), today)
        for p, d in items.items():
            if cut and d < cut and p.stem not in pinned:
                size += _remove(p, apply)
                n += 1
    # 歸檔只刪帶時間戳的舊版本，*_latest.json 保留
    cut = _cutoff(today, AD_DAYS)
    for folder, d in _dated(base / "archive").items():
        if d < cut and folder.is_dir():
            for f in folder.iterdir():
                if f.is_file() and _STAMPED_RE.search(f.name):
                    size += _remove(f, apply)
                    n += 1
    if log_dir.is_dir():
        limit = time.time() - max(1, LOG_DAYS) * 86400
        for f in log_dir.glob("*.log"):
            if f.stat().st_mtime < limit:
                size += _remove(f, apply)
                n += 1
    out["files"] = {"n": n, "bytes": size}


def run_retention(
    engine: Engine,
    *,
    apply: bool = False,
    today: Optional[date] = None,
    output_dir: Optional[Path] = None,
    log_dir: Optional[Path] = None,
) -> Dict[str, Any]:
    today = today or date.today()
    out: Dict[str, Any] = {"applied": apply, "db": {}, "files": {}, "errors": []}
    _clean_db(engine, today, apply, out)
    try:
        if output_dir is None:
            from ad_poster import default_output_dir

            output_dir = default_output_dir()
        _clean_files(Path(output_dir), log_dir or Path(__file__).resolve().parent / "logs", today, apply, out)
    except Exception as e:
        out["errors"].append(f"files: {str(e)[:200]}")
    return out


def main() -> int:
    p = argparse.ArgumentParser(description="清理過期的暫存紀錄")
    p.add_argument("--apply", action="store_true", help="實際刪除（預設只預覽）")
    args = p.parse_args()
    from meeting_pipeline import MeetingPipeline

    out = run_retention(MeetingPipeline().engine, apply=args.apply)
    print(json.dumps(out, ensure_ascii=False, indent=2))
    return 1 if out["errors"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
