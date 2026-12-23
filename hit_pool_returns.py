"""
命中率頁的彩池回報：用賽前推介 × 官方派彩，按每注 $10 結算。

規則（與命中率榜 WIN／PLA／WQ／PQ 同一套頭兩／頭三位）：
  - 獨贏：頭兩位各買 $10，成本 $20；該馬有 WIN 派彩就取回該筆
  - 位置：頭兩位各買 $10，成本 $20；該馬有 PLACE 派彩就取回該筆
  - WQ／連贏：頭三位兩兩組合共 3 注，成本 $30；中冠亞那一組取 QUINELLA 派彩
  - PQ／位置Q：頭三位兩兩組合共 3 注，成本 $30；冠亞季配對可中最多 3 注

派彩金額按馬會 $10 一注單位，直接相加。淨回報 = 派彩合計 − 成本；
回報率 = 淨回報 / 成本。
"""
from __future__ import annotations

import re
from itertools import combinations
from typing import Any, Dict, Iterable, List, Mapping, Optional, Sequence, Tuple

UNIT_STAKE = 10.0

POOL_WIN = "WIN"
POOL_PLACE = "PLACE"
POOL_QIN = "QUINELLA"
POOL_QPL = "QUINELLA PLACE"

_POOL_ALIASES = {
    "WIN": POOL_WIN,
    "W": POOL_WIN,
    "獨贏": POOL_WIN,
    "独赢": POOL_WIN,
    "PLACE": POOL_PLACE,
    "PLA": POOL_PLACE,
    "位置": POOL_PLACE,
    "QUINELLA": POOL_QIN,
    "QIN": POOL_QIN,
    "連贏": POOL_QIN,
    "连赢": POOL_QIN,
    "QUINELLA PLACE": POOL_QPL,
    "QUINELLA_PLACE": POOL_QPL,
    "QPL": POOL_QPL,
    "位置Q": POOL_QPL,
    "位置q": POOL_QPL,
}


def normalize_pool(raw: Any) -> Optional[str]:
    key = str(raw or "").strip()
    if not key:
        return None
    return _POOL_ALIASES.get(key) or _POOL_ALIASES.get(key.upper())


def parse_combo(raw: Any) -> Tuple[int, ...]:
    parts = [p for p in re.split(r"[,/\-\s]+", str(raw or "").strip()) if p]
    nums: List[int] = []
    for part in parts:
        try:
            nums.append(int(part))
        except (TypeError, ValueError):
            continue
    return tuple(nums)


def combo_key(horses: Sequence[int], *, ordered: bool = False) -> Tuple[int, ...]:
    nums = [int(x) for x in horses]
    if ordered:
        return tuple(nums)
    return tuple(sorted(nums))


def index_payouts(
    rows: Iterable[Mapping[str, Any]],
) -> Dict[str, Dict[str, Dict[Tuple[int, ...], float]]]:
    """race_id → pool → combo → amount（同組合多筆取最後一筆）。"""
    out: Dict[str, Dict[str, Dict[Tuple[int, ...], float]]] = {}
    for row in rows:
        race_id = str(row.get("race_id") or "")
        pool = normalize_pool(row.get("bet_type") or row.get("pool"))
        combo = parse_combo(row.get("combination"))
        if not race_id or not pool or not combo:
            continue
        try:
            amount = float(row.get("payout_amount") if row.get("payout_amount") is not None else row.get("amount"))
        except (TypeError, ValueError):
            continue
        if amount < 0:
            continue
        key = combo if pool == POOL_WIN or pool == POOL_PLACE else combo_key(combo)
        out.setdefault(race_id, {}).setdefault(pool, {})[key] = amount
    return out


def _pair_bets(horse_nos: Sequence[int]) -> List[Tuple[int, int]]:
    nos = [int(x) for x in horse_nos]
    return [combo_key(pair) for pair in combinations(nos, 2)]  # type: ignore[misc]


def settle_pool_bet(
    *,
    pool: str,
    horse_nos: Sequence[int],
    dividends: Mapping[Tuple[int, ...], float],
    unit: float = UNIT_STAKE,
) -> Optional[Dict[str, float]]:
    """單場單池。該場沒有此池派彩則回 None（不計成本）。"""
    if not dividends:
        return None
    nos = [int(x) for x in horse_nos if x is not None]
    if pool in (POOL_WIN, POOL_PLACE):
        picks = nos[:2]
        if not picks:
            return None
        payout = 0.0
        hits = 0
        for no in picks:
            amt = dividends.get((int(no),))
            if amt is None:
                continue
            payout += float(amt)
            hits += 1
        cost = unit * len(picks)
    elif pool in (POOL_QIN, POOL_QPL):
        picks = nos[:3]
        pairs = _pair_bets(picks)
        if not pairs:
            return None
        payout = 0.0
        hits = 0
        for pair in pairs:
            amt = dividends.get(pair)
            if amt is None:
                continue
            payout += float(amt)
            hits += 1
        cost = unit * len(pairs)
    else:
        return None
    net = payout - cost
    return {
        "cost": cost,
        "payout": payout,
        "net": net,
        "hits": float(hits),
        "bets": cost / unit if unit else 0.0,
        "rate": (net / cost) if cost else 0.0,
    }


def empty_bucket() -> Dict[str, float]:
    return {
        "races": 0.0,
        "cost": 0.0,
        "payout": 0.0,
        "net": 0.0,
        "hits": 0.0,
        "bets": 0.0,
    }


def add_settle(bucket: Dict[str, float], settled: Mapping[str, float]) -> None:
    bucket["races"] += 1
    bucket["cost"] += float(settled["cost"])
    bucket["payout"] += float(settled["payout"])
    bucket["net"] += float(settled["net"])
    bucket["hits"] += float(settled.get("hits") or 0)
    bucket["bets"] += float(settled.get("bets") or 0)


def finalize_bucket(bucket: Mapping[str, float]) -> Dict[str, Any]:
    cost = float(bucket.get("cost") or 0)
    payout = float(bucket.get("payout") or 0)
    net = payout - cost
    races = int(bucket.get("races") or 0)
    return {
        "場次": races,
        "成本": round(cost, 2),
        "派彩": round(payout, 2),
        "淨回報": round(net, 2),
        "回報率%": round(100.0 * net / cost, 2) if cost else None,
        "中獎注數": int(bucket.get("hits") or 0),
        "總注數": int(bucket.get("bets") or 0),
    }


POOL_SPECS = (
    (POOL_WIN, "獨贏", 2),
    (POOL_PLACE, "位置", 2),
    (POOL_QIN, "WQ", 3),
    (POOL_QPL, "PQ", 3),
)
