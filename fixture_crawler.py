"""
HKJC 整季賽期表爬蟲。

資料來源：
  https://racing.hkjc.com/zh-hk/local/information/fixture
  參數 calyear / calmonth（月份必須兩位數；舊參數 CalMonth=1 會回到空頁）

寫入 fixtures；並為每個賽日初始化 meeting_pipeline 階段列。
"""
from __future__ import annotations

import argparse
import asyncio
import os
import re
from datetime import date, datetime
from typing import Any, Dict, List, Optional, Tuple

import httpx
from selectolax.lexbor import LexborHTMLParser as HTMLParser

try:
    from dotenv import load_dotenv
    load_dotenv(override=True)
except ImportError:
    pass

FIXTURE_URL = "https://racing.hkjc.com/zh-hk/local/information/fixture"

# 港季大約 9 月開季 → 翌年 7 月
MONTH_CN = {
    "一月": 1, "二月": 2, "三月": 3, "四月": 4, "五月": 5, "六月": 6,
    "七月": 7, "八月": 8, "九月": 9, "十月": 10, "十一月": 11, "十二月": 12,
}
WEEKDAY_CN = ["星期一", "星期二", "星期三", "星期四", "星期五", "星期六", "星期日"]


def _season_months(today: Optional[date] = None) -> List[Tuple[int, int]]:
    """回傳 (year, month) 列表：本季月份。"""
    today = today or date.today()
    # 若今天 >= 9 月，季年 = 今年；否則季年 = 去年
    season_start_year = today.year if today.month >= 9 else today.year - 1
    out = []
    for m in range(9, 13):
        out.append((season_start_year, m))
    for m in range(1, 8):
        out.append((season_start_year + 1, m))
    return out


def _parse_month_year_from_page(text: str, fallback_y: int, fallback_m: int) -> Tuple[int, int]:
    # 二0二六年九月 / 二〇二六年九月
    m = re.search(r"二[0〇]二([一二三四五六七八九〇零])年(十?[一二三四五六七八九]?月)", text)
    if m:
        y_map = {"〇": 0, "零": 0, "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9}
        year = 2020 + y_map.get(m.group(1), 6)
        mon_s = m.group(2)
        # normalize 十月/十一月/十二月/九月
        mon_map = {
            "一月": 1, "二月": 2, "三月": 3, "四月": 4, "五月": 5, "六月": 6,
            "七月": 7, "八月": 8, "九月": 9, "十月": 10, "十一月": 11, "十二月": 12,
        }
        month = mon_map.get(mon_s, fallback_m)
        return year, month
    m2 = re.search(r"(20\d{2})年\s*(\d{1,2})月", text)
    if m2:
        return int(m2.group(1)), int(m2.group(2))
    return fallback_y, fallback_m


def _course_from_img_src(src: str) -> Optional[str]:
    """相容經典 st.gif／hv.gif，以及新 CMS 路徑 st-ch／hv-ch。"""
    s = (src or "").lower().split("?")[0]
    name = s.rstrip("/").split("/")[-1]
    if name in ("st.gif", "st-ch", "st"):
        return "ST"
    if name in ("hv.gif", "hv-ch", "hv"):
        return "HV"
    if s.endswith("st.gif") or "/fixture/st" in s:
        return "ST"
    if s.endswith("hv.gif") or "/fixture/hv" in s:
        return "HV"
    return None


def fixture_month_params(year: int, month: int) -> Dict[str, str]:
    """新賽期頁只穩定接受兩位數月份。"""
    return {"calyear": str(int(year)), "calmonth": f"{int(month):02d}"}


def fixture_page_month(html: str) -> Optional[Tuple[int, int]]:
    """頁面自己標出的年月。空殼頁沒有月份標題，回傳 None。"""
    tree = HTMLParser(html or "")
    body_text = tree.body.text(strip=True) if tree.body else (html or "")
    year, month = _parse_month_year_from_page(body_text, 0, 0)
    if year and month:
        return year, month
    return None


def parse_fixture_html(html: str, cal_year: int, cal_month: int) -> List[dict]:
    tree = HTMLParser(html)
    body_text = tree.body.text(strip=True) if tree.body else html
    year, month = _parse_month_year_from_page(body_text, cal_year, cal_month)

    meetings = []
    for im in tree.css("img"):
        src = im.attributes.get("src") or ""
        course = _course_from_img_src(src)
        if not course:
            continue

        td = im.parent
        for _ in range(10):
            if td is None:
                break
            if td.tag == "td":
                break
            td = td.parent
        if td is None or td.tag != "td":
            continue

        day = None
        for child in td.css("a, span, div, font, b, strong"):
            t = (child.text(strip=True) or "").strip()
            if re.fullmatch(r"[1-9]|[12]\d|3[01]", t):
                day = int(t)
                break
        if day is None:
            # 後援：避免 61400 誤判 — 要求後面不是數字
            tm = re.match(r"^([1-9]|[12]\d|3[01])(?!\d)", (td.text(strip=True) or ""))
            if tm:
                day = int(tm.group(1))
        if day is None:
            continue

        html_td = (td.html or "").lower()
        is_night = "night.gif" in html_td or "/fixture/night" in html_td
        is_dusk = "dusk.gif" in html_td or "/fixture/dusk" in html_td
        is_day = (
            "day.gif" in html_td
            or "/fixture/day" in html_td
            or (not is_night and not is_dusk)
        )
        try:
            d = date(year, month, day)
        except ValueError:
            continue
        wd = WEEKDAY_CN[d.weekday()]
        meetings.append(
            {
                "racing_date": d.isoformat(),
                "course": course,
                "day_of_week": wd,
                "is_day_meeting": bool(is_day and not is_night),
                "session": "night" if is_night else ("dusk" if is_dusk else "day"),
            }
        )

    # 去重
    uniq = {}
    for m in meetings:
        uniq[(m["racing_date"], m["course"])] = m
    return list(uniq.values())


class HKJCFixtureCrawler:
    def __init__(self):
        self.headers = {
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
            ),
            "Accept-Language": "zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7",
            "Referer": "https://racing.hkjc.com/",
        }

    async def fetch_month(self, client: httpx.AsyncClient, year: int, month: int) -> str:
        r = await client.get(
            FIXTURE_URL,
            headers=self.headers,
            params=fixture_month_params(year, month),
            timeout=30.0,
        )
        r.raise_for_status()
        html = r.text
        page_month = fixture_page_month(html)
        if page_month != (int(year), int(month)):
            got = "無月份標題" if page_month is None else f"{page_month[0]}-{page_month[1]:02d}"
            raise RuntimeError(
                f"賽期頁不是 {year}-{month:02d}（實際 {got}，{len(html)} bytes）"
            )
        return html

    def save_fixtures(self, rows: List[dict]) -> int:
        from meeting_pipeline import MeetingPipeline

        pipe = MeetingPipeline()
        return pipe.upsert_fixtures(rows)

    async def crawl_season(self, today: Optional[date] = None) -> Dict[str, Any]:
        today = today or date.today()
        months = _season_months(today)
        all_rows: List[dict] = []
        failed_months: List[str] = []
        limits = httpx.Limits(max_connections=1, max_keepalive_connections=1)
        async with httpx.AsyncClient(limits=limits, follow_redirects=True) as client:
            # 無參數頁＝官網「當月」視圖，只作補漏；整季仍逐月抓。
            try:
                print("抓取賽期（當月預設頁）…")
                html = await client.get(FIXTURE_URL, headers=self.headers, timeout=30.0)
                html.raise_for_status()
                if fixture_page_month(html.text) is None:
                    raise RuntimeError(f"當月預設頁沒有月份標題（{len(html.text)} bytes）")
                rows = parse_fixture_html(html.text, today.year, today.month)
                print(f"  → {len(rows)} 個賽日")
                all_rows.extend(rows)
            except Exception as e:
                print(f"  預設頁失敗: {e}")
                failed_months.append(f"當月預設頁: {e}")

            for year, month in months:
                await asyncio.sleep(1.0)
                label = f"{year}-{month:02d}"
                try:
                    print(f"抓取賽期 {label} …")
                    html = await self.fetch_month(client, year, month)
                    rows = parse_fixture_html(html, year, month)
                    print(f"  → {len(rows)} 個賽日")
                    if not rows:
                        raise RuntimeError(f"{label} 頁面沒有解析到賽日")
                    all_rows.extend(rows)
                except Exception as e:
                    print(f"  失敗: {e}")
                    failed_months.append(f"{label}: {e}")

        # 去重
        uniq = {}
        for m in all_rows:
            uniq[(m["racing_date"], m["course"])] = m
        all_rows = list(uniq.values())

        n = self.save_fixtures(all_rows) if all_rows else 0
        ok = not failed_months and len(all_rows) > 0
        error = "；".join(failed_months) if failed_months else (
            "" if all_rows else "整季沒有解析到賽日"
        )
        print(f"完成：寫入／更新 {n} 筆 fixtures（解析到 {len(all_rows)}）")
        out: Dict[str, Any] = {
            "ok": ok,
            "parsed": len(all_rows),
            "saved": n,
            "rows": all_rows,
            "failed_months": failed_months,
        }
        if error:
            out["error"] = error
        return out


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="HKJC 整季賽期表爬蟲")
    args = parser.parse_args()
    crawler = HKJCFixtureCrawler()
    asyncio.run(crawler.crawl_season())
