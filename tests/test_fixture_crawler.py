"""賽期爬蟲：Lexbor 解析、兩位數月份、空頁不可當成成功。"""
from __future__ import annotations

import unittest
from unittest.mock import AsyncMock, patch

from fixture_crawler import (
    FIXTURE_URL,
    HKJCFixtureCrawler,
    fixture_month_params,
    fixture_page_month,
    parse_fixture_html,
)


DEC_HTML = """
<html><body>
<div>二0二六年十二月</div>
<table><tr>
<td><span>29</span>
<img src="/racing/content/Images/StaticFile/Chinese/fixture/hv.gif"/>
<img src="/racing/content/Images/StaticFile/Chinese/fixture/night.gif"/>
</td>
<td><span>26</span>
<img src="/racing/content/Images/StaticFile/Chinese/fixture/st.gif"/>
<img src="/racing/content/Images/StaticFile/Chinese/fixture/day.gif"/>
</td>
</tr></table>
</body></html>
"""

EMPTY_SHELL = "<html><body><div>沒有賽期</div></body></html>"


class FixtureParserTest(unittest.TestCase):
    def test_imports_racecard_parser(self):
        import racecard_crawler

        self.assertTrue(hasattr(racecard_crawler, "HKJCRaceCardCrawler"))

    def test_month_params_are_zero_padded(self):
        self.assertEqual(
            fixture_month_params(2027, 1),
            {"calyear": "2027", "calmonth": "01"},
        )
        self.assertIn("local/information/fixture", FIXTURE_URL)

    def test_parse_december_meetings(self):
        rows = parse_fixture_html(DEC_HTML, 2026, 12)
        got = {(r["racing_date"], r["course"], r["session"]) for r in rows}
        self.assertIn(("2026-12-29", "HV", "night"), got)
        self.assertIn(("2026-12-26", "ST", "day"), got)
        self.assertEqual(fixture_page_month(DEC_HTML), (2026, 12))

    def test_empty_shell_has_no_month(self):
        self.assertIsNone(fixture_page_month(EMPTY_SHELL))
        self.assertEqual(parse_fixture_html(EMPTY_SHELL, 2027, 1), [])


class FixtureFetchTest(unittest.IsolatedAsyncioTestCase):
    async def test_fetch_month_rejects_wrong_month_page(self):
        crawler = HKJCFixtureCrawler()
        response = AsyncMock()
        response.raise_for_status = lambda: None
        response.text = EMPTY_SHELL
        client = AsyncMock()
        client.get = AsyncMock(return_value=response)
        with self.assertRaises(RuntimeError):
            await crawler.fetch_month(client, 2027, 1)
        client.get.assert_awaited()
        kwargs = client.get.await_args.kwargs
        self.assertEqual(kwargs["params"]["calmonth"], "01")

    async def test_crawl_season_fails_when_a_month_is_empty(self):
        crawler = HKJCFixtureCrawler()

        async def fake_fetch(client, year, month):
            if (year, month) == (2027, 1):
                raise RuntimeError("賽期頁不是 2027-01")
            return DEC_HTML

        with patch.object(crawler, "fetch_month", side_effect=fake_fetch), patch.object(
            crawler, "save_fixtures", return_value=2
        ), patch("fixture_crawler.httpx.AsyncClient") as client_cls, patch(
            "fixture_crawler._season_months", return_value=[(2026, 12), (2027, 1)]
        ), patch("fixture_crawler.asyncio.sleep", new=AsyncMock()):
            client = AsyncMock()
            page = AsyncMock()
            page.raise_for_status = lambda: None
            page.text = DEC_HTML
            client.get = AsyncMock(return_value=page)
            client.__aenter__.return_value = client
            client.__aexit__.return_value = None
            client_cls.return_value = client
            out = await crawler.crawl_season()

        self.assertFalse(out["ok"])
        self.assertIn("2027-01", out["error"])
        self.assertGreaterEqual(out["parsed"], 1)
