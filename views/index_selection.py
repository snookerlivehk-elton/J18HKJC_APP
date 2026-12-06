"""功能选单最后一项：指数评选。"""
from __future__ import annotations

import streamlit as st

from auth_utils import is_admin
from index_selection import STRATEGY_SPECS, hit_rate
from index_selection_feed import load_board, refresh_live
from ui_theme import inject_admin_css, inject_user_css, page_header

if is_admin():
    inject_admin_css()
else:
    inject_user_css()

page_header("指数评选", "每场 6 个号码，开跑前随赔率跳动；派彩后标冠亚季")
st.caption(
    "本赛日入围率只算眼前这一天已派彩的场次。"
    "累积入围率把以往每个赛日的已派彩场次加在一起。"
    "两者都是这 6 个号码跑进名次 1、2、3 的比例。内容只供资料对照，不构成投注建议。"
)

SELL_LABEL = {
    "START_SELL": "受注中",
    "STOP_SELL": "已截止",
    "PAYOUT": "已派彩",
    "REFUND": "退款",
}
VENUE_LABEL = {"ST": "沙田", "HV": "跑马地"}


def _meeting_label(meeting_date, venue) -> str:
    text = str(meeting_date or "")
    if len(text) == 8 and text.isdigit():
        text = f"{text[:4]}-{text[4:6]}-{text[6:8]}"
    place = VENUE_LABEL.get(str(venue or ""), str(venue or ""))
    return f"{text} {place}".strip()


def _pct(rate) -> str:
    if rate is None:
        return "—"
    return f"{rate * 100:.1f}%"


def _numbers(picks, marks) -> str:
    bits = []
    for no, mark in zip(picks, marks):
        if mark in (1, 2, 3):
            bits.append(
                f'<span class="idx-chip is-{mark}">{no}<sup>{mark}</sup></span>'
            )
        else:
            bits.append(f'<span class="idx-chip">{no}</span>')
    return " ".join(bits) if bits else '<span class="idx-empty">暂无</span>'


st.markdown(
    """
<style>
.idx-chip { display:inline-block; min-width:1.8rem; margin:0.15rem 0.2rem;
  padding:0.15rem 0.4rem; border-radius:999px; background:#1f2937; color:#f8fafc;
  font-weight:700; text-align:center; }
.idx-chip sup { margin-left:0.1rem; font-size:0.7em; }
.idx-chip.is-1 { background:#b45309; }
.idx-chip.is-2 { background:#475569; }
.idx-chip.is-3 { background:#9a3412; }
.idx-empty { color:#94a3b8; }
.idx-rate { font-variant-numeric: tabular-nums; font-weight:700; white-space:nowrap; }
.idx-sum { display:flex; align-items:center; gap:0.75rem; padding:0.1rem 0;
  border-bottom:1px solid rgba(148,163,184,0.25); }
.idx-sum-note { color:#64748b; font-weight:500; }
.idx-sum-meta { color:#64748b; font-size:0.8rem; font-weight:500; margin-left:0.45rem; }
div[class*="st-key-idxsum_"] button {
  background: transparent !important;
  border: 1px solid transparent !important;
  color: inherit !important;
  display: flex !important;
  align-items: center !important;
  justify-content: flex-start !important;
  text-align: left !important;
  font-weight: 650 !important;
  padding: 0.28rem 0.5rem !important;
  box-shadow: none !important;
  white-space: normal !important;
  line-height: 1.35 !important;
  border-radius: 8px !important;
}
div[class*="st-key-idxsum_"] button > div,
div[class*="st-key-idxsum_"] button span,
div[class*="st-key-idxsum_"] .stMarkdownEllipsis,
div[class*="st-key-idxsum_"] button p {
  width: 100% !important;
  max-width: 100% !important;
  display: flex !important;
  justify-content: flex-start !important;
  text-align: left !important;
  margin: 0 !important;
}
div[class*="st-key-idxsum_"] button[data-testid="stBaseButton-primary"] {
  background: rgba(217, 119, 6, 0.22) !important;
  border-color: #d97706 !important;
  box-shadow: inset 3px 0 0 #d97706 !important;
}
.idx-race { margin: 0.28rem 0; padding: 0.35rem 0.55rem; border-radius: 8px;
  border: 1px solid transparent; }
.idx-race.is-on { background: rgba(217, 119, 6, 0.18);
  border-color: #d97706; box-shadow: inset 3px 0 0 #d97706; }
.idx-race-head { margin-bottom: 0.2rem; }
</style>
""",
    unsafe_allow_html=True,
)


@st.fragment(run_every=30)
def _board() -> None:
    admin = is_admin()
    col1, col2 = st.columns([1, 3])
    summary = st.session_state.get("index_sel_summary") or {}
    with col1:
        if admin:
            if st.button("立即刷新", type="primary"):
                with st.spinner("正在向马会对齐各池…"):
                    summary = refresh_live(force=True)
                st.session_state["index_sel_summary"] = summary
        else:
            st.caption("浏览模式（只读）")
    # 只有管理员会触发外拉赔率／写库；普通用户只读已有快照
    if admin and not st.session_state.get("index_sel_summary"):
        with st.spinner("正在向马会对齐各池…"):
            summary = refresh_live()
        st.session_state["index_sel_summary"] = summary
    summary = st.session_state.get("index_sel_summary") or {}
    board = load_board()
    day_rates = board.get("day_rates") or {}
    cumulative_rates = board.get("cumulative_rates") or {}
    meeting = _meeting_label(board.get("meeting_date"), board.get("venue"))
    with col2:
        if admin:
            if meeting:
                fresh = int(summary.get("fetched") or 0)
                st.caption(
                    f"本轮新写入 {fresh} 场"
                    if summary.get("meeting_date")
                    else "马会这刻没有返回受注会议，下面是最近一个赛日。"
                )
            elif summary.get("meeting_date"):
                st.caption(f"本轮新写入 {summary.get('fetched') or 0} 场")
            else:
                st.caption("马会这刻没有返回受注会议。")
        elif meeting:
            st.caption("数据由管理员刷新；本页只读展示。")

    if not board.get("races"):
        if admin:
            st.info("还没有快照。受注开始后，这一页会每 30 秒重排号码。")
        else:
            st.info("还没有快照。请管理员刷新后查看。")
        return

    st.subheader(meeting or "赛日未知")
    st.caption("入围写成「本赛日（累积）」。括号里是以往赛日加在一起的入围率。点一行，下面各场同一策略会亮出来，再点一次取消。")
    focus = str(st.session_state.get("idx_focus") or "")
    for strategy_id, label, note in STRATEGY_SPECS:
        day = day_rates.get(strategy_id) or {}
        total = cumulative_rates.get(strategy_id) or {}
        day_races = int(day.get("races") or 0)
        total_races = int(total.get("races") or 0)
        name_col, rate_col = st.columns([5, 2], vertical_alignment="center")
        with name_col:
            picked = st.button(
                f"{label}　{note}",
                key=f"idxsum_{strategy_id}",
                use_container_width=True,
                type="primary" if focus == strategy_id else "secondary",
            )
        with rate_col:
            st.markdown(
                "<div class='idx-sum'>"
                f"<div class='idx-rate'>{_pct(day.get('rate'))}"
                f"（{_pct(total.get('rate'))}）"
                f"<span class='idx-sum-meta'>本日 {day_races} 场 · 累计 {total_races} 场</span></div>"
                "</div>",
                unsafe_allow_html=True,
            )
        if picked:
            st.session_state["idx_focus"] = "" if focus == strategy_id else strategy_id
            st.rerun()
    focus = str(st.session_state.get("idx_focus") or "")

    st.divider()
    for race in board["races"]:
        status = SELL_LABEL.get(str(race.get("sell_status") or ""), str(race.get("sell_status") or "—"))
        title = f"{meeting} · 第 {race.get('race_no') or '?'} 场 · {status}"
        with st.expander(title, expanded=True):
            for item in race["strategies"]:
                day = day_rates.get(item["id"]) or {}
                total = cumulative_rates.get(item["id"]) or {}
                placed = item.get("placed")
                tail = f"本场 {placed}/{len(item['picks'])}" if placed is not None else "本场未派彩"
                on = " is-on" if focus and item["id"] == focus else ""
                st.markdown(
                    f"<div class='idx-race{on}'>"
                    f"<div class='idx-race-head'><b>{item['label']}</b> · {_pct(day.get('rate'))}"
                    f"（{_pct(total.get('rate'))}） · {tail}</div>"
                    f"{_numbers(item['picks'], item['marks'])}"
                    "</div>",
                    unsafe_allow_html=True,
                )


_board()
