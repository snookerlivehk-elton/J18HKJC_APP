"""
定期刪除不再需要的圖片與維運紀錄。
供日後評測的分析數據一律保留：賽果、預測、命中率、賠率快照、推介與文案內容、警示紀錄。

  python retention.py            # 預覽會清理多少
  python retention.py --apply    # 實際清理
"""
from __future__ import annotations

import argparse
import json
import os
import re
import time
from datetime import date, timedelta
from pathlib import Path
from typing import Any, Dict, Iterable, Optional

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

ENABLED = (os.getenv("RETENTION_ENABLED", "true") or "true").lower() in ("1", "true", "yes")
# 廣告海報與戰績圖（只刪圖片，推介內容保留）
AD_DAYS = int(os.getenv("RETENTION_AD_DAYS", "30") or 30)
# 休賽期也至少保留最近幾個賽日
AD_KEEP_MIN_DAYS = 4
# 背景工作與排程狀態等維運紀錄
RECORD_DAYS = int(os.getenv("RETENTION_RECORD_DAYS", "90") or 90)
LOG_DAYS = int(os.getenv("RETENTION_LOG_DAYS", "14") or 14)

_DATE_RE = re.compile(r"^(\d{4}-\d{2}-\d{2})[-_]")
_IMAGE_EXT = (".png", ".jpg", ".jpeg", ".webp")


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


def _clear_posters(engine: Engine, cut: str, apply: bool) -> int:
    """只清海報圖片，保留同一筆的推介與文案。"""
    where = "poster_png IS NOT NULL AND CAST(racing_date AS TEXT) < :c"
    with engine.begin() as conn:
        if apply:
            return int(conn.execute(text(f"UPDATE ad_packages SET poster_png = NULL WHERE {where}"), {"c": cut}).rowcount)
        return int(conn.execute(text(f"SELECT COUNT(*) FROM ad_packages WHERE {where}"), {"c": cut}).scalar())


def _clean_db(engine: Engine, today: date, apply: bool, out: Dict[str, Any]) -> None:
    tables = set(inspect(engine).get_table_names())
    rec = {"c": _cutoff(today, RECORD_DAYS)}
    if "ad_packages" in tables:
        try:
            with engine.connect() as conn:
                dates = [str(r[0])[:10] for r in conn.execute(text("SELECT DISTINCT racing_date FROM ad_packages"))]
            cut = _ad_cutoff(dates, today)
            if cut:
                out["db"]["ad_posters"] = _clear_posters(engine, cut, apply)
        except Exception as e:
            out["errors"].append(f"ad_posters: {str(e)[:200]}")
    jobs = [
        ("background_jobs", "COALESCE(status, '') <> 'running' AND CAST(COALESCE(updated_at, created_at) AS TEXT) < :c"),
        ("data_backlog_sync", "racing_date < :c"),
        ("meeting_tick_state", "course <> 'ALL' AND CAST(racing_date AS TEXT) < :c"),
    ]
    for table, where in jobs:
        if table not in tables:
            continue
        try:
            out["db"][table] = _delete(engine, table, where, rec, apply)
        except Exception as e:
            out["errors"].append(f"{table}: {str(e)[:200]}")


def _images(folder: Path) -> Dict[Path, str]:
    """回傳 {圖片路徑: 賽日}；日期取自第一層檔名或資料夾名。"""
    found: Dict[Path, str] = {}
    if not folder.is_dir():
        return found
    for p in folder.iterdir():
        m = _DATE_RE.match(p.name)
        if not m:
            continue
        for f in p.rglob("*") if p.is_dir() else [p]:
            if f.is_file() and f.suffix.lower() in _IMAGE_EXT:
                found[f] = m.group(1)
    return found


def _remove(path: Path, apply: bool) -> int:
    size = path.stat().st_size
    if apply:
        path.unlink()
    return size


def _clean_files(base: Path, log_dir: Path, today: date, apply: bool, out: Dict[str, Any]) -> None:
    n = size = 0
    for folder in (base / "packages", base / "helper_form" / "images"):
        items = _images(folder)
        marker = folder / "_latest_id.txt"
        pinned = marker.read_text(encoding="utf-8").strip() if marker.is_file() else ""
        cut = _ad_cutoff(items.values(), today)
        for p, d in items.items():
            if cut and d < cut and p.stem != pinned:
                size += _remove(p, apply)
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
