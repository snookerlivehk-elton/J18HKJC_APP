"""廣告輸出：全賽日精選文案（標題／三場精選／hashtags）。"""
from __future__ import annotations

import json
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import httpx
import pandas as pd
from sqlalchemy import bindparam, create_engine, text

from etl_pipeline import SQLITE_DB_PATH, USE_SQLITE, resolve_database_url
from nlp_processor import NLPProcessor

if USE_SQLITE:
    DATABASE_URL_SYNC = f"sqlite:///{SQLITE_DB_PATH}"
else:
    DATABASE_URL_SYNC = resolve_database_url()

SOCIAL_COPY_FILE = "social_copy.json"

# 文案生成器版本：改 prompt／去雷同邏輯時要遞增。
# meeting_tick 發現 archive 嘅 gen_version 唔同就會自動 force 重產，唔使人手撳掣。
# paddock.6＝2026-11-29 人工確認可用；paddock.7＝禁表頭標籤；paddock.8＝恢復 11/29 FB/IG 一鍵發佈版式。
SOCIAL_COPY_GEN_VERSION = (
    os.getenv("AD_SOCIAL_GEN_VERSION") or "2026-11-29.paddock.8"
).strip() or "2026-11-29.paddock.8"

# ---------------------------------------------------------------------------
# 精選評述定稿規則（Canon）——以後出稿一律跟呢套；改規則先改呢度再遞增 gen_version。
# 來源：2026-11-29 ST 人工確認「短打／對比／先判斷」版本不錯。
# 預設語氣：high_interaction（名嘴互動版）；唔好用 professional 冷摘要腔頂替。
# ---------------------------------------------------------------------------
FEATURED_COMMENT_CANON = """【精選評述 Canon｜以後按呢套出】
聲線：本地名嘴練馬師即場拆局——簡練、趣味、篤定、客觀；要似真人，唔似模板／AI 摘要。
預設語氣：高互動型（high_interaction）。

三場必須分三種寫法（結構故意唔齊；係寫法，唔係要寫出標籤字）：
1) 短打：只拎 1 個死點，兩句內收功，明顯短過其餘兩場。
2) 前後對比：前回…之後／今次…對撞，重點在轉折，唔好報米數流水帳。
3) 先判斷後補事：第一句先講判斷，再補 1–2 個近績事實撑住。

硬禁：
- 正文出現結構表頭：「死點：」「判斷：」「短打：」「對比：」「角度：」——三種寫法要自然做，唔好標出來
- 三場都以「近績／近績：」開場（系統亦唔准再強加「近績：」前綴）
- 「XX先講：／走位先睇：」標籤開場；罐頭收尾口號
- 三場同一骨架：場景鈎子＋馬名＋日期＋米數流水帳＋「數據上／統計上／就唔同晒」收尾
- 逐句改寫官方賽績指引；每場最多 1–2 個可回溯 form_text 事實
- 貼士／心水／投注誘導用語

時間線：用上仗／之前／日期／上回等過去標記即可，可放句中；禁止「本場」寫未跑場次。
角度（步速／走位／恢復／路程）只係內部標籤，唔好寫進正文開場。
"""

# 精選評述字數上限（繁體字元）；略放寬以便寫出連貫、有判斷嘅短評
def _comment_max_chars() -> int:
    try:
        n = int(os.getenv("AD_COMMENT_MAX_CHARS", "120") or 120)
    except (TypeError, ValueError):
        n = 120
    return max(48, min(int(n), 160))


COMMENT_MAX_CHARS = _comment_max_chars()

# 精選馬只准綜合（fused）頭 N 名，減少「tip 第3但文案當焦點」落差
def featured_fused_top_n() -> int:
    try:
        n = int(os.getenv("AD_FEATURED_FUSED_TOP_N", "2") or 2)
    except (TypeError, ValueError):
        n = 2
    return max(1, min(int(n), 4))


# 三場精選必須用唔同觀察角度（P2-7）；角度只作內部標籤，唔好寫成「XX先講：」罐頭開場
# tail 欄位保留畀舊測試／剝離用，正式輸出唔再強制追加
OBSERVATION_ANGLES: List[Tuple[str, str, str]] = [
    ("pace", "步速", ""),
    ("position", "走位", ""),
    ("recovery", "恢復", ""),
    ("distance", "路程", ""),
]
_ANGLE_BY_LABEL = {label: (key, label, tail) for key, label, tail in OBSERVATION_ANGLES}
# 舊版罐頭收尾／標籤開場——一律剝走，避免成品似模板
_ANGLE_TAIL_RE = re.compile(
    r"(，)?("
    r"賽前可對照[^。]{0,28}"
    r"|焦點在出閘節奏會否再主導前段"
    r"|關鍵係閘位同埋直路取位能否重複"
    r"|要睇末段續力有冇再透出來"
    r"|留意今仗距離切換後適性會否到位"
    r"|出閘一亂，成局就變"
    r"|閘位同直路，先至講得成"
    r"|末段透得起，先有得傾"
    r"|距離一轉，適性先係答案"
    r"|值得留意其是否能夠挑戰領放馬"
    r"|值得留意其走勢是否會有改變。?"
    r"|模型觀察值得跟進"
    r"|值得跟住睇"
    r")$"
)
_ANGLE_OPENER_RE = re.compile(
    r"^(步速先講|出閘呢下|出閘節奏方面|近績步速上|"
    r"走位先睇|走位痕跡上|閘位同路線|閘位與路線上|"
    r"末段先論|末段續力上|恢復力呢邊|收鞭後恢復上|"
    r"路程呢點|路程適性上|距離一轉|距離切換上)[：:]\s*"
)
# 撞模板時用自然起筆（唔好再用「標籤：」開場）
_ANGLE_OPENERS: Dict[str, Tuple[str, ...]] = {
    "步速": ("", "出閘嗰下——"),
    "走位": ("", "路線呢邊——"),
    "恢復": ("", "末段嗰下——"),
    "路程": ("", "呢個距離——"),
}
_TEMPLATE_OPEN_RE = re.compile(r"^(上仗|近績[：:]|近績顯示)")
_SHANG_JIN_RE = re.compile(r"^上仗(?P<body>.+?)(?:。|；)?\s*今仗(?P<now>.+)$")
_AI_FILLER_RE = re.compile(
    r"(模型觀察[：:]\s*|呢種[^，。]{2,18}係模型(?:觀察|跟進)重點[，,]?|"
    r"係模型跟進重點[，,]?|公開近績同模型推演[，,]?|"
    r"只講研究觀察[，,]?唔講貼士[。]?|"
    r"數據上唔似[^。]{0,16}|統計上唔易[^。]{0,16}|"
    r"就唔同晒)"
)

# UI / API 用的語氣預設鍵值（預設高互動型；選項順序以預設為先）
TONE_HIGH_INTERACTION = "high_interaction"
TONE_PROFESSIONAL = "professional"
TONE_PASSIONATE = "passionate"
DEFAULT_TONE = TONE_HIGH_INTERACTION

TONE_PRESETS: Dict[str, Dict[str, str]] = {
    TONE_HIGH_INTERACTION: {
        "label": "高互動型",
        "hint": "真人名嘴拆局：自然、有脾氣、唔似模板／AI 流水帳。（預設）",
        "style_block": """語氣：高互動型＝真人名嘴對住鏡頭即場拆（預設）
- 三場要故意寫到「唔齊」：一場短打、一場前後對比、一場先判斷後補事。
- 像真人講波：有場可以兩句收功，有場可以慢慢拆轉折；唔好三場同一長度同節奏。
- 禁止「標籤：」開場；禁止「數據上／統計上／就唔同晒」罐頭收尾。
- 少用模型觀察／值得跟住睇等 AI 口頭禪。
- 適量港式助詞，但唔好整篇口水話。
- 禁止投注誘導：唔好寫心水、貼士、跟注、回報、必中。""",
    },
    TONE_PROFESSIONAL: {
        "label": "專業型",
        "hint": "馬房同事口吻：篤定、乾淨、唔似報告模板。",
        "style_block": """語氣：專業型＝馬房同事短評
- 篤定、乾淨；像對同事講「呢仗死位喺邊」，唔好像公文或 AI 摘要。
- 開場直接入事實，收尾用你自己嘅一句，三場句式必須互異。
- 禁止標籤式開場同罐頭收尾。
- 禁止投注誘導：唔好寫心水、貼士、跟注、回報、必中。""",
    },
    TONE_PASSIONATE: {
        "label": "熱情型",
        "hint": "賽前短片旁白：有氣勢，但仍要自然、唔似模板。",
        "style_block": """語氣：熱情型＝賽前短片旁白
- 有氣勢、有節奏；但每場要有唔同呼吸，唔好三場同一高潮句。
- 忠於近績事實；禁止罐頭開場／收尾。
- 禁止投注誘導：唔好寫心水、貼士、跟注、回報、必中。""",
    },
}

# Facebook / IG 一鍵發佈骨架（頭尾固定；中間 title／subtitle／精選由 LLM 填）
# 對齊 2026-11-29 人工確認可貼版本：日期頭 → 形勢筆記 → 正文 → CTA → 免責 → hashtag
POST_GREETING = (
    "J18.hk 賽前形勢筆記：跟足公開近績同走勢對照，整理三場值得細睇嘅觀察，供各位參考。"
)
POST_CTA = "即刻打開手機瀏覽器登入 j18.hk 查看即時賽事數據。"
POST_DISCLAIMER = (
    "⚠️ 內容只供資料研究及參考，不構成投注建議；未滿18歲切勿參與賭博。"
)
POST_FOOTER_LINES: List[str] = [POST_CTA, POST_DISCLAIMER]

# 發佈用 hashtag（固定尾段；保留用戶確認清單方便一次複製）
PUBLISH_HASHTAGS: List[str] = [
    "#香港賽馬",
    "#賽馬",
    "#賽馬貼士",
    "#賽馬心水",
    "#四重彩",
    "#賽馬會",
    "#賽事分析",
    "#賽馬預測",
    "#馬龍",
    "#賽馬賠率",
    "#賽馬直播",
    "#HKJC",
    "#獨贏",
    "#過關",
    "#J18賽馬",
    "#HorseRacingTips",
]

_WEEKDAY_ZH = ["星期一", "星期二", "星期三", "星期四", "星期五", "星期六", "星期日"]
_VENUE_ZH = {"ST": "沙田", "HV": "跑馬地"}


def post_footer_text() -> str:
    return "\n\n".join(POST_FOOTER_LINES)


def post_greeting_text() -> str:
    return POST_GREETING


HK_WRITING_RULES = """文筆必須像「香港本地」發出嘅公開數據研究貼文，唔好似國語翻譯腔，亦唔好似賭波／貼士廣告：
1) 用香港繁體書面語／港式社交文；產品定位係「公開賽事資料的統計與模型研究」，不是投注服務。
2) 禁止國語翻譯腔同內地用語，例如：很不错、值得关注、本场赛事、实力强劲、不容小觑、
   表现亮眼、稳操胜券、各位粉丝、今天推荐、比较看好、值得一看、选手、赛况、干货。
3) 改用港式說法，例如：今晚、有睇頭、值得留意、形勢／走勢、望空、沿欄、模型觀察、
   統計傾向、唔錯、有得傾、邊場、點睇、留意下。
4) 標題、subtitle、comment、basis 全部用繁體；可自然夾少少英文 hashtag，但正文唔好夾雜簡體。
5) 唔好寫到好似機械翻譯：避免「進行分析」「進行關注」「進行分享」呢類書面官腔。
6) 唔好自行加入免責／宣傳結尾；系統會在文末自動附加固定聲明。
7) 禁用／高風險語意（出現即改寫）：貼士、心水、推介注項、必中、穩贏、穩賺、回報率承諾、
   跟注、跟車、注碼、投注建議、買邊、賭、賠率比較、派彩、獎金、翻本、保證、內幕、
   「照住買」「跟住落」。模型輸出只可寫成「研究觀察／統計傾向／模型推演結果」。
8) 優先用語：公開數據、統計分析、特徵整合、模型推演、歷史回測、模型紀錄、系統更新、
   研究參考、數據追蹤、方法說明、場次分析範例。
9) 正文唔好發明 hashtag；系統會在貼文最尾附加固定發佈標籤。"""


DEFAULT_SOCIAL_SYSTEM_PROMPT = (
    "你是香港本地當紅「名嘴練馬師」——但寫出來必須像真人即場拆局（J18）。\n"
    "產品只做公開數據統計、模型推演與歷史紀錄展示；不提供投注、賠率、注碼、跟注或任何賭博服務。\n"
    "根據全賽日「綜合分析名單」與官方近績文字，揀 3 場最值得拆的場次，每場 1 匹馬。\n"
    "\n"
    + FEATURED_COMMENT_CANON
    + "\n"
    "固定貼文結構（系統會另加日期頭／形勢筆記開場／CTA／免責／hashtag，你唔好重複寫）：\n"
    "A) 開頭｜一句有脾氣的主題（唔好似工作報告標題）\n"
    "B) 副題｜一句帶節奏嘅補充（可選）\n"
    "C) 本體｜三場重點評述（嚴格跟 Canon 三種寫法；禁止叫人下注）\n"
    "\n"
    "你必須遵守：\n"
    "1) 精選馬必須來自各場 candidates（以綜合分析名單為主）；不可另選名單外的馬。\n"
    "1b) candidates 已限綜合頭名（fused top-N）；只能從中揀。\n"
    "2) comment 只能引用該馬 form_text 事實，不可虛構，唔好用勝率％湊字數。\n"
    "2b) 賽前貼文：過去時間線可放句中；禁止「本場」指未跑場次。\n"
    "2c) 三場 angle 互異（步速／走位／恢復／路程），只寫 JSON 唔寫進正文開場。\n"
    "3) 標題要吸引、有立場，不可「穩膽／必中」，不可貼士／心水口吻。\n"
    f"4) 每匹馬 comment 繁體中文，{COMMENT_MAX_CHARS} 字內。\n"
    "5) 優先：綜合頭位、model+ai 雙軌、或近績有明確死點／轉折。\n"
    "6) hashtag 研究向；日夜／場地交系統校正。\n"
    "7) " + HK_WRITING_RULES + "\n"
    "\n"
    "嚴格輸出 JSON（不要 markdown 代碼塊）：\n"
    "{\n"
    '  "title": "有死點、忠於事實、唔似報告嘅標題",\n'
    '  "subtitle": "可選，1 句補充（唔好官腔）",\n'
    '  "featured": [\n'
    "    {\n"
    '      "race_no": 1,\n'
    '      "race_id": "20260909HV01",\n'
    '      "horse_no": 3,\n'
    '      "horse_name": "馬名",\n'
    f'      "comment": "{COMMENT_MAX_CHARS}字內真人短評（跟 Canon）",\n'
    '      "angle": "步速",\n'
    '      "basis": "簡短說明為何揀這場"\n'
    "    }\n"
    "  ],\n"
    '  "hashtags": []\n'
    "}\n"
    "featured 必須剛好 3 項；若資料不足也要盡量根據已有資料挑 3 項。"
    "唔好輸出大量 hashtag（系統會附加固定發佈標籤）。"
)


def normalize_tone(tone: Optional[str]) -> str:
    key = str(tone or "").strip().lower()
    aliases = {
        "專業": TONE_PROFESSIONAL,
        "專業型": TONE_PROFESSIONAL,
        "professional": TONE_PROFESSIONAL,
        "熱情": TONE_PASSIONATE,
        "熱情型": TONE_PASSIONATE,
        "passionate": TONE_PASSIONATE,
        "高互動": TONE_HIGH_INTERACTION,
        "高互動型": TONE_HIGH_INTERACTION,
        "high_interaction": TONE_HIGH_INTERACTION,
        "high-interaction": TONE_HIGH_INTERACTION,
        "interactive": TONE_HIGH_INTERACTION,
    }
    return aliases.get(key, key if key in TONE_PRESETS else DEFAULT_TONE)


def tone_label(tone: Optional[str]) -> str:
    key = normalize_tone(tone)
    return TONE_PRESETS[key]["label"]


def tone_style_block(tone: Optional[str]) -> str:
    key = normalize_tone(tone)
    return TONE_PRESETS[key]["style_block"]


def build_system_prompt(tone: Optional[str] = None) -> str:
    return (
        DEFAULT_SOCIAL_SYSTEM_PROMPT
        + "\n\n"
        + tone_style_block(tone)
        + "\n\n請嚴格依上述語氣同香港文筆要求寫作。"
    )


def parse_llm_json(content: str) -> Dict[str, Any]:
    """Robust JSON parse for chat model outputs (fences / trailing text)."""
    text = str(content or "").strip()
    if not text:
        raise ValueError("LLM 回傳空白內容")

    candidates: List[str] = [text]
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", text, flags=re.IGNORECASE)
    if fence:
        candidates.insert(0, fence.group(1).strip())

    # 擷取第一個 { ... } 區塊
    start = text.find("{")
    end = text.rfind("}")
    if start >= 0 and end > start:
        candidates.append(text[start : end + 1])

    last_err: Optional[Exception] = None
    for cand in candidates:
        try:
            data = json.loads(cand)
            if isinstance(data, dict):
                return data
        except Exception as e:  # noqa: BLE001
            last_err = e
            continue
    raise ValueError(f"LLM JSON 解析失敗：{last_err}")


def social_copy_path(output_root: Path) -> Path:
    return Path(output_root) / SOCIAL_COPY_FILE


def load_social_copy(output_root: Path) -> Dict[str, Any]:
    p = social_copy_path(output_root)
    if not p.is_file():
        return {}
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except Exception:
        return {}


def save_social_copy(output_root: Path, data: Dict[str, Any]) -> Path:
    p = social_copy_path(output_root)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return p


def count_candidate_races(copy_data: Dict[str, Any]) -> int:
    n = 0
    for race in list((copy_data or {}).get("races") or []):
        if (
            list(race.get("fused_picks") or [])
            or list(race.get("model_picks") or [])
            or list(race.get("ai_picks") or [])
        ):
            n += 1
    return n


_PUBLIC_SYSTEM_MARKERS = (
    "LLM 暫時未能",
    "已用推介自動補齊",
    "自動補齊精選",
    "自動補齊：",
)


def _is_system_subtitle(text: str) -> bool:
    s = str(text or "")
    return any(m in s for m in _PUBLIC_SYSTEM_MARKERS)


# 近績跑法用詞：若完全無時間線，易被讀成今晚已經開跑
_RACE_RUNNING_MARKERS = (
    "出閘",
    "直路上",
    "直路",
    "領放",
    "二疊",
    "沿欄",
    "仍居第",
    "居最後",
    "保持同速",
    "進一步落後",
    "進展不大",
    "走二疊",
)
# 已有過去時間線（唔一定要開場寫「近績」）
_PAST_FORM_ANYWHERE_RE = re.compile(
    r"(近績|上仗|往績|過往|歷史|之前|上回|前仗|再之前|返千|回師|"
    r"\d{1,2}/\d{1,2})"
)
_PAST_FORM_PREFIX_RE = re.compile(r"^(近績|上仗|往績|過往|歷史|上回|之前)")
_GENERIC_CHALLENGE_TAIL = "值得留意其是否能夠挑戰領放馬"
# 舊邏輯強加嘅「近績：」開場——一律剝走
_FORCED_JINJI_OPEN_RE = re.compile(r"^近績[：:]\s*")
# LLM 常把 Canon 三種寫法寫成表頭——一律剝走
_STRUCTURE_LABEL_OPEN_RE = re.compile(
    r"^(死點|判斷|短打|對比|前後對比|先判斷|角度|觀察角度|步速|走位|恢復|路程)[：:]\s*"
)


def _needs_prerace_form_frame(text: str) -> bool:
    """只有「完全無過去時間線」又寫到似現場跑緊，先要補時間線。"""
    s = str(text or "").strip()
    if not s:
        return False
    if _PAST_FORM_ANYWHERE_RE.search(s):
        return False
    return any(m in s for m in _RACE_RUNNING_MARKERS)


def _frame_as_prerace_form_comment(text: str) -> str:
    """賽前語氣校正：禁止一律加「近績：」（三場同一開場正是模板元兇）。"""
    s = str(text or "").strip()
    if not s:
        return s
    # 弱化重複罐頭收尾（高互動模型常抄同一句）
    if s.endswith(_GENERIC_CHALLENGE_TAIL):
        s = s[: -len(_GENERIC_CHALLENGE_TAIL)].rstrip("，,；; ")
        s = f"{s}，步速走位會否重演先係關鍵" if s else "步速走位會否重演先係關鍵"
    # 剝走舊版強加嘅「近績：」
    s = _FORCED_JINJI_OPEN_RE.sub("", s).lstrip()
    if s.startswith("本場"):
        s = s[2:].lstrip("，, ")
    if not _needs_prerace_form_frame(s):
        return s
    # 仍無時間線：用「上回」自然帶過，唔好再用「近績：」
    if not _PAST_FORM_PREFIX_RE.match(s):
        s = "上回" + s
    return s


def _detect_observation_angle(text: str, preferred: Optional[str] = None) -> str:
    if preferred and preferred in _ANGLE_BY_LABEL:
        return preferred
    s = str(text or "")
    if any(k in s for k in ("出閘", "步速", "快步", "中等步")):
        return "步速"
    if any(k in s for k in ("走位", "二疊", "沿欄", "領放", "直路")):
        return "走位"
    if any(k in s for k in ("恢復", "追回", "續進", "末段")):
        return "恢復"
    if any(k in s for k in ("路程", "適性", "距離", "米")):
        return "路程"
    return preferred or "步速"


def _apply_angle_ending(comment: str, angle_label: str) -> str:
    """剝走罐頭開場／收尾同 AI 口頭禪，只保留自然短評並截斷字數。

    不再強制追加角度口號——呢一步正正係「似模板」嘅元兇。
    """
    del angle_label  # 角度只作分配標籤，唔再寫進正文
    s = str(comment or "").strip()
    s = _FORCED_JINJI_OPEN_RE.sub("", s)
    s = _STRUCTURE_LABEL_OPEN_RE.sub("", s)
    s = _ANGLE_OPENER_RE.sub("", s)
    s = _AI_FILLER_RE.sub("", s)
    s = _ANGLE_TAIL_RE.sub("", s).rstrip("，,；;。.!！ ")
    s = re.sub(r"[，,]{2,}", "，", s)
    s = re.sub(r"\s{2,}", " ", s).strip(" ，,；;")
    limit = _comment_max_chars()
    if len(s) > limit:
        s = s[:limit].rstrip("，,；;。.!！ ")
    return s[:limit]


def _diversify_jinji_openings(rows: List[Dict[str, Any]]) -> None:
    """若 ≥2 場以「近績」開場，剝走開場詞，逼出唔同起筆。"""
    if len(rows) < 2:
        return
    jinji_idx = [
        i
        for i, row in enumerate(rows)
        if str(row.get("comment") or "").lstrip().startswith(("近績", "近績：", "近績:"))
    ]
    if len(jinji_idx) < 2:
        return
    # 保留最多一場可以近績開；其餘剝走前綴
    for i in jinji_idx[1:]:
        c = str(rows[i].get("comment") or "").lstrip()
        c = re.sub(r"^近績[：:]?\s*", "", c)
        rows[i]["comment"] = _apply_angle_ending(c, str(rows[i].get("angle") or "步速"))


def _rewrite_shang_jin_template(comment: str, angle_label: str, opener_idx: int = 0) -> str:
    """把「上仗…今仗…」罐頭兩段式，改成自然敘事（唔用標籤開場）。"""
    s = str(comment or "").strip()
    m = _SHANG_JIN_RE.match(s)
    openers = _ANGLE_OPENERS.get(angle_label) or _ANGLE_OPENERS["步速"]
    opener = openers[opener_idx % len(openers)]
    if not m:
        if _TEMPLATE_OPEN_RE.match(s):
            body = _TEMPLATE_OPEN_RE.sub("", s, count=1).lstrip("：: ")
            return f"{opener}{body}" if opener else body
        return s
    past = str(m.group("body") or "").strip(" ，,；;")
    now = str(m.group("now") or "").strip(" ，,；;")
    if past and now:
        core = f"{past}——而家要睇{now}"
    elif past:
        core = past
    else:
        core = now or s
    return f"{opener}{core}" if opener else core


def _break_template_sameness(rows: List[Dict[str, Any]]) -> None:
    """若 ≥2 場都用同一開場模板，就地改寫開場，減低抄寫感。"""
    if len(rows) < 2:
        return
    template_hits = 0
    for row in rows:
        c = str(row.get("comment") or "")
        if _SHANG_JIN_RE.match(c) or _TEMPLATE_OPEN_RE.match(c):
            template_hits += 1
    if template_hits < 2:
        return
    for i, row in enumerate(rows):
        angle = str(row.get("angle") or "步速")
        raw = str(row.get("comment") or "")
        rewritten = _rewrite_shang_jin_template(raw, angle, opener_idx=i)
        row["comment"] = _apply_angle_ending(rewritten, angle)


def _assign_distinct_angles(rows: List[Dict[str, Any]]) -> None:
    """就地為 featured 分配互唔重複嘅觀察角度，並改寫收尾。"""
    used: set[str] = set()
    for i, row in enumerate(rows):
        preferred = str(row.get("angle") or "").strip()
        if preferred not in _ANGLE_BY_LABEL:
            preferred = _detect_observation_angle(str(row.get("comment") or ""), None)
        if preferred in used:
            preferred = ""
            for _key, label, _tail in OBSERVATION_ANGLES:
                if label not in used:
                    preferred = label
                    break
            if not preferred:
                preferred = OBSERVATION_ANGLES[i % len(OBSERVATION_ANGLES)][1]
        used.add(preferred)
        row["angle"] = preferred
        row["comment"] = _apply_angle_ending(str(row.get("comment") or ""), preferred)
    _break_template_sameness(rows)
    _diversify_jinji_openings(rows)


def _primary_picks_for_race(race: Dict[str, Any]) -> Tuple[List[Dict[str, Any]], str]:
    fused = list(race.get("fused_picks") or [])
    model = list(race.get("model_picks") or [])
    ai = list(race.get("ai_picks") or [])
    if fused:
        return fused, "fused"
    if model:
        return model, "model"
    return ai, "ai"


def _race_pick_index(copy_data: Optional[Dict[str, Any]]) -> Dict[str, Dict[int, Dict[str, Any]]]:
    """race_id → horse_no → meta（fused_rank / dual_track / score…），只含 top-N。"""
    top_n = featured_fused_top_n()
    out: Dict[str, Dict[int, Dict[str, Any]]] = {}
    for race in list((copy_data or {}).get("races") or []):
        race_id = str(race.get("race_id") or "").strip()
        if not race_id:
            continue
        primary, pool = _primary_picks_for_race(race)
        model_hnos = {
            int(p.get("horse_no"))
            for p in list(race.get("model_picks") or [])
            if p.get("horse_no") is not None
        }
        ai_hnos = {
            int(p.get("horse_no"))
            for p in list(race.get("ai_picks") or [])
            if p.get("horse_no") is not None
        }
        fused_list = list(race.get("fused_picks") or [])
        fused_rank_map = {}
        for idx, p in enumerate(fused_list):
            try:
                fused_rank_map[int(p.get("horse_no"))] = idx + 1
            except Exception:
                continue
        bucket: Dict[int, Dict[str, Any]] = {}
        for idx, p in enumerate(primary[:top_n]):
            try:
                horse_no = int(p.get("horse_no"))
            except Exception:
                continue
            sources = {pool}
            if pool == "fused":
                if horse_no in model_hnos:
                    sources.add("model")
                if horse_no in ai_hnos:
                    sources.add("ai")
            dual = "model" in sources and "ai" in sources
            try:
                share = float(p.get("share_pct") or 0.0)
            except Exception:
                share = 0.0
            in_fused = 1 if pool == "fused" or horse_no in fused_rank_map else 0
            score = (in_fused, 1 if dual else 0, 1, share)
            bucket[horse_no] = {
                "horse_no": horse_no,
                "horse_name": str(p.get("horse_name") or "").strip(),
                "tag": str(p.get("tag") or ""),
                "share_pct": p.get("share_pct"),
                "pool": pool,
                "sources": sorted(sources),
                "dual_track": dual,
                "fused_rank": fused_rank_map.get(horse_no),
                "pool_rank": idx + 1,
                "score": list(score),
            }
        out[race_id] = bucket
    return out


def _format_pick_reason_label(reason: Dict[str, Any]) -> str:
    parts: List[str] = []
    fr = reason.get("fused_rank")
    if fr:
        parts.append(f"綜合第{fr}")
    else:
        parts.append(f"{reason.get('pool') or '名單'}第{reason.get('pool_rank') or '?'}")
    if reason.get("dual_track"):
        parts.append("雙軌")
    score = reason.get("score")
    if isinstance(score, (list, tuple)) and score:
        parts.append(f"score={tuple(score)}")
    by = str(reason.get("selected_by") or "")
    if by.startswith("fallback"):
        parts.append("Fallback揀")
    elif by == "remapped":
        parts.append("已校正至頭N")
    else:
        parts.append("LLM揀")
    angle = reason.get("angle")
    if angle:
        parts.append(f"角度:{angle}")
    return "｜".join(parts)


def _build_pick_reason(
    *,
    meta: Optional[Dict[str, Any]],
    selected_by: str,
    angle: str = "",
) -> Dict[str, Any]:
    meta = dict(meta or {})
    reason = {
        "selected_by": selected_by,
        "pool": meta.get("pool"),
        "fused_rank": meta.get("fused_rank"),
        "pool_rank": meta.get("pool_rank"),
        "dual_track": bool(meta.get("dual_track")),
        "score": list(meta.get("score") or []),
        "share_pct": meta.get("share_pct"),
        "sources": list(meta.get("sources") or []),
        "angle": angle or "",
    }
    reason["label"] = _format_pick_reason_label(reason)
    return reason


def _prefer_form_ai_comment(race_id: str, horse_no, comment: str) -> str:
    """賽績評價已經是同一套練馬師短評時，賽前文案直接用它，不再另寫一遍。"""
    try:
        hno = int(horse_no)
    except (TypeError, ValueError):
        return comment
    try:
        from form_ai_analyst import load_public_summaries

        stored = (load_public_summaries(race_id).get(hno) or "").strip()
    except Exception:
        return comment
    return stored or comment


def _humanize_comment(
    text: str, *, daypart: str = "今日", max_chars: Optional[int] = COMMENT_MAX_CHARS
) -> str:
    """精選評述轉人話：去掉能量／走位技術字串，日馬唔用今晚，並標明近績時間線。

    max_chars 只用於生成時收斂長度。貼文排版傳 None，避免半句截斷。
    """
    body = str(text or "").strip().replace("\n", " ")
    body = re.sub(r"能量\s*[：:]?\s*[\d.]+(?:\s*同\s*[\d.]+)?%?", "", body)
    body = re.sub(r"\b\d+W\d+P\d+S\b", "", body, flags=re.I)
    body = re.sub(r"\b\d+W\d+W\b", "", body, flags=re.I)
    body = re.sub(r"share[_\s-]?pct\s*[：:=]?\s*[\d.]+", "", body, flags=re.I)
    body = re.sub(r"[ \t]{2,}", " ", body).strip(" ，,;；")
    if daypart in {"今日", "聽日"}:
        body = body.replace("今晚", daypart).replace("今夜", daypart)
        if daypart == "聽日":
            body = body.replace("今日", "聽日")
    if not body or len(body) < 4:
        return f"{daypart}數據走勢值得留意，有得傾"
    body = _frame_as_prerace_form_comment(body)
    if max_chars is None:
        return body
    return body[: max(0, int(max_chars))]


def _meeting_blob(
    copy_data: Optional[Dict[str, Any]] = None,
    social_data: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """合併 meeting；social 空白欄位唔好覆蓋 copy／package 已有值。"""
    meeting: Dict[str, Any] = {}
    meeting.update(dict((copy_data or {}).get("meeting") or {}))
    for key, value in dict((social_data or {}).get("meeting") or {}).items():
        if value is None:
            continue
        if isinstance(value, str) and not value.strip():
            continue
        meeting[key] = value
    return meeting


def _meeting_is_night(meeting: Dict[str, Any]) -> bool:
    session = str(
        meeting.get("session") or meeting.get("theme") or meeting.get("day_night") or ""
    ).strip()
    course = str(meeting.get("course") or meeting.get("venue_code") or "").upper()
    low = session.lower()
    if "夜" in session or low in {"night", "eve", "evening"} or "night" in low:
        return True
    if "日" in session or low in {"day", "daytime", "afternoon"} or "day" in low:
        return False
    return course == "HV"


def _meeting_daypart_from_copy(copy_data: Optional[Dict[str, Any]]) -> str:
    from datetime import datetime, timedelta, timezone

    meeting = (copy_data or {}).get("meeting") or {}
    if _meeting_is_night(meeting):
        return "今晚"
    race_date = str(meeting.get("racing_date") or meeting.get("date") or "")[:10]
    if race_date:
        try:
            hk = timezone(timedelta(hours=8))
            rd = datetime.strptime(race_date, "%Y-%m-%d").date()
            if rd > datetime.now(hk).date():
                return "聽日"
        except Exception:
            pass
    return "今日"


def _venue_zh_from_meeting(meeting: Dict[str, Any]) -> str:
    raw = str(
        meeting.get("venue")
        or meeting.get("venue_name")
        or meeting.get("course")
        or meeting.get("venue_code")
        or ""
    ).strip()
    up = raw.upper()
    if up in _VENUE_ZH:
        return _VENUE_ZH[up]
    if "沙田" in raw or up == "ST":
        return "沙田"
    if "跑馬地" in raw or "谷" in raw or up == "HV":
        return "跑馬地"
    return raw or "沙田"


def _weekday_zh_from_meeting(meeting: Dict[str, Any]) -> str:
    wd = str(meeting.get("weekday") or "").strip()
    if wd:
        return wd
    race_date = str(meeting.get("racing_date") or meeting.get("date") or "")[:10]
    try:
        from datetime import datetime

        return _WEEKDAY_ZH[datetime.strptime(race_date, "%Y-%m-%d").weekday()]
    except Exception:
        return ""


def _date_zh_from_meeting(meeting: Dict[str, Any]) -> str:
    race_date = str(meeting.get("racing_date") or meeting.get("date") or "")[:10]
    try:
        from datetime import datetime

        dt = datetime.strptime(race_date, "%Y-%m-%d")
        return f"{dt.year}年{dt.month}月{dt.day}日"
    except Exception:
        return race_date


def _clock_hhmm_from_meeting(meeting: Dict[str, Any], *, is_night: bool) -> str:
    """開跑時間顯示成 HH:MM（例 18:45／13:00）。"""
    candidates = [
        meeting.get("start_time"),
        meeting.get("first_post_time"),
        meeting.get("race_time"),
        meeting.get("post_time"),
    ]
    for raw in candidates:
        s = str(raw or "").strip()
        if not s:
            continue
        m = re.search(r"T(\d{2}):(\d{2})", s)
        if m:
            return f"{m.group(1)}:{m.group(2)}"
        m = re.search(r"\b(\d{1,2}):(\d{2})\b", s)
        if m:
            return f"{int(m.group(1)):02d}:{m.group(2)}"
        m = re.search(r"(晚上|下午|上午)?\s*(\d{1,2})\s*時\s*(\d{1,2})?\s*分?", s)
        if m:
            hh = int(m.group(2))
            mm = int(m.group(3) or 0)
            period = m.group(1) or ""
            if period == "晚上" and hh < 12:
                hh += 12
            elif period == "下午" and hh < 12:
                hh += 12
            elif period == "上午" and hh == 12:
                hh = 0
            return f"{hh:02d}:{mm:02d}"
    return "18:45" if is_night else "13:00"


def format_meeting_header_line(
    copy_data: Optional[Dict[str, Any]] = None,
    social_data: Optional[Dict[str, Any]] = None,
) -> str:
    """例：2026年11月29日, 星期日, 沙田, 13:00"""
    meeting = _meeting_blob(copy_data, social_data)
    date_zh = _date_zh_from_meeting(meeting)
    weekday = _weekday_zh_from_meeting(meeting)
    venue = _venue_zh_from_meeting(meeting)
    clock = _clock_hhmm_from_meeting(meeting, is_night=_meeting_is_night(meeting))
    parts = [p for p in (date_zh, weekday, venue, clock) if p]
    return ", ".join(parts)


def _publish_hashtags_for_copy(
    copy_data: Optional[Dict[str, Any]] = None, extra: Optional[List[str]] = None
) -> List[str]:
    """發佈 hashtag 用固定清單；extra 只作相容，唔再改研究向短標籤。"""
    tags = list(PUBLISH_HASHTAGS)
    seen = set(tags)
    for t in list(extra or []):
        s = str(t or "").strip().replace("＃", "#")
        if not s:
            continue
        if not s.startswith("#"):
            s = "#" + s.lstrip("#")
        if s in seen:
            continue
        if s in {
            "#J18",
            "#賽事數據",
            "#模型分析",
            "#公開數據",
            "#日馬",
            "#夜馬",
            "#沙田",
            "#跑馬地",
        }:
            continue
        tags.append(s)
        seen.add(s)
    return tags


def _correct_hashtags_in_text(body: str, copy_data: Optional[Dict[str, Any]]) -> str:
    """兼容舊貼文：若正文仍有日夜／場地短標籤，按賽日校正。"""
    text = str(body or "").replace("＃", "#")
    meeting = (copy_data or {}).get("meeting") or {}
    course = str(meeting.get("course") or meeting.get("venue_code") or "").upper()
    session = str(meeting.get("session") or "")
    is_night = (
        "夜" in session
        or session.lower() == "night"
        or (course == "HV" and "日" not in session)
    )
    if is_night:
        text = text.replace("#日馬", "#夜馬")
    else:
        text = text.replace("#夜馬", "#日馬")
    if course in {"ST", "沙田"} or "沙田" in session:
        text = text.replace("#跑馬地", "#沙田")
    elif course in {"HV", "跑馬地", "谷"} or "跑馬地" in session or "谷" in session:
        text = text.replace("#沙田", "#跑馬地")
    return text


def _race_no_sort_key(item: Dict[str, Any]) -> tuple:
    raw = (item or {}).get("race_no")
    try:
        return (0, int(raw))
    except (TypeError, ValueError):
        return (1, str(raw or ""))


def sort_featured_by_race_no(
    featured: Optional[List[Dict[str, Any]]] = None,
) -> List[Dict[str, Any]]:
    """精選按場次號排列（貼文閱讀順序）。"""
    rows = [dict(x) for x in list(featured or []) if isinstance(x, dict)]
    rows.sort(key=_race_no_sort_key)
    return rows


def format_social_post_text(
    social_data: Dict[str, Any], *, copy_data: Optional[Dict[str, Any]] = None
) -> str:
    """
    Facebook / IG 一次複製發佈格式（對齊 2026-11-29 確認版）：

    日期頭
    形勢筆記開場
    標題／副題
    三場精選
    CTA + 免責
    hashtags
    """
    merged_copy = dict(copy_data or {})
    if "meeting" not in merged_copy:
        merged_copy["meeting"] = {}
    merged_copy["meeting"] = _meeting_blob(merged_copy, social_data)
    daypart = _meeting_daypart_from_copy(merged_copy)
    lines: List[str] = []

    header = format_meeting_header_line(merged_copy, social_data)
    if header:
        lines.append(header)
        lines.append("")

    lines.append(post_greeting_text())
    lines.append("")

    featured = sort_featured_by_race_no((social_data or {}).get("featured") or [])
    title = str((social_data or {}).get("title") or "").strip()
    if title:
        if daypart in {"今日", "聽日"}:
            title = title.replace("今晚", daypart).replace("今夜", daypart)
            title = title.replace("夜賽", "日賽").replace("夜馬", "日馬")
            if daypart == "聽日":
                title = title.replace("今日", "聽日")
        lines.append(title)
    subtitle = str((social_data or {}).get("subtitle") or "").strip()
    if _is_system_subtitle(subtitle):
        subtitle = ""
    if subtitle:
        if daypart in {"今日", "聽日"}:
            subtitle = subtitle.replace("今晚", daypart).replace("今夜", daypart)
            subtitle = subtitle.replace("夜賽", "日賽").replace("夜馬", "日馬")
            if daypart == "聽日":
                subtitle = subtitle.replace("今日", "聽日")
        lines.append(subtitle)
    if title or subtitle:
        lines.append("")

    for item in featured:
        race_no = item.get("race_no") or "?"
        horse_no = item.get("horse_no") or "?"
        horse_name = item.get("horse_name") or ""
        comment = _humanize_comment(
            item.get("comment") or "", daypart=daypart, max_chars=None
        )
        lines.append(f"第{race_no}場｜{horse_no} {horse_name}".rstrip())
        if comment:
            lines.append(str(comment))
        lines.append("")

    # 發佈模板固定 CTA／免責；忽略舊 social 長 footer
    lines.append(post_footer_text())
    lines.append("")

    hashtags = _publish_hashtags_for_copy(merged_copy, extra=None)
    if hashtags:
        lines.append(" ".join(str(t) for t in hashtags))

    text = "\n".join(lines).strip() + "\n"
    return _correct_hashtags_in_text(text, merged_copy)


class AdSocialCopywriter:
    def __init__(self) -> None:
        self.nlp = NLPProcessor()
        self.engine = create_engine(DATABASE_URL_SYNC)

    def is_ready(self) -> bool:
        return self.nlp.is_ready()

    def _request_headers(self) -> Dict[str, str]:
        headers = dict(self.nlp._headers())
        # OpenRouter 建議帶 referer／title，可減少被拒機會
        if "openrouter.ai" in str(self.nlp.base_url or "").lower():
            headers.setdefault("HTTP-Referer", "https://j18.hk")
            headers.setdefault("X-Title", "J18AI Plus+ Ad Social Copy")
        return headers

    def load_formguide_map(self, race_ids: List[str]) -> Dict[str, Dict[int, str]]:
        race_ids = [str(x) for x in race_ids if x]
        if not race_ids:
            return {}
        stmt = text(
            "SELECT race_id, horse_no, form_text "
            "FROM upcoming_formguide WHERE race_id IN :race_ids"
        ).bindparams(bindparam("race_ids", expanding=True))
        try:
            df = pd.read_sql(stmt, self.engine, params={"race_ids": race_ids})
        except Exception:
            return {}
        out: Dict[str, Dict[int, str]] = {}
        for row in df.itertuples():
            try:
                out.setdefault(str(row.race_id), {})[int(row.horse_no)] = str(
                    row.form_text or ""
                ).strip()
            except Exception:
                continue
        return out

    def build_llm_payload(
        self,
        copy_data: Dict[str, Any],
        *,
        custom_prompt: str = "",
        tone: Optional[str] = None,
    ) -> str:
        meeting = (copy_data or {}).get("meeting") or {}
        races = list((copy_data or {}).get("races") or [])
        form_map = self.load_formguide_map([str(r.get("race_id") or "") for r in races])
        tone_key = normalize_tone(tone)
        top_n = featured_fused_top_n()

        packed_races: List[Dict[str, Any]] = []
        for race in races:
            race_id = str(race.get("race_id") or "")
            fused_picks = list(race.get("fused_picks") or [])
            model_picks = list(race.get("model_picks") or [])
            ai_picks = list(race.get("ai_picks") or [])
            model_hnos = {
                int(p.get("horse_no"))
                for p in model_picks
                if p.get("horse_no") is not None
            }
            ai_hnos = {
                int(p.get("horse_no"))
                for p in ai_picks
                if p.get("horse_no") is not None
            }

            # 主池：綜合；無綜合時退回模型 → AI（與海報對齊）；一律只取頭 N
            primary, pool_source = _primary_picks_for_race(race)
            fused_rank_map = {}
            for idx, p in enumerate(fused_picks):
                try:
                    fused_rank_map[int(p.get("horse_no"))] = idx + 1
                except Exception:
                    continue

            candidates: List[Dict[str, Any]] = []
            seen: set[int] = set()
            for pool_rank, p in enumerate(primary[:top_n], start=1):
                try:
                    horse_no = int(p.get("horse_no"))
                except Exception:
                    continue
                if horse_no in seen:
                    continue
                seen.add(horse_no)
                sources = [pool_source]
                if pool_source == "fused":
                    if horse_no in model_hnos:
                        sources.append("model")
                    if horse_no in ai_hnos:
                        sources.append("ai")
                form_text = form_map.get(race_id, {}).get(horse_no, "")
                if len(form_text) > 220:
                    form_text = form_text[:220] + "…"
                candidates.append(
                    {
                        "pool": pool_source,
                        "sources": sources,
                        "dual_track": (
                            pool_source == "fused"
                            and horse_no in model_hnos
                            and horse_no in ai_hnos
                        ),
                        "fused_rank": fused_rank_map.get(horse_no),
                        "pool_rank": pool_rank,
                        "horse_no": horse_no,
                        "horse_name": str(p.get("horse_name") or "").strip(),
                        "tag": str(p.get("tag") or ""),
                        "share_pct": p.get("share_pct"),
                        "form_text": form_text,
                    }
                )

            packed_races.append(
                {
                    "race_no": race.get("race_no"),
                    "race_id": race_id,
                    "race_name": race.get("race_name") or "",
                    "distance": race.get("distance"),
                    "pick_pool": pool_source,
                    "candidates": candidates,
                }
            )

        payload = {
            "meeting": {
                "batch_id": meeting.get("batch_id"),
                "racing_date": meeting.get("racing_date"),
                "course": meeting.get("course"),
                "n_races": meeting.get("n_races"),
            },
            "rules": {
                "pick_three_races": True,
                "one_horse_per_race": True,
                "candidates_from_fused_primary": True,
                "featured_fused_top_n": top_n,
                "comment_source": "form_text_only",
                "comment_max_chars": COMMENT_MAX_CHARS,
                "must_be_factual": True,
                "prerace_copy": True,
                "form_comments_must_mark_past_runs": True,
                "forbid_benchang_for_tonight": True,
                "vary_featured_endings": True,
                "distinct_observation_angles": ["步速", "走位", "恢復", "路程"],
                "writing_locale": "hong_kong_social",
                "avoid_mandarin_translation_tone": True,
                "do_not_include_footer": True,
            },
            "tone": tone_key,
            "tone_label": tone_label(tone_key),
            "custom_prompt": str(custom_prompt or "").strip(),
            "races": packed_races,
        }
        return json.dumps(payload, ensure_ascii=False, indent=2)

    def _score_candidate(
        self, cand: Dict[str, Any], sources: set[str]
    ) -> Tuple[int, int, int, float]:
        """優先：綜合池 → 雙軌共識 → 有近績 → 份額。"""
        in_fused = 1 if "fused" in sources or cand.get("pool") == "fused" else 0
        dual = 1 if ("model" in sources and "ai" in sources) else 0
        has_form = 1 if str(cand.get("form_text") or "").strip() else 0
        try:
            share = float(cand.get("share_pct") or 0.0)
        except Exception:
            share = 0.0
        return (in_fused, dual, has_form, share)

    def build_fallback_featured(
        self, copy_data: Dict[str, Any], *, limit: int = 3
    ) -> List[Dict[str, Any]]:
        """當 LLM 失敗／不足 3 場時，用綜合推介（退回模型／AI）+ 近績自動補齊。"""
        top_n = featured_fused_top_n()
        race_rows: List[Dict[str, Any]] = []
        pick_index = _race_pick_index(copy_data)
        for race in list((copy_data or {}).get("races") or []):
            race_id = str(race.get("race_id") or "").strip()
            if not race_id:
                continue
            primary, pool_source = _primary_picks_for_race(race)
            model_hnos = {
                int(p.get("horse_no"))
                for p in list(race.get("model_picks") or [])
                if p.get("horse_no") is not None
            }
            ai_hnos = {
                int(p.get("horse_no"))
                for p in list(race.get("ai_picks") or [])
                if p.get("horse_no") is not None
            }

            by_horse: Dict[int, Dict[str, Any]] = {}
            sources_map: Dict[int, set[str]] = {}
            for p in primary[:top_n]:
                try:
                    horse_no = int(p.get("horse_no"))
                except Exception:
                    continue
                sources = {pool_source}
                if pool_source == "fused":
                    if horse_no in model_hnos:
                        sources.add("model")
                    if horse_no in ai_hnos:
                        sources.add("ai")
                sources_map[horse_no] = sources
                if horse_no not in by_horse:
                    by_horse[horse_no] = {
                        "horse_no": horse_no,
                        "horse_name": str(p.get("horse_name") or "").strip(),
                        "tag": str(p.get("tag") or ""),
                        "share_pct": p.get("share_pct"),
                        "form_text": "",
                        "pool": pool_source,
                        "source": pool_source,
                    }
            if not by_horse:
                continue

            form_map = self.load_formguide_map([race_id]).get(race_id, {})
            best = None
            best_score = (-1, -1, -1, -1.0)
            for horse_no, cand in by_horse.items():
                cand["form_text"] = form_map.get(horse_no, "")
                score = self._score_candidate(cand, sources_map.get(horse_no, set()))
                if score > best_score:
                    best_score = score
                    best = cand
            if not best:
                continue

            form = str(best.get("form_text") or "").strip()
            daypart = _meeting_daypart_from_copy(copy_data)
            if form:
                comment = _humanize_comment(form, daypart=daypart)
            else:
                tag = str(best.get("tag") or "推介").strip() or "推介"
                comment = f"{tag}走勢值得留意，有得傾"[:COMMENT_MAX_CHARS]
            comment = _prefer_form_ai_comment(race_id, best.get("horse_no"), comment)

            dual = "model" in sources_map.get(int(best["horse_no"]), set()) and "ai" in sources_map.get(
                int(best["horse_no"]), set()
            )
            basis = "自動補齊：綜合推介"
            if pool_source != "fused":
                basis = f"自動補齊：{pool_source}（無綜合名單）"
            elif dual:
                basis = "自動補齊：綜合推介（雙軌共識）"

            meta = (pick_index.get(race_id) or {}).get(int(best["horse_no"]))
            reason = _build_pick_reason(meta=meta, selected_by="fallback", angle="")
            race_rows.append(
                {
                    "race_no": race.get("race_no"),
                    "race_id": race_id,
                    "horse_no": best.get("horse_no"),
                    "horse_name": best.get("horse_name"),
                    "comment": comment,
                    "basis": basis,
                    "pick_reason": reason,
                    "_score": best_score,
                }
            )

        race_rows.sort(key=lambda x: x.get("_score") or (0, 0, 0, 0), reverse=True)
        out = []
        for row in race_rows[:limit]:
            row = dict(row)
            row.pop("_score", None)
            out.append(row)
        _assign_distinct_angles(out)
        for row in out:
            pr = dict(row.get("pick_reason") or {})
            pr["angle"] = row.get("angle") or pr.get("angle") or ""
            pr["label"] = _format_pick_reason_label(pr)
            row["pick_reason"] = pr
        return out

    def _normalize_result(
        self,
        raw: Dict[str, Any],
        custom_prompt: str,
        *,
        tone: Optional[str] = None,
        copy_data: Optional[Dict[str, Any]] = None,
        source: str = "llm",
    ) -> Dict[str, Any]:
        featured = raw.get("featured") if isinstance(raw.get("featured"), list) else []
        clean_rows: List[Dict[str, Any]] = []
        seen_races: set[str] = set()
        pick_index = _race_pick_index(copy_data)
        form_maps: Dict[str, Dict[int, str]] = {}
        selected_by_default = (
            "fallback" if str(source or "").startswith("fallback") else "llm"
        )

        for item in featured:
            if not isinstance(item, dict):
                continue
            race_id = str(item.get("race_id") or "").strip()
            if not race_id or race_id in seen_races:
                continue
            daypart = _meeting_daypart_from_copy(copy_data)
            comment = _humanize_comment(str(item.get("comment") or "").strip(), daypart=daypart)
            try:
                horse_no = int(item.get("horse_no"))
            except Exception:
                horse_no = None
            horse_name = str(item.get("horse_name") or "").strip()
            allowed = pick_index.get(race_id) or {}
            selected_by = selected_by_default
            meta = allowed.get(horse_no) if horse_no is not None else None

            # P1-6：精選馬必須喺 fused top-N；否則校正去頭名並重寫近績 comment
            if allowed and (horse_no is None or horse_no not in allowed):
                # 優先揀 dual_track，否則 pool_rank 最小
                replacement = sorted(
                    allowed.values(),
                    key=lambda m: (
                        0 if m.get("dual_track") else 1,
                        int(m.get("pool_rank") or 99),
                    ),
                )[0]
                horse_no = int(replacement["horse_no"])
                horse_name = str(replacement.get("horse_name") or horse_name)
                meta = replacement
                selected_by = "remapped"
                if race_id not in form_maps:
                    form_maps[race_id] = self.load_formguide_map([race_id]).get(race_id, {})
                form = str(form_maps[race_id].get(horse_no) or "").strip()
                if form:
                    comment = _humanize_comment(form, daypart=daypart)
                else:
                    comment = _humanize_comment(
                        f"{replacement.get('tag') or '推介'}走勢值得留意",
                        daypart=daypart,
                    )

            if horse_no is None:
                continue
            comment = _prefer_form_ai_comment(race_id, horse_no, comment)
            seen_races.add(race_id)
            angle_hint = str(item.get("angle") or "").strip()
            row = {
                "race_no": item.get("race_no"),
                "race_id": race_id,
                "horse_no": horse_no,
                "horse_name": horse_name,
                "comment": comment[:COMMENT_MAX_CHARS],
                "basis": str(item.get("basis") or "").strip(),
                "angle": angle_hint if angle_hint in _ANGLE_BY_LABEL else "",
                "pick_reason": _build_pick_reason(
                    meta=meta, selected_by=selected_by, angle=angle_hint
                ),
            }
            clean_rows.append(row)

        # 不足 3 場時用本地推介補齊
        if len(clean_rows) < 3 and copy_data:
            for fb in self.build_fallback_featured(copy_data, limit=6):
                rid = str(fb.get("race_id") or "")
                if not rid or rid in seen_races:
                    continue
                seen_races.add(rid)
                clean_rows.append(fb)
                if len(clean_rows) >= 3:
                    break

        _assign_distinct_angles(clean_rows[:3] if len(clean_rows) >= 3 else clean_rows)
        for row in clean_rows:
            pr = dict(row.get("pick_reason") or {})
            pr["angle"] = row.get("angle") or pr.get("angle") or ""
            pr["selected_by"] = pr.get("selected_by") or selected_by_default
            pr["label"] = _format_pick_reason_label(pr)
            row["pick_reason"] = pr

        hashtags = raw.get("hashtags") if isinstance(raw.get("hashtags"), list) else []
        clean_tags: List[str] = []
        for tag in hashtags:
            s = str(tag or "").strip()
            if not s:
                continue
            if not s.startswith("#"):
                s = "#" + s.lstrip("#")
            if s not in clean_tags:
                clean_tags.append(s)

        tone_key = normalize_tone(tone)
        daypart = _meeting_daypart_from_copy(copy_data)
        title = str(raw.get("title") or "").strip()
        subtitle = str(raw.get("subtitle") or "").strip()
        if _is_system_subtitle(subtitle):
            subtitle = ""
        if daypart in {"今日", "聽日"}:
            title = title.replace("今晚", daypart).replace("今夜", daypart)
            subtitle = subtitle.replace("今晚", daypart).replace("今夜", daypart)
            # LLM 偶發誤寫「夜賽」——日馬一律校正
            title = title.replace("夜賽", "日賽").replace("夜馬", "日馬")
            subtitle = subtitle.replace("夜賽", "日賽").replace("夜馬", "日馬")
            if daypart == "聽日":
                title = title.replace("今日", "聽日")
                subtitle = subtitle.replace("今日", "聽日")
        if not title:
            meeting = (copy_data or {}).get("meeting") or {}
            course = meeting.get("course") or ""
            racing_date = str(meeting.get("racing_date") or "")[:10]
            title = f"{racing_date} {course} {daypart}邊場數據最值得一齊睇？".strip()

        footer = post_footer_text()
        result = {
            "title": title,
            "subtitle": subtitle,
            "featured": clean_rows[:3],
            "hashtags": _publish_hashtags_for_copy(copy_data, extra=clean_tags),
            "footer": footer,
            "footer_lines": list(POST_FOOTER_LINES),
            "post_text": "",
            "tone": tone_key,
            "tone_label": tone_label(tone_key),
            "custom_prompt": str(custom_prompt or "").strip(),
            "source": source,
            "featured_fused_top_n": featured_fused_top_n(),
            "gen_version": SOCIAL_COPY_GEN_VERSION,
            "raw": raw,
        }
        result["post_text"] = format_social_post_text(result, copy_data=copy_data)
        result["hashtags"] = _publish_hashtags_for_copy(
            copy_data, extra=list(result.get("hashtags") or [])
        )
        result["post_text"] = _correct_hashtags_in_text(
            str(result.get("post_text") or ""), copy_data
        )
        return result

    def _chat_json(self, messages: List[Dict[str, str]], *, temperature: float) -> Dict[str, Any]:
        headers = self._request_headers()
        base_payload: Dict[str, Any] = {
            "model": self.nlp.model,
            "messages": messages,
            "temperature": temperature,
        }

        last_error: Optional[Exception] = None
        # 先試 json_object；若模型／閘道不支援再退回普通輸出
        for use_json_format in (True, False):
            payload = dict(base_payload)
            if use_json_format:
                payload["response_format"] = {"type": "json_object"}
            try:
                with httpx.Client(timeout=120.0) as client:
                    resp = client.post(self.nlp.base_url, headers=headers, json=payload)
                    if resp.status_code >= 400:
                        detail = (resp.text or "")[:400]
                        raise httpx.HTTPStatusError(
                            f"HTTP {resp.status_code}: {detail}",
                            request=resp.request,
                            response=resp,
                        )
                    data = resp.json()
                    content = data["choices"][0]["message"]["content"]
                return parse_llm_json(content)
            except Exception as e:  # noqa: BLE001
                last_error = e
                continue
        raise ValueError(f"呼叫 LLM 失敗：{last_error}")

    def generate_social_copy(
        self,
        copy_data: Dict[str, Any],
        *,
        custom_prompt: str = "",
        tone: Optional[str] = None,
    ) -> Dict[str, Any]:
        if not self.is_ready():
            raise ValueError("尚未設定 OPENAI_API_KEY")

        n_cand = count_candidate_races(copy_data)
        if n_cand <= 0:
            raise ValueError(
                "copy.json 沒有可用推介場次。請先完成預測快照／重新生成廣告輸出，再試 AI 文案。"
            )

        tone_key = normalize_tone(tone)
        user_payload = self.build_llm_payload(
            copy_data, custom_prompt=custom_prompt, tone=tone_key
        )
        messages = [{"role": "system", "content": build_system_prompt(tone_key)}]
        if str(custom_prompt or "").strip():
            messages.append(
                {
                    "role": "system",
                    "content": (
                        "以下是使用者額外要求，需在不違反事實、不偏離香港文筆前提下盡量遵守：\n"
                        "注意：文末固定合規聲明由系統附加；請保持研究向用詞，禁止心水／貼士／投注誘導；唔好在 title／comment 重複寫免責全文。\n"
                        + custom_prompt.strip()
                    ),
                }
            )
        messages.append({"role": "user", "content": user_payload})

        temperature = {
            TONE_PROFESSIONAL: 0.4,
            TONE_PASSIONATE: 0.6,
            TONE_HIGH_INTERACTION: 0.78,
        }.get(tone_key, 0.55)

        source = "llm"
        try:
            parsed = self._chat_json(messages, temperature=temperature)
        except Exception as llm_err:
            # LLM 失敗時仍可用本地推介出稿，避免整頁失敗
            fb = self.build_fallback_featured(copy_data, limit=3)
            if len(fb) < min(3, n_cand):
                raise ValueError(f"生成失敗：{llm_err}") from llm_err
            parsed = {
                "title": "",
                "subtitle": "",  # 唔寫入對外文案；UI 用 source=fallback:* 顯示提示
                "featured": fb,
                "hashtags": _publish_hashtags_for_copy(copy_data),
            }
            source = f"fallback:{llm_err}"

        normalized = self._normalize_result(
            parsed,
            custom_prompt,
            tone=tone_key,
            copy_data=copy_data,
            source=source,
        )
        if not normalized["featured"]:
            raise ValueError("未能產生精選場次，請確認 copy.json 有模型／AI 推介後重試")
        return normalized
