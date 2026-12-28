"""
從 api_jjjc `GET /api/export/text-reports` 同步沿途走勢／事故報告 → text_reports。

schema：jjjc.text_reports.v1
report_type：running_comment | incident_report
可選 query：&report_type=…

映射：
  reports[].runners[].text → text_reports.report_text
  is_placeholder=true／空字 → 略過（視為 waiting，不寫假內容）
  entity_type=runner；entity_id 優先對歷史 runners.runner_id（race_id+horse_no），
    其次 upcoming_runners，最後 {race_id}_{horse_no}

上游補救（對齊 results）：
  export 空、只有 incident、或沿途全是 placeholder／suspicious 空殼時，
  先 POST /api/text-reports/fetch 再 re-export。
  否則作戰室會長駐「沿途評述不足」：馬會頁已有字，上游快照仍是空殼。

CLI：
  python jjjc_text_reports_sync.py --date 2026-09-06 --course ST
  python jjjc_text_reports_sync.py --from-file fixtures/jjjc_text_reports_ST_20260906_R1.json
"""
from __future__ import annotations

import argparse
import json
import os
import sqlite3
from typing import Any, Dict, List, Optional, Tuple

import httpx
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine

from etl_pipeline import SQLITE_DB_PATH, USE_SQLITE, resolve_database_url
from jjjc_export_common import (
    api_base,
    classify_payload_status,
    content_meta,
    effective_text,
    fetch_export_get,
    is_placeholder,
    load_payload_file,
    normalize_date,
    normalize_venue,
    safe_int,
)

try:
    from dotenv import load_dotenv

    load_dotenv(override=True)
except ImportError:
    pass

DATABASE_URL_SYNC = resolve_database_url()

SCHEMA_NAME = "jjjc.text_reports.v1"
EXPORT_PATH = "/api/export/text-reports"
ALLOWED_TYPES = frozenset({"running_comment", "incident_report"})

# JJJC 作戰室內部代號 → J18 text_reports.report_type
# racereport (R3)＝競賽報告；corunning (R4)＝沿途走位評述
REPORT_TYPE_ALIASES = {
    "running_comment": "running_comment",
    "corunning": "running_comment",
    "co_running": "running_comment",
    "running": "running_comment",
    "incident_report": "incident_report",
    "racereport": "incident_report",
    "race_report": "incident_report",
    "race-report": "incident_report",
    "incident": "incident_report",
}


def normalize_report_type(raw: Optional[str]) -> Optional[str]:
    """把 JJJC 內部名／別名正規成 J18 的 running_comment｜incident_report。"""
    key = str(raw or "").strip().lower().replace(" ", "_")
    if not key:
        return None
    return REPORT_TYPE_ALIASES.get(key) or (
        key if key in ALLOWED_TYPES else None
    )


def fetch_export(
    race_date: str,
    venue: str,
    race_no: Optional[int] = None,
    report_type: Optional[str] = None,
    base_url: Optional[str] = None,
    timeout: float = 60.0,
) -> Dict[str, Any]:
    extra = {}
    if report_type:
        extra["report_type"] = report_type
    return fetch_export_get(
        EXPORT_PATH,
        race_date=race_date,
        venue=venue,
        race_no=race_no,
        extra_params=extra or None,
        base_url=base_url,
        timeout=timeout,
    )


def _text_reports_fetch_timeout() -> float:
    try:
        return float(os.getenv("JJJC_TEXT_REPORTS_FETCH_TIMEOUT", "120") or 120)
    except (TypeError, ValueError):
        return 120.0


def trigger_text_reports_fetch(
    race_date: str,
    venue: str,
    *,
    base_url: Optional[str] = None,
    timeout: Optional[float] = None,
) -> Dict[str, Any]:
    """
    上游主動抓評述：POST {base}/api/text-reports/fetch?date=&venue=

    一次可補齊 corunning（沿途）+ incident（競賽報告）。
    export 空／缺沿途時必須先打呢步，否則 sync 永遠「評述不足」。
    """
    base = api_base(base_url)
    if not base:
        return {"ok": False, "error": "未設定 JJJC_API_BASE"}
    v = normalize_venue(venue) or str(venue or "").strip().upper()
    if v not in {"ST", "HV"}:
        return {"ok": False, "error": f"venue 必須係 ST|HV，收到：{venue!r}"}
    params = {"date": normalize_date(race_date), "venue": v}
    url = f"{base}/api/text-reports/fetch"
    to = float(timeout if timeout is not None else _text_reports_fetch_timeout())
    try:
        with httpx.Client(timeout=to, follow_redirects=True) as client:
            r = client.post(url, params=params)
        try:
            parsed = r.json()
            body = parsed if isinstance(parsed, dict) else {"raw": parsed}
        except Exception:
            body = {"raw_text": (r.text or "")[:300]}
        if r.status_code >= 400:
            return {
                "ok": False,
                "status_code": r.status_code,
                "error": f"HTTP {r.status_code}",
                "url": url,
                "response": body,
            }
        return {
            "ok": bool(body.get("ok", True)),
            "status_code": r.status_code,
            "url": url,
            "race_date": body.get("race_date") or params["date"],
            "venue_code": body.get("venue_code") or v,
            "report_count": safe_int(body.get("report_count")),
            "runner_count": safe_int(body.get("runner_count")),
            "corunning_races": safe_int(body.get("corunning_races")),
            "incident_races": safe_int(body.get("incident_races")),
            "status": body.get("status"),
            "response": body,
        }
    except Exception as e:
        return {"ok": False, "error": str(e)[:300], "url": url}


def _payload_report_types(payload: Dict[str, Any]) -> set[str]:
    """只算有正文的報告。整場 placeholder 不算已經有沿途評述。"""
    out: set[str] = set()
    for rep in payload.get("reports") or []:
        if not isinstance(rep, dict):
            continue
        rtype = normalize_report_type(rep.get("report_type"))
        if not rtype:
            continue
        runners = rep.get("runners") or []
        if any(effective_text(ru, "text", "report_text") for ru in runners if isinstance(ru, dict)):
            out.add(rtype)
    return out


def _comment_runner_stats(
    payload: Dict[str, Any], kind: str
) -> Tuple[int, int]:
    """(runner 列數, 有真正正文的列數)。placeholder／空字不算正文。"""
    total = 0
    real = 0
    for rep in payload.get("reports") or []:
        if not isinstance(rep, dict):
            continue
        if normalize_report_type(rep.get("report_type")) != kind:
            continue
        for ru in rep.get("runners") or []:
            if not isinstance(ru, dict):
                continue
            total += 1
            if effective_text(ru, "text", "report_text"):
                real += 1
    return total, real


def _needs_upstream_fetch(
    payload: Dict[str, Any], want: Optional[str]
) -> bool:
    """
    export 空、缺指定 kind、或目標 kind 全是空殼 → 需要 POST fetch。

    實測：
    - 2026-10-28 ST：fetch 前只有 incident_report
    - 2026-10-11 ST：export 已有 running_comment，但 status=suspicious、
      136 匹 text 全 null。馬會頁已有評述，唔再 fetch 就永遠 0 入庫。
    """
    reports = list(payload.get("reports") or [])
    status = str(payload.get("status") or "").strip().lower()
    if not reports:
        return True
    if status in {"empty", "unpublished", "waiting"}:
        return True
    present = _payload_report_types(payload)
    if want and want not in present:
        return True
    # 全日同步：有賽果評述鏈時缺沿途＝典型「只差一槍 fetch」
    if want is None and "running_comment" not in present:
        return True
    # 類型在，但每一列都是 placeholder／空字（可疑空殼）
    target = want or "running_comment"
    total, real = _comment_runner_stats(payload, target)
    if total > 0 and real == 0:
        return True
    if status == "suspicious" and real == 0 and (want is None or want == target):
        return True
    return False


def _ensure_table() -> None:
    if USE_SQLITE:
        conn = sqlite3.connect(SQLITE_DB_PATH)
        try:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS text_reports (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    entity_type TEXT NOT NULL,
                    entity_id TEXT NOT NULL,
                    report_type TEXT NOT NULL,
                    report_text TEXT NOT NULL,
                    report_text_clean TEXT,
                    source_api TEXT,
                    language TEXT DEFAULT 'zh-HK',
                    raw_json TEXT,
                    nlp_result TEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
                """
            )
            conn.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_text_reports_entity
                ON text_reports(entity_type, entity_id)
                """
            )
            conn.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_text_reports_lookup
                ON text_reports(entity_type, entity_id, report_type)
                """
            )
            conn.commit()
        finally:
            conn.close()
        return

    engine = create_engine(DATABASE_URL_SYNC)
    try:
        with engine.begin() as conn:
            conn.execute(
                text(
                    """
                    CREATE TABLE IF NOT EXISTS text_reports (
                        id SERIAL PRIMARY KEY,
                        entity_type VARCHAR(20) NOT NULL,
                        entity_id VARCHAR(50) NOT NULL,
                        report_type VARCHAR(50) NOT NULL,
                        report_text TEXT NOT NULL,
                        report_text_clean TEXT,
                        source_api VARCHAR(100),
                        language VARCHAR(20) DEFAULT 'zh-HK',
                        raw_json JSONB,
                        nlp_result TEXT,
                        created_at TIMESTAMPTZ DEFAULT NOW(),
                        updated_at TIMESTAMPTZ DEFAULT NOW()
                    )
                    """
                )
            )
            conn.execute(
                text(
                    """
                    CREATE INDEX IF NOT EXISTS idx_text_reports_entity
                    ON text_reports(entity_type, entity_id)
                    """
                )
            )
    finally:
        engine.dispose()


def _resolve_entity_id(conn, race_id: str, horse_no: int) -> str:
    """優先歷史 runners，其次 upcoming，最後 race_id_horse_no。"""
    for sql in (
        """
        SELECT runner_id FROM runners
        WHERE race_id = :race_id AND horse_no = :horse_no
        LIMIT 1
        """,
        """
        SELECT runner_id FROM upcoming_runners
        WHERE race_id = :race_id AND horse_no = :horse_no
        LIMIT 1
        """,
    ):
        nested = conn.begin_nested()
        try:
            row = conn.execute(
                text(sql),
                {"race_id": race_id, "horse_no": horse_no},
            ).first()
            nested.commit()
            if row and row[0]:
                return str(row[0])
        except Exception:
            nested.rollback()

    return f"{race_id}_{horse_no}"


def _existing_fingerprint(conn, entity_id: str, report_type: str) -> Tuple[Optional[int], Optional[str], Optional[str]]:
    row = conn.execute(
        text(
            """
            SELECT id, report_text, raw_json FROM text_reports
            WHERE entity_type = 'runner'
              AND entity_id = :eid
              AND report_type = :rtype
            ORDER BY id DESC
            LIMIT 1
            """
        ),
        {"eid": entity_id, "rtype": report_type},
    ).mappings().first()
    if not row:
        return None, None, None
    raw = row.get("raw_json")
    cua = None
    if raw:
        try:
            obj = json.loads(raw) if isinstance(raw, str) else raw
            if isinstance(obj, dict):
                cua = obj.get("content_updated_at")
        except (TypeError, json.JSONDecodeError):
            pass
    return int(row["id"]), str(row["report_text"] or ""), cua


def upsert_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    schema = payload.get("schema")
    if schema and schema != SCHEMA_NAME:
        raise ValueError(f"不支援的 schema：{schema}")

    reports: List[Dict[str, Any]] = list(payload.get("reports") or [])
    empty = not reports
    phase = classify_payload_status(payload, empty=empty)
    if empty:
        return {
            "ok": True,
            "waiting": True,
            "phase": phase,
            "report_count": 0,
            "runner_upserted": 0,
            "detail": "export reports=[]（waiting）",
            "content_updated_at": payload.get("content_updated_at"),
            "status": payload.get("status"),
        }
    if phase == "failed":
        return {
            "ok": False,
            "waiting": False,
            "phase": "failed",
            "error": f"status={payload.get('status')}",
        }

    _ensure_table()
    engine: Engine = create_engine(DATABASE_URL_SYNC)
    upserted = 0
    skipped_placeholder = 0
    skipped_unchanged = 0
    cleared_nlp = 0
    report_ids: List[str] = []

    try:
        with engine.begin() as conn:
            for rep in reports:
                rtype = normalize_report_type(rep.get("report_type"))
                if not rtype:
                    continue
                race_id = str(rep.get("race_id") or "").strip()
                if not race_id:
                    continue
                report_ids.append(f"{rtype}:{race_id}")
                meta = content_meta(payload, rep if isinstance(rep, dict) else None)
                cua = meta.get("content_updated_at")

                for ru in rep.get("runners") or []:
                    horse_no = safe_int(ru.get("horse_no"))
                    if horse_no is None:
                        continue
                    if is_placeholder(ru):
                        skipped_placeholder += 1
                        continue
                    body = effective_text(ru, "text", "report_text")
                    if not body:
                        skipped_placeholder += 1
                        continue

                    entity_id = _resolve_entity_id(conn, race_id, horse_no)
                    eid_row, old_text, old_cua = _existing_fingerprint(conn, entity_id, rtype)

                    # 幂等：content_updated_at 未變且正文相同 → 跳過（保留 nlp_result）
                    if (
                        eid_row is not None
                        and old_text == body
                        and cua
                        and old_cua
                        and str(cua) == str(old_cua)
                    ):
                        skipped_unchanged += 1
                        continue

                    raw_obj = {
                        **meta,
                        "race_id": race_id,
                        "horse_no": horse_no,
                        "report_type": rtype,
                        "report_type_raw": rep.get("report_type"),
                        "is_placeholder": False,
                        "runner": ru,
                    }
                    raw_s = json.dumps(raw_obj, ensure_ascii=False)
                    source_api = f"jjjc{EXPORT_PATH}"

                    if eid_row is not None:
                        # 正文變更 → 清 nlp_result 待重跑
                        if old_text != body:
                            cleared_nlp += 1
                        if USE_SQLITE:
                            conn.execute(
                                text(
                                    """
                                    UPDATE text_reports SET
                                      report_text = :txt,
                                      raw_json = :raw,
                                      source_api = :src,
                                      nlp_result = CASE
                                        WHEN report_text = :txt THEN nlp_result ELSE NULL
                                      END,
                                      updated_at = CURRENT_TIMESTAMP
                                    WHERE id = :id
                                    """
                                ),
                                {
                                    "txt": body,
                                    "raw": raw_s,
                                    "src": source_api,
                                    "id": eid_row,
                                },
                            )
                        else:
                            conn.execute(
                                text(
                                    """
                                    UPDATE text_reports SET
                                      report_text = :txt,
                                      raw_json = CAST(:raw AS jsonb),
                                      source_api = :src,
                                      nlp_result = CASE
                                        WHEN report_text = :txt THEN nlp_result ELSE NULL
                                      END,
                                      updated_at = NOW()
                                    WHERE id = :id
                                    """
                                ),
                                {
                                    "txt": body,
                                    "raw": raw_s,
                                    "src": source_api,
                                    "id": eid_row,
                                },
                            )
                    else:
                        if USE_SQLITE:
                            conn.execute(
                                text(
                                    """
                                    INSERT INTO text_reports
                                      (entity_type, entity_id, report_type, report_text,
                                       source_api, language, raw_json)
                                    VALUES
                                      ('runner', :eid, :rtype, :txt, :src, 'zh-HK', :raw)
                                    """
                                ),
                                {
                                    "eid": entity_id,
                                    "rtype": rtype,
                                    "txt": body,
                                    "src": source_api,
                                    "raw": raw_s,
                                },
                            )
                        else:
                            conn.execute(
                                text(
                                    """
                                    INSERT INTO text_reports
                                      (entity_type, entity_id, report_type, report_text,
                                       source_api, language, raw_json)
                                    VALUES
                                      ('runner', :eid, :rtype, :txt, :src, 'zh-HK',
                                       CAST(:raw AS jsonb))
                                    """
                                ),
                                {
                                    "eid": entity_id,
                                    "rtype": rtype,
                                    "txt": body,
                                    "src": source_api,
                                    "raw": raw_s,
                                },
                            )
                    upserted += 1
    finally:
        engine.dispose()

    waiting = upserted == 0 and skipped_placeholder > 0
    return {
        "ok": True,
        "waiting": waiting,
        "phase": "waiting" if waiting else "ready",
        "schema": schema or SCHEMA_NAME,
        "race_date": payload.get("race_date"),
        "venue_code": payload.get("venue_code"),
        "content_updated_at": payload.get("content_updated_at"),
        "status": payload.get("status"),
        "report_count": len(report_ids),
        "report_keys": report_ids,
        "runner_upserted": upserted,
        "skipped_placeholder_or_empty": skipped_placeholder,
        "skipped_unchanged": skipped_unchanged,
        "nlp_cleared_on_change": cleared_nlp,
        "detail": "僅 placeholder／空字（waiting）" if waiting else None,
    }


def sync_meeting(
    racing_date: str,
    course: str,
    race_no: Optional[int] = None,
    report_type: Optional[str] = None,
    from_file: Optional[str] = None,
    base_url: Optional[str] = None,
    *,
    auto_fetch: bool = True,
) -> Dict[str, Any]:
    """
    同步文字報告。report_type 接受 J18 名或 JJJC 別名（racereport／corunning）。
    若上游尚未開放 /api/export/text-reports，回 waiting（不累加硬失敗語意由 tick 處理）。

    export 空／缺沿途時（預設）會先 POST /api/text-reports/fetch 再重試 export，
    避免 tick／作戰室永遠卡在「沿途評述不足」而上游其實只差一槍 fetch。
    """
    want = normalize_report_type(report_type) if report_type else None
    # 先打正規名，再試 JJJC 內部代號（若 filter 被拒則退回不帶 filter）
    query_types: List[Optional[str]]
    if from_file:
        query_types = [want]
    elif want == "running_comment":
        query_types = ["running_comment", "corunning", None]
    elif want == "incident_report":
        query_types = ["incident_report", "racereport", None]
    else:
        query_types = [None]

    last: Dict[str, Any] = {}
    upstream_fetch: Optional[Dict[str, Any]] = None
    fetched_once = False

    for qt in query_types:
        try:
            if from_file:
                payload = load_payload_file(from_file)
            else:
                payload = fetch_export(
                    race_date=racing_date,
                    venue=course,
                    race_no=race_no,
                    report_type=qt,
                    base_url=base_url,
                )
                # export 空／缺沿途 → 主動 fetch → 再 export（完整自動鏈）
                if (
                    auto_fetch
                    and not fetched_once
                    and _needs_upstream_fetch(payload, want)
                ):
                    upstream_fetch = trigger_text_reports_fetch(
                        racing_date, course, base_url=base_url
                    )
                    fetched_once = True
                    try:
                        payload = fetch_export(
                            race_date=racing_date,
                            venue=course,
                            race_no=race_no,
                            report_type=qt,
                            base_url=base_url,
                        )
                    except Exception as e:
                        return {
                            "ok": False,
                            "waiting": False,
                            "phase": "failed",
                            "error": f"text-reports fetch 後 re-export 失敗：{e}",
                            "upstream_fetch": upstream_fetch,
                            "racing_date": normalize_date(racing_date),
                            "course": str(course).upper(),
                            "report_type_filter": qt or want,
                        }
        except Exception as e:
            err = str(e)
            route_missing = (
                "No route" in err
                or "404" in err
                or "Not Found" in err
                or "text-reports" in err.lower()
            )
            last = {
                "ok": False,
                "waiting": bool(route_missing),
                "phase": "waiting" if route_missing else "failed",
                "error": err,
                "racing_date": normalize_date(racing_date),
                "course": str(course).upper(),
                "report_type_filter": qt or want,
            }
            if upstream_fetch is not None:
                last["upstream_fetch"] = upstream_fetch
                last["auto_fetched"] = True
            # 整條路由不存在：無需再試別名
            if route_missing and "No route" in err:
                return last
            continue

        if str(payload.get("status") or "").strip().lower() == "unavailable":
            last = {
                "ok": False,
                "waiting": False,
                "phase": "failed",
                "error": "status=unavailable",
                "status": payload.get("status"),
                "racing_date": normalize_date(racing_date),
                "course": str(course).upper(),
            }
            if upstream_fetch is not None:
                last["upstream_fetch"] = upstream_fetch
                last["auto_fetched"] = True
            if from_file:
                return last
            continue

        out = upsert_payload(payload)
        out["racing_date"] = normalize_date(racing_date)
        out["course"] = str(course).upper()
        if qt or want:
            out["report_type_filter"] = qt or want
        if upstream_fetch is not None:
            out["upstream_fetch"] = upstream_fetch
            out["auto_fetched"] = True
            if out.get("waiting") and upstream_fetch.get("ok"):
                out["detail"] = (
                    (out.get("detail") or "export 無評述")
                    + "（已自動 text-reports fetch；"
                    f"corunning_races={upstream_fetch.get('corunning_races') or 0}／"
                    f"incident_races={upstream_fetch.get('incident_races') or 0}）"
                )
        # 有寫入或 from_file 一次即回
        if from_file or int(out.get("runner_upserted") or 0) > 0 or not out.get("waiting"):
            # 若指定 kind 但本輪 0 寫入且仍 waiting，可試下一別名
            if (
                want
                and not from_file
                and int(out.get("runner_upserted") or 0) == 0
                and out.get("waiting")
            ):
                last = out
                continue
            return out
        last = out
        if from_file:
            break
    return last or {
        "ok": False,
        "waiting": True,
        "phase": "waiting",
        "error": "text-reports export 無可用資料或路由不存在",
        "racing_date": normalize_date(racing_date),
        "course": str(course).upper(),
        "upstream_fetch": upstream_fetch,
        "auto_fetched": bool(upstream_fetch is not None),
    }


def main(argv: Optional[List[str]] = None) -> int:
    p = argparse.ArgumentParser(description="Sync api_jjjc text-reports → text_reports")
    p.add_argument("--date", help="YYYY-MM-DD")
    p.add_argument("--course", "--venue", dest="course", help="ST or HV")
    p.add_argument("--raceNo", type=int, default=None)
    p.add_argument(
        "--report-type",
        dest="report_type",
        choices=sorted(ALLOWED_TYPES),
        default=None,
    )
    p.add_argument("--from-file", dest="from_file")
    p.add_argument("--base-url", dest="base_url", default=None)
    args = p.parse_args(argv)

    if not args.from_file and (not args.date or not args.course):
        p.error("需要 --date 與 --course，或改用 --from-file")

    result = sync_meeting(
        racing_date=args.date or "",
        course=(args.course or "ST").upper(),
        race_no=args.raceNo,
        report_type=args.report_type,
        from_file=args.from_file,
        base_url=args.base_url,
    )
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result.get("ok") else 1


if __name__ == "__main__":
    raise SystemExit(main())
