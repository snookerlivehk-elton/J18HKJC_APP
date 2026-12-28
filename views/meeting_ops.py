"""
賽日作戰室：單日深挖＋人工介入。

定位（全自動為主）：
  - tick 是主管道；本頁＝查看進度＋需要時一鍵介入
  - 同屏：整備度、一鍵完成階段、遺留鏈（評述→NLP→因子）、爬取資料 drill-down
  - 每次人工放行／略過／一鍵動作 → OpsIncidentService 落報告
"""
from __future__ import annotations

import os

import pandas as pd
import streamlit as st

from meeting_pipeline import (
    STAGE_HELP,
    STAGE_PRIMARY_ACTION,
    STAGES,
    STATUS_OK,
    STATUS_SKIPPED,
    MeetingPipeline,
)
from ops_incidents import OpsIncidentService
from ui_theme import inject_admin_css, page_header

inject_admin_css()
page_header(
    "賽日作戰室",
    "單日深挖 · 一鍵完成階段／遺留鏈 · 爬取資料 drill-down（主管道仍是 tick）",
)

pipe = MeetingPipeline()
incidents = OpsIncidentService(engine=pipe.engine)


def _record(
    action: str,
    stage: str,
    detail: str = "",
    *,
    racing_date: str = "",
    course: str = "",
    notify: bool = False,
):
    try:
        incidents.record_manual_action(
            racing_date=racing_date or "",
            course=course or "",
            stage=stage,
            action=action,
            detail=detail,
            notify=notify,
        )
    except Exception:
        pass


# —— 賽期表 ——
st.subheader("① 賽期表 fixtures")
c_fx1, c_fx2 = st.columns([1, 3])
with c_fx1:
    if st.button(
        "抓取本季賽期表",
        type="primary",
        use_container_width=True,
        help=STAGE_HELP.get("FIXTURE", ""),
    ):
        with st.spinner("解析 HKJC Fixture.aspx …"):
            out = pipe.run_action("", "", "crawl_fixtures")
        _record(
            "crawl_fixtures",
            "FIXTURE",
            str(out.get("saved") or out.get("error") or ""),
        )
        if out.get("ok"):
            st.success(f"寫入／更新 {out.get('saved')} 筆（解析 {out.get('parsed')}）")
        else:
            st.error(out.get("error") or out)
with c_fx2:
    show_all = st.checkbox("顯示整季（含已過賽日）", value=False)

try:
    fx = pipe.list_fixtures(upcoming_only=not show_all)
except Exception as e:
    st.error(f"賽期表讀取失敗：{e}")
    st.stop()
if fx.empty:
    if not show_all:
        try:
            fx_all = pipe.list_fixtures(upcoming_only=False)
        except Exception as e:
            st.error(f"賽期表讀取失敗：{e}")
            st.stop()
        if fx_all is not None and not fx_all.empty:
            last = fx_all.iloc[-1]
            st.warning(
                f"賽期表停在 {str(last['racing_date'])[:10]} {last['course']}，"
                "後面沒有賽日。請抓取本季賽期表。"
            )
            st.stop()
    st.warning("尚無 fixtures。請先抓取賽期表。")
    st.stop()

fx = fx.copy()
dow = fx["day_of_week"].astype(str) if "day_of_week" in fx.columns else ""
sess = fx["session"].astype(str) if "session" in fx.columns else ""
fx["_label"] = (
    fx["racing_date"].astype(str).str[:10]
    + " "
    + fx["course"].astype(str)
    + "（"
    + dow
    + " "
    + sess
    + "）"
)
labels = fx["_label"].tolist()
pick = st.selectbox("選擇賽日", labels, index=0)
row = fx[fx["_label"] == pick].iloc[0]
racing_date = str(row["racing_date"])[:10]
course = str(row["course"])

def _rec(action: str, stage: str, detail: str = "", *, notify: bool = False):
    _record(
        action,
        stage,
        detail,
        racing_date=racing_date,
        course=course,
        notify=notify,
    )

st.divider()
st.subheader(f"② 整備度 — {racing_date} {course}")
st.caption(
    "主管道是 `meeting_tick` Cron。此處只在 needs_human／失敗時介入："
    "「一鍵完成」跑該階段主路徑；「人工放行／略過」會寫入營運報告。"
)

b1, b2, b3 = st.columns(3)
with b1:
    do_refresh = st.button("重新檢查 readiness", use_container_width=True)
with b2:
    if st.button(
        "一鍵遺留鏈（評述→NLP→因子）",
        use_container_width=True,
        type="primary",
        help="同步 jjjc text-reports → NLP 解析 → 重算因子（含干擾）。評述遲到補齊用。",
    ):
        with st.spinner("遺留鏈執行中…"):
            chain = pipe.run_backlog_chain(racing_date, course)
        _rec(
            "run_backlog_chain",
            "NLP",
            detail=str(chain.get("error") or chain.get("sync") or "")[:500],
            notify=not bool(chain.get("ok")),
        )
        st.session_state.pop("ops_ready", None)
        if chain.get("ok"):
            st.success("遺留鏈完成")
            st.json(
                {
                    k: chain.get(k)
                    for k in ("sync", "nlp", "factors", "enroll", "nlp_note")
                    if chain.get(k) is not None
                }
            )
        else:
            st.error(chain.get("error") or chain)
        st.rerun()
with b3:
    if st.button("掃描／建立介入報告", use_container_width=True):
        ready_now = pipe.refresh_readiness(racing_date, course)
        created = incidents.evaluate_meeting_needs_human(
            racing_date, course, ready_now, notify=True
        )
        st.session_state["ops_ready"] = ready_now
        n_new = sum(1 for x in created if x.get("created"))
        st.info(f"報告動作 {len(created)}（新建 {n_new}）")

if do_refresh or "ops_ready" not in st.session_state:
    with st.spinner("檢查各階段…"):
        st.session_state["ops_ready"] = pipe.refresh_readiness(racing_date, course)
        st.session_state["ops_key"] = f"{racing_date}_{course}"

if st.session_state.get("ops_key") != f"{racing_date}_{course}":
    with st.spinner("檢查各階段…"):
        st.session_state["ops_ready"] = pipe.refresh_readiness(racing_date, course)
        st.session_state["ops_key"] = f"{racing_date}_{course}"

ready = st.session_state["ops_ready"]
status_icon = {
    "ok": "✅",
    "pending": "⏳",
    "waiting": "🕐",
    "failed": "❌",
    "skipped_manual": "⏭",
}

for stage, label in STAGES:
    info = ready.get(stage) or {"status": "pending", "detail": ""}
    st_status = info.get("status", "pending")
    detail = info.get("detail", "")
    icon = status_icon.get(st_status, "•")
    help_txt = STAGE_HELP.get(stage, "")
    primary = STAGE_PRIMARY_ACTION.get(stage)
    with st.expander(
        f"{icon} **{label}** (`{stage}`) — {st_status}",
        expanded=(st_status in ("failed", "pending", "waiting")),
    ):
        if help_txt:
            st.caption(help_txt)
        st.write(detail)
        a1, a2, a3, a4, a5 = st.columns(5)

        if primary and stage != "FIXTURE":
            if a1.button(
                "一鍵完成此階段",
                key=f"oneclick_{stage}",
                type="primary",
                help=f"主路徑：`{primary}`。{help_txt}",
            ):
                with st.spinner(f"{label}…"):
                    r = pipe.complete_stage(racing_date, course, stage)
                _rec(
                    f"complete_stage:{primary}",
                    stage,
                    detail=str(r.get("error") or r.get("msg") or r.get("message") or "")[:500],
                    notify=not bool(r.get("ok")),
                )
                # 保留結果，避免 st.rerun 後 error 閃一下就冇
                st.session_state[f"ops_stage_result_{stage}"] = r
                if stage == "RESULTS":
                    st.session_state["ops_results_result"] = r
                if stage == "SETTLED":
                    st.session_state["ops_settle_result"] = r
                st.session_state.pop("ops_ready", None)
                st.rerun()
            oneclick_last = st.session_state.get(f"ops_stage_result_{stage}")
            if oneclick_last and stage not in ("RESULTS", "SETTLED", "SNAPSHOT"):
                if oneclick_last.get("ok"):
                    st.success(
                        oneclick_last.get("msg")
                        or oneclick_last.get("message")
                        or "完成"
                    )
                    casc = oneclick_last.get("pre_race_cascade")
                    if casc and stage == "FORM_AI":
                        if casc.get("ok") or casc.get("skipped"):
                            st.info(
                                "已自動接快照／海報／AI 文案"
                                + (
                                    f"（batch `{casc.get('batch_id')}`）"
                                    if casc.get("batch_id")
                                    else ""
                                )
                            )
                        elif casc.get("waiting"):
                            st.warning(
                                f"廣告鏈等待中：{casc.get('reason') or casc.get('detail') or ''}"
                            )
                        else:
                            st.warning(
                                f"廣告鏈未完成：{casc.get('reason') or casc.get('error') or ''}"
                            )
                else:
                    st.error(oneclick_last.get("error") or oneclick_last)

        # 節點細部動作（保留備援）
        if stage == "RACECARD":
            if a2.button(
                "同步 jjjc 排位",
                key=f"act_rc_sync_{stage}",
                help="GET jjjc /api/export/racecard → upcoming_*",
            ):
                with st.spinner("jjjc racecard export → upcoming_*…"):
                    r = pipe.run_action(racing_date, course, "sync_jjjc_racecard")
                _rec("sync_jjjc_racecard", stage, str(r.get("error") or ""))
                st.session_state.pop("ops_ready", None)
                if r.get("ok"):
                    st.success(
                        f"寫入 {r.get('runner_upserted')} 匹／{r.get('race_count')} 場"
                    )
                else:
                    st.error(r.get("error") or r)
                st.rerun()
            if st.button(
                "備援：重抓 HKJC HTML 排位",
                key=f"act_rc_html_{stage}",
                help="僅在 jjjc 錯位／不可用時使用",
            ):
                with st.spinner("racecard HTML…"):
                    r = pipe.run_action(racing_date, course, "crawl_racecard")
                _rec("crawl_racecard", stage, str(r.get("error") or ""))
                st.session_state.pop("ops_ready", None)
                st.json(
                    {
                        k: r.get(k)
                        for k in ("ok", "error", "stdout", "stderr")
                        if k in r or r.get(k)
                    }
                )
                st.rerun()
        elif stage == "SPEEDGUIDE":
            if a2.button(
                "重抓 SG",
                key=f"act_sg_{stage}",
                help="JJJC 主路徑；空殼／waiting 會打 CMS 備援",
            ):
                with st.spinner("speedguide（JJJC→CMS）…"):
                    r = pipe.run_action(
                        racing_date,
                        course,
                        "crawl_speedguide",
                        force_fallback=True,
                    )
                _rec("crawl_speedguide", stage, str(r.get("error") or ""))
                st.session_state.pop("ops_ready", None)
                st.json(
                    {
                        k: r.get(k)
                        for k in ("ok", "error", "stdout", "stderr", "source", "jjjc")
                        if r.get(k) is not None
                    }
                )
                st.rerun()
        elif stage == "FORMGUIDE":
            if a2.button(
                "重抓 Form Guide",
                key=f"act_fg_{stage}",
                help="JJJC 主路徑；空殼／waiting 會打 CMS 備援",
            ):
                with st.spinner("formguide（JJJC→CMS）…"):
                    r = pipe.run_action(
                        racing_date,
                        course,
                        "crawl_formguide",
                        force_fallback=True,
                    )
                _rec("crawl_formguide", stage, str(r.get("error") or ""))
                st.session_state.pop("ops_ready", None)
                st.json(
                    {
                        k: r.get(k)
                        for k in ("ok", "error", "stdout", "stderr", "source", "jjjc")
                        if r.get(k) is not None
                    }
                )
                st.rerun()
        elif stage == "FACTORS":
            if a2.button(
                "重算因子",
                key=f"act_fac_{stage}",
                help="基礎因子；不含 NLP 干擾通道",
            ):
                with st.spinner("factor_scores…（較久）"):
                    r = pipe.run_action(racing_date, course, "run_factors")
                _rec("run_factors", stage, str(r.get("error") or r.get("msg") or ""))
                st.session_state.pop("ops_ready", None)
                if r.get("ok"):
                    st.success(r.get("msg"))
                else:
                    st.error(r.get("error"))
                st.rerun()
            if a3.button(
                "重算（含 NLP／干擾）",
                key=f"act_fac_nlp_{stage}",
                help="有評述解析後才有意義",
            ):
                with st.spinner("factor_scores + interference…"):
                    r = pipe.run_action(racing_date, course, "run_factors_with_nlp")
                _rec(
                    "run_factors_with_nlp",
                    stage,
                    str(r.get("error") or r.get("msg") or ""),
                )
                st.session_state.pop("ops_ready", None)
                if r.get("ok"):
                    st.success(r.get("msg"))
                else:
                    st.error(r.get("error"))
                st.rerun()
        elif stage == "NLP":
            st.caption("NLP 為可選；一鍵遺留鏈見上方按鈕，或本階段「一鍵完成」。")
        elif stage == "FORM_AI":
            st.caption(
                "上方 readiness＝`upcoming_form_ai` 結果；下方＝`background_jobs`。"
                "**日常唔使撳**：Meeting Tick（約每 30 分鐘）會自動只補缺跑 Form AI。"
                "呢度「後台啟動」只係緊急手動。"
                f"單次上限約 {os.getenv('FORM_AI_INLINE_MAX_HORSES', '200')} 匹／"
                f"{os.getenv('FORM_AI_INLINE_MAX_SEC', '3600')}s。"
                "卡住 running 唔升數 →「強制結束殭屍任務」。"
            )
            only_miss = st.checkbox(
                "只補尚未有結果的馬（取消＝整日重跑）",
                value=True,
                key=f"ai_only_miss_{stage}",
            )
            st.caption(
                "建議用「後台啟動」：關掉手機／換頁也不中斷。"
                "前台「跑 Form AI」仍可用，但必須保持本頁開啟。"
            )
            if a2.button(
                "後台啟動 Form AI",
                key=f"act_ai_bg_{stage}",
                help="入隊後由 Cron tick inline 執行（唔再 Web Popen）",
            ):
                r = pipe.run_action(
                    racing_date,
                    course,
                    "start_form_ai_background",
                    only_missing=only_miss,
                    enqueue_only=True,
                    run_inline=False,
                )
                _rec("start_form_ai_background", stage, str(r.get("job_id") or r.get("error") or ""))
                st.session_state["ops_form_ai_job"] = r.get("job_id")
                st.session_state.pop("ops_ready", None)
                if r.get("ok"):
                    st.success(r.get("message") or f"job `{r.get('job_id')}`")
                else:
                    st.error(r.get("error") or r)
                    if r.get("job_id"):
                        st.session_state["ops_form_ai_job"] = r.get("job_id")
                st.rerun()
            if a3.button("重新整理進度", key=f"act_ai_stat_{stage}"):
                st.session_state.pop("ops_ready", None)
                st.rerun()
            if a4.button(
                "前台跑（需開頁）",
                key=f"act_ai_fg_{stage}",
                help="必須留在本頁；手機斷線會中斷",
            ):
                prog = st.progress(0.0, text="準備中…")
                line = st.empty()
                detail_box = st.empty()
                st.warning("請留在本頁至完成；換頁／手機斷線會中斷。建議改用後台啟動。")

                def on_prog(info: dict):
                    ri = int(info.get("race_index") or 1)
                    rn = max(int(info.get("race_count") or 1), 1)
                    hd = int(info.get("horse_done") or 0)
                    ht = max(int(info.get("horse_total") or 0), 1)
                    overall = ((ri - 1) + (hd / ht)) / rn
                    rid = info.get("race_id") or ""
                    hno = info.get("horse_no")
                    res = info.get("result") or {}
                    prog.progress(
                        min(1.0, overall),
                        text=f"場次 {ri}/{rn} · 本場馬 {hd}/{ht}",
                    )
                    line.write(f"**{rid}**")
                    if hno is not None:
                        summary = (res.get("summary") or "")[:48]
                        score = res.get("ai_score")
                        score_s = (
                            f"{score:+.2f}" if isinstance(score, (int, float)) else "—"
                        )
                        detail_box.write(f"#{hno}　AI {score_s}　{summary}")

                r = pipe.run_action(
                    racing_date,
                    course,
                    "run_form_ai",
                    only_missing=only_miss,
                    progress_cb=on_prog,
                )
                _rec("run_form_ai", stage, str(r.get("error") or r.get("done") or ""))
                prog.progress(1.0, text="完成")
                st.session_state.pop("ops_ready", None)
                if r.get("ok"):
                    st.success(f"完成寫入 {r.get('done')} 匹（共 {r.get('n_races')} 場）")
                else:
                    st.error(r.get("error"))
                st.rerun()

            st_job = pipe.get_form_ai_job(
                racing_date,
                course,
                job_id=st.session_state.get("ops_form_ai_job"),
            )
            job = (st_job or {}).get("job")
            if job:
                js = str(job.get("status") or "")
                prog = job.get("progress_json") or {}
                if isinstance(prog, str):
                    try:
                        import json as _json

                        prog = _json.loads(prog)
                    except Exception:
                        prog = {}
                st.write(
                    f"**後台任務** `{job.get('job_id')}` — **{js}**  \n"
                    f"{job.get('detail') or ''}"
                )
                if isinstance(prog, dict) and prog:
                    ri = prog.get("race_index")
                    rn = prog.get("race_count")
                    if ri and rn:
                        st.progress(
                            min(1.0, float(ri) / float(rn)),
                            text=f"場次 {ri}/{rn} · {prog.get('race_id') or ''}",
                        )
                    st.caption(str(prog))
                if js in ("ok", "ok_with_errors"):
                    st.success("Form AI 後台已完成；可重新檢查 readiness 後繼續快照。")
                elif js == "failed":
                    st.error(
                        "後台失敗／已中斷："
                        f"{job.get('detail') or '請看 Railway log'}"
                        "。可再按「後台啟動 Form AI」。"
                    )
                elif js == "running":
                    phase = ""
                    if isinstance(prog, dict):
                        phase = str(prog.get("phase") or "")
                    if phase in ("spawned", "dead", "booting"):
                        st.warning(
                            "狀態仍顯示 running，但可能尚未真正開始呼叫模型"
                            f"（phase=`{phase}`）。請再按「重新整理進度」；"
                            "若仍卡住，按下方「強制結束殭屍任務」後再後台啟動。"
                        )
                        if st.button(
                            "強制結束殭屍任務",
                            key=f"act_ai_force_fail_{stage}",
                            type="primary",
                        ):
                            fr = pipe.run_action(
                                racing_date,
                                course,
                                "force_fail_form_ai_job",
                                job_id=job.get("job_id"),
                            )
                            _rec(
                                "force_fail_form_ai_job",
                                stage,
                                str(fr.get("job_id") or fr.get("error") or ""),
                            )
                            st.session_state.pop("ops_ready", None)
                            if fr.get("ok"):
                                st.success(fr.get("message") or "已解除")
                            else:
                                st.error(fr.get("error") or fr)
                            st.rerun()
                    else:
                        st.info("進行中——可關閉本頁，稍後回來按「重新整理進度」。")
        elif stage == "SNAPSHOT":
            if a2.button("建立快照", key=f"act_snap_{stage}", help=help_txt):
                with st.spinner("snapshot…"):
                    r = pipe.run_action(racing_date, course, "snapshot")
                _rec("snapshot", stage, str(r.get("batch_id") or r.get("error") or ""))
                st.session_state.pop("ops_ready", None)
                st.session_state["ops_snapshot_result"] = r
                st.rerun()
            if a3.button(
                "修訂快照 revision",
                key=f"act_rev_{stage}",
                help="資料到位後追加 revision，不覆寫已結算",
            ):
                with st.spinner("revise snapshot…"):
                    r = pipe.run_action(racing_date, course, "revise_snapshot")
                _rec(
                    "revise_snapshot",
                    stage,
                    str(r.get("batch_id") or r.get("error") or ""),
                )
                st.session_state.pop("ops_ready", None)
                st.session_state["ops_snapshot_result"] = r
                st.rerun()
            last_snap = st.session_state.get("ops_snapshot_result")
            if last_snap:
                if last_snap.get("ok"):
                    msg = last_snap.get("batch_id", last_snap)
                    if last_snap.get("provisional"):
                        st.warning(
                            f"provisional 快照 `{msg}`（{', '.join(last_snap.get('provisional_reasons') or [])}）"
                        )
                    elif last_snap.get("revision_of"):
                        st.success(
                            f"revision `{msg}` ← `{last_snap.get('revision_of')}`"
                        )
                    else:
                        st.success(f"快照 `{msg}`")
                    ad = last_snap.get("ad_output") or {}
                    if ad.get("ok") or ad.get("races_written"):
                        st.info(
                            f"廣告輸出：全賽日 {ad.get('races_written', ad.get('n_races', 0))} 場 → "
                            f"2 張海報 · 模型 {int(ad.get('model_bytes') or 0) // 1024}KB / "
                            f"AI {int(ad.get('ai_bytes') or 0) // 1024}KB · "
                            f"`{ad.get('output_dir', '')}`（營運 → 廣告輸出）"
                        )
                    elif ad.get("error"):
                        st.caption(f"廣告輸出略過／失敗：{ad.get('error')}")
                    casc = last_snap.get("pre_race_cascade") or {}
                    if casc:
                        if casc.get("ok") or casc.get("skipped"):
                            social = casc.get("social_copy") or {}
                            st.success(
                                "已自動接廣告鏈："
                                f"batch `{casc.get('batch_id') or last_snap.get('batch_id') or '—'}` · "
                                f"social={'ok' if social.get('ok') or social.get('skipped') else '—'}"
                            )
                        else:
                            st.warning(
                                f"廣告鏈未完成：{casc.get('reason') or casc.get('error') or casc}"
                            )
                else:
                    st.error(last_snap.get("error"))
        elif stage == "RESULTS":
            if a2.button(
                "同步 jjjc 賽果",
                key=f"act_res_{stage}",
                help="只同步名次／派彩／走位（較快；無名次時先撳呢個）。快照各場齊名次後會自動結算",
            ):
                with st.spinner("jjjc results export → runners…"):
                    # 無名次優先：唔喺同一請求內拉 R2，避免超時連名次都未寫
                    r = pipe.run_action(
                        racing_date, course, "sync_jjjc_results", skip_sectionals=True
                    )
                _rec(
                    "sync_jjjc_results",
                    stage,
                    str(r.get("error") or r.get("detail") or ""),
                )
                st.session_state["ops_results_result"] = r
                try:
                    from data_audit import meeting_inventory as _inv

                    st.session_state["ops_sectionals_inv"] = _inv(
                        pipe.engine, racing_date, course
                    )
                    st.session_state["ops_sectionals_inv_key"] = (
                        f"{racing_date}_{course}"
                    )
                except Exception:
                    pass
                st.session_state.pop("ops_ready", None)
                st.rerun()
            if a2.button(
                "重跑賽果＋回填分段",
                key=f"act_res_sec_{stage}",
                help="先寫名次，再拉 R2 分段／raw 回填（較慢；若超時請改撳「同步 jjjc 賽果」）",
            ):
                with st.spinner("resync results + sectionals…"):
                    r = pipe.run_action(racing_date, course, "resync_results_sectionals")
                _rec("resync_results_sectionals", stage, str(r.get("ok")))
                st.session_state["ops_results_result"] = r.get("sync") or r
                st.session_state["ops_results_resync_meta"] = {
                    k: r.get(k)
                    for k in (
                        "ok",
                        "finish_ok",
                        "diagnose",
                        "inventory",
                        "sectionals_export",
                    )
                    if k in r
                }
                inv = r.get("inventory")
                if inv is None:
                    try:
                        from data_audit import meeting_inventory as _inv

                        inv = _inv(pipe.engine, racing_date, course)
                    except Exception:
                        inv = None
                if inv is not None:
                    st.session_state["ops_sectionals_inv"] = inv
                    st.session_state["ops_sectionals_inv_key"] = (
                        f"{racing_date}_{course}"
                    )
                st.session_state.pop("ops_ready", None)
                st.rerun()
            if a2.button(
                "只回填本賽日分段",
                key=f"act_bf_sec_{stage}",
                help="唔打 API；從 runners.raw_json 寫 runner_sections",
            ):
                with st.spinner("backfill sectionals…"):
                    r = pipe.run_action(racing_date, course, "backfill_sectionals")
                _rec("backfill_sectionals", stage, str(r.get("section_rows_upserted")))
                st.session_state["ops_sectionals_inv"] = r.get("inventory")
                st.session_state["ops_sectionals_inv_key"] = f"{racing_date}_{course}"
                st.session_state.pop("ops_ready", None)
                st.success(
                    f"回填馬 {r.get('runners_written')}／段列 {r.get('section_rows_upserted')}"
                )
            if a2.button(
                "同步 R2 分段（jjjc）",
                key=f"act_sec_{stage}",
                help="GET /api/export/sectionals → runner_sections（上游 jjjc.sectionals.v1）",
            ):
                with st.spinner("jjjc sectionals…"):
                    r = pipe.run_action(racing_date, course, "sync_jjjc_sectionals")
                _rec("sync_jjjc_sectionals", stage, str(r.get("detail") or r.get("ok")))
                st.session_state["ops_sectionals_sync"] = r
                # R2 後必須清覆蓋摘要快取，否則 ③b 仍顯示舊「無名次」
                st.session_state.pop("ops_sectionals_inv", None)
                st.session_state.pop("ops_sectionals_inv_key", None)
                st.session_state.pop("ops_ready", None)
                try:
                    from data_audit import meeting_inventory as _inv

                    st.session_state["ops_sectionals_inv"] = _inv(
                        pipe.engine, racing_date, course
                    )
                    st.session_state["ops_sectionals_inv_key"] = (
                        f"{racing_date}_{course}"
                    )
                except Exception:
                    pass
                if r.get("waiting"):
                    st.info(r.get("detail") or "分段尚未 obtained（suspicious／empty／unpublished）")
                elif r.get("ok"):
                    st.success(
                        f"分段列 {r.get('runner_sections_upserted')}／"
                        f"賽事分段 {r.get('race_sectionals_upserted')}"
                    )
                else:
                    st.error(r.get("error") or r)
                st.rerun()
            if a2.button(
                "修復中文名（馬／騎／練）",
                key=f"act_zh_{stage}",
                help="先拉排位別名，再全庫把 runners 英文名改返中文；之後請重算因子",
            ):
                with st.spinner("remediate ZH names（全庫）…"):
                    # 先補本賽日排位（收 EN/CH 別名），再全庫修復
                    try:
                        pipe.run_action(racing_date, course, "sync_jjjc_racecard")
                    except Exception:
                        pass
                    r = pipe.run_action(
                        racing_date,
                        course,
                        "remediate_zh_names",
                        all_meetings=True,
                        also_factors=True,
                    )
                _rec("remediate_zh_names", stage, str(r.get("ok")))
                st.session_state["ops_zh_remediate"] = r
                st.session_state.pop("ops_ready", None)
                if r.get("ok"):
                    ru = (r.get("runners") or {}).get("runners_updated", 0)
                    st.success(
                        f"已修復 {ru} 匹 runners 顯示名；"
                        f"別名 horse={r.get('alias_counts', {}).get('horse', 0)}／"
                        f"jockey={r.get('alias_counts', {}).get('jockey', 0)}／"
                        f"trainer={r.get('alias_counts', {}).get('trainer', 0)}。"
                        "請再撳「重算因子」合併統計。"
                    )
                    samples = (r.get("runners") or {}).get("samples") or []
                    if samples:
                        st.caption(
                            "樣本："
                            + "； ".join(f"{s.get('horse', '')}" for s in samples[:5])
                        )
                else:
                    st.error(r.get("error") or r)
            last_sec = st.session_state.get("ops_sectionals_sync")
            if last_sec and last_sec.get("ok") and not last_sec.get("waiting"):
                st.caption(
                    f"上次 R2：馬 {last_sec.get('runners_with_sections')}／"
                    f"段列 {last_sec.get('runner_sections_upserted')}"
                )
            last_res = st.session_state.get("ops_results_result")
            if last_res:
                if last_res.get("waiting"):
                    st.warning(
                        last_res.get("detail")
                        or "賽果尚未就緒（已自動嘗試上游 results fetch）"
                    )
                    uf = last_res.get("upstream_fetch") or {}
                    if uf:
                        st.caption(
                            f"upstream fetch：ok={uf.get('ok')} "
                            f"race_count={uf.get('race_count')} "
                            f"err={uf.get('error') or '—'}"
                        )
                    st.caption(
                        f"請確認賽日場地係官方賽日（例 2026-09-06 只有 ST，唔係 HV）；"
                        f"並檢查主機可達 JJJC_API_BASE。"
                    )
                elif last_res.get("ok"):
                    st.success(
                        f"寫入 {last_res.get('runner_upserted')} 匹／"
                        f"{last_res.get('race_count')} 場"
                        + (
                            f"；分段列 {last_res.get('runner_sections_upserted')}"
                            if last_res.get("runner_sections_upserted") is not None
                            else ""
                        )
                        + ("（含自動 fetch）" if last_res.get("auto_fetched") else "")
                    )
                    auto = last_res.get("auto_settle") or {}
                    if auto.get("settled_batches"):
                        st.success(
                            f"已自動結算：{', '.join(auto.get('settled_batches') or [])}"
                        )
                    elif auto.get("message"):
                        st.info(f"自動結算：{auto.get('message')}")
                else:
                    st.error(last_res.get("error") or last_res.get("detail") or last_res)
            meta = st.session_state.get("ops_results_resync_meta") or {}
            diag = meta.get("diagnose") or {}
            if diag:
                st.caption(
                    "診斷："
                    f"庫內 race_n={diag.get('race_n')} finish_n={diag.get('finish_n')}；"
                    f"sync race_count={diag.get('sync_race_count')} "
                    f"upserted={diag.get('sync_runner_upserted')} "
                    f"waiting={diag.get('sync_waiting')}；"
                    f"detail={diag.get('sync_detail') or '—'}"
                )
                if meta.get("finish_ok") is False:
                    st.error(
                        "同步後庫內仍無名次。常見原因："
                        "①選錯場地（09-06 只有 ST）；"
                        "②主機連唔到 apicc；"
                        "③請求超時——請再撳「同步 jjjc 賽果」。"
                    )
        elif stage == "SETTLED":
            if a2.button("結算快照", key=f"act_set_{stage}", help=help_txt):
                with st.spinner("settle…"):
                    r = pipe.run_action(racing_date, course, "settle")
                _rec("settle", stage, str(r.get("message") or r.get("error") or ""))
                st.session_state["ops_settle_result"] = r
                st.session_state.pop("ops_ready", None)
                st.rerun()
            last = st.session_state.get("ops_settle_result")
            if last:
                msg = last.get("message") or last
                if last.get("settled_batches"):
                    st.success(msg)
                elif last.get("updated_rows"):
                    st.warning(msg)
                else:
                    st.info(msg)
                if last.get("match_stats"):
                    st.caption(f"配對細節：{last.get('match_stats')}")
                ads = last.get("auto_post_race_ads") or {}
                if ads:
                    if ads.get("ok"):
                        st.success(
                            "已觸發賽後命中／文案："
                            + str(
                                [
                                    a.get("action")
                                    for a in (ads.get("actions") or [])
                                ]
                            )
                        )
                    elif ads.get("skipped"):
                        st.info(f"賽後文案略過：{ads.get('reason') or ads}")
                    else:
                        st.warning(ads.get("error") or ads)

        if a5.button(
            "人工放行 OK",
            key=f"ok_{stage}",
            help="標記本階段已人工確認；tick 不會覆蓋 manual_override",
        ):
            pipe.set_stage(
                racing_date, course, stage, STATUS_OK, "人工放行", manual=True
            )
            _rec("manual_ok", stage, "人工放行")
            st.session_state.pop("ops_ready", None)
            st.rerun()
        if st.button(
            "標記略過",
            key=f"skip_{stage}",
            help="略過本階段；寫入營運報告",
        ):
            pipe.set_stage(
                racing_date, course, stage, STATUS_SKIPPED, "人工略過", manual=True
            )
            _rec("manual_skip", stage, "人工略過", notify=True)
            st.session_state.pop("ops_ready", None)
            st.rerun()
        if st.button(
            "清除覆寫",
            key=f"clr_{stage}",
            help="清除人工放行／略過，恢復自動判定",
        ):
            pipe.set_stage(racing_date, course, stage, "pending", "", manual=False)
            _rec("clear_override", stage, "清除覆寫")
            st.session_state.pop("ops_ready", None)
            st.rerun()

st.divider()
st.subheader(f"③ 分段時間／走位 — {racing_date} {course}")
st.caption("選場次 → 直接睇各匹馬名次、走位、各段時間（`runner_sections`）。")
try:
    from data_audit import list_historical_races, race_field_size_warning, race_sectionals_grid

    hist_races = list_historical_races(pipe.engine, racing_date, course)
    # 後備：排位場次（賽前可能仲未有歷史名次）
    up_races = pipe.list_meeting_races(racing_date, course)
    if hist_races is not None and not hist_races.empty:
        race_src = hist_races
        src_label = "歷史賽果"
    elif up_races is not None and not up_races.empty:
        race_src = up_races
        src_label = "排位表（尚未有歷史分段時可先揀場）"
    else:
        race_src = pd.DataFrame()
        src_label = ""

    if race_src.empty:
        st.info("尚無場次。請先同步 RACECARD 或 RESULTS。")
    else:
        st.caption(f"場次來源：{src_label}")
        race_labels = []
        for r in race_src.itertuples():
            rn = int(getattr(r, "race_num", 0) or 0)
            rid = str(getattr(r, "race_id", ""))
            sec_n = getattr(r, "section_runner_n", None)
            fin_n = getattr(r, "finish_n", None)
            runner_n = int(getattr(r, "runner_n", 0) or 0)
            extra = f"{runner_n} 匹"
            if fin_n is not None:
                extra += f" · 名次 {int(fin_n or 0)}"
            if sec_n is not None:
                extra += f" · 分段 {int(sec_n or 0)}"
            race_labels.append(f"R{rn:02d} · {rid}（{extra}）")
        race_pick = st.selectbox("選擇場次", race_labels, key="ops_race_pick")
        race_row = race_src.iloc[race_labels.index(race_pick)]
        race_id = str(race_row["race_id"])

        field_warn = race_field_size_warning(pipe.engine, race_id)
        if field_warn:
            st.error(
                f"⚠️ 場額異常：{field_warn}。"
                "常見原因：沙田（ST）賽果被寫進跑馬地（HV）race_id（例 GOOD FORTUNE #13）。"
                "處理：RESULTS 用正確上游重同步該日 HV（會拒寫 #13+#14 並清幽靈馬）。"
            )

        grid = race_sectionals_grid(pipe.engine, race_id)
        if grid.empty:
            st.warning(
                "此場尚無 runners／分段列。請 RESULTS「重跑賽果＋回填分段」或營運中心批次回填。"
            )
        else:
            has_pos = (
                "走位" in grid.columns
                and grid["走位"].fillna("").astype(str).str.len().gt(0).any()
            )
            has_time = (
                "分段時間串" in grid.columns
                and grid["分段時間串"].fillna("").astype(str).str.len().gt(0).any()
            )
            m1, m2, m3 = st.columns(3)
            m1.metric("馬匹", len(grid))
            m2.metric(
                "有走位",
                int(grid["走位"].fillna("").astype(str).str.len().gt(0).sum())
                if "走位" in grid.columns
                else 0,
            )
            m3.metric(
                "有分段時間",
                int(grid["分段時間串"].fillna("").astype(str).str.len().gt(0).sum())
                if "分段時間串" in grid.columns
                else 0,
            )
            if not has_pos:
                st.warning("未有走位資料 — 請重同步／回填分段。")
            elif not has_time:
                st.warning(
                    "只有走位（多數來自賽果 `running_position`），**未有各段秒數**。"
                    "請 RESULTS「同步 R2 分段（jjjc）」或「重跑賽果＋回填分段」——"
                    "會自動觸發上游 `phases/post/run` 補采後再入庫；唔好以為空時間係正常。"
                )
            st.dataframe(grid, use_container_width=True, hide_index=True)
            race_secs = grid.attrs.get("race_sectionals") or []
            if race_secs:
                st.caption("賽事層分段時間（race_sectionals）")
                st.dataframe(pd.DataFrame(race_secs), use_container_width=True, hide_index=True)

        # 同場排位／SG 仍可展開睇
        with st.expander("排位／SG 馬匹列（非分段）", expanded=False):
            runners = pipe.list_race_runners(race_id)
            if runners is None or runners.empty:
                st.caption("無排位列。")
            else:
                show_cols = [
                    c
                    for c in (
                        "horse_no",
                        "horse_name",
                        "draw",
                        "jockey_name",
                        "trainer_name",
                        "handicap_weight",
                        "rating",
                        "speed_energy",
                        "speed_energy_delta",
                        "form_rating",
                    )
                    if c in runners.columns
                ]
                st.dataframe(runners[show_cols], use_container_width=True, hide_index=True)
except Exception as e:
    st.warning(f"分段查閱暫不可用：{e}")

st.divider()
st.subheader(f"③b 本賽日覆蓋摘要 — {racing_date} {course}")
st.caption(
    "邊樣齊／唔齊（名次、分段、評述）。重跑：RESULTS「重跑賽果＋回填分段」；"
    "評述缺口會自動 POST /api/text-reports/fetch 再拉 export。"
)
try:
    from data_audit import meeting_inventory

    inv_key = f"{racing_date}_{course}"
    c_ref1, c_ref2 = st.columns([1, 3])
    with c_ref1:
        force_refresh = st.button("刷新覆蓋摘要", key="ops_day_inv_btn")
    with c_ref2:
        st.caption("每次進入本區會即時讀庫；若仍見舊缺口，撳左鍵強制重算。")

    # 同步成功後若仍用舊 session 快取，會假報「無名次」——預設即時讀庫
    last_res = st.session_state.get("ops_results_result") or {}
    sync_wrote = int(last_res.get("runner_upserted") or 0) > 0 or int(
        last_res.get("race_count") or 0
    ) > 0
    if force_refresh or st.session_state.get("ops_sectionals_inv_key") != inv_key:
        st.session_state.pop("ops_sectionals_inv", None)

    # 有成功寫入紀錄時一律重算，唔用舊 gaps
    if sync_wrote or force_refresh or st.session_state.get("ops_sectionals_inv") is None:
        inv = meeting_inventory(pipe.engine, racing_date, course)
        st.session_state["ops_sectionals_inv"] = inv
        st.session_state["ops_sectionals_inv_key"] = inv_key
    else:
        inv = st.session_state.get("ops_sectionals_inv") or meeting_inventory(
            pipe.engine, racing_date, course
        )

    i1, i2, i3, i4 = st.columns(4)
    i1.metric("有名次", inv.get("finish_n", 0), f"{inv.get('race_n', 0)} 場")
    i2.metric(
        "有走位",
        inv.get("with_sections", 0),
        f"{float(inv.get('section_coverage') or 0):.0%}",
    )
    i3.metric(
        "有分段秒數",
        inv.get("with_sectional_times", 0),
        f"{float(inv.get('sectional_time_coverage') or 0):.0%}",
    )
    i4.metric(
        "沿途評述",
        inv.get("running_comment_n", 0),
        f"{float(inv.get('running_comment_coverage') or 0):.0%}",
    )
    st.caption(
        f"庫統計：race_n={inv.get('race_n')} · finish_n={inv.get('finish_n')} · "
        f"finish_ok={inv.get('finish_ok')} · prefix={inv.get('prefix')}"
    )
    if sync_wrote and not inv.get("finish_ok"):
        st.error(
            "RESULTS 顯示已寫入，但覆蓋摘要仍無名次——"
            "請撳「刷新覆蓋摘要」。若 finish_n 仍為 0，代表寫入庫與作戰室讀庫不一致。"
        )
    if inv.get("gaps"):
        st.warning("缺口：" + "；".join(inv["gaps"]))
        if any("無名次" in str(g) for g in inv.get("gaps") or []):
            st.info(
                "無名次處理：③b 先撳「刷新覆蓋摘要」；仍無名次則 RESULTS「同步 jjjc 賽果」。"
                + (
                    " 09-06 只有 ST（10 場）。"
                    if str(racing_date)[:10] == "2026-09-06"
                    else ""
                )
            )
    ghosts = inv.get("field_ghost_sample") or []
    if ghosts:
        st.error(
            f"場額幽靈樣例（{inv.get('course')} 上限 {inv.get('field_cap')}）—"
            "請 RESULTS 重同步正確上游以清走："
        )
        st.dataframe(pd.DataFrame(ghosts), use_container_width=True, hide_index=True)
    miss = inv.get("missing_sectionals_sample") or []
    if miss:
        st.caption("缺分段樣例：")
        st.dataframe(pd.DataFrame(miss), use_container_width=True, hide_index=True)
except Exception as e:
    st.warning(f"覆蓋摘要暫不可用：{e}")

st.divider()
st.subheader(f"④ 數據遺留 — {racing_date} {course}")
st.caption(
    "沿途走勢（corunning／running_comment）或競賽報告（racereport／incident_report）"
    "未齊時入遺留清單。多日總覽見「數據營運中心」。"
)
try:
    from data_backlog import (
        KIND_INCIDENT,
        KIND_RUNNING,
        DataBacklogService,
    )

    bl = DataBacklogService(engine=pipe.engine)
    bl_rows = bl.list_items(racing_date=racing_date, course=course, limit=20)
    cov_rc = bl.measure_comment_coverage(racing_date, course, KIND_RUNNING)
    cov_inc = bl.measure_comment_coverage(racing_date, course, KIND_INCIDENT)
    bc1, bc2, bc3 = st.columns(3)
    bc1.metric(
        "沿途評述覆蓋（corunning）",
        f"{cov_rc.get('covered_n', 0)}/{cov_rc.get('expected_n', 0)}",
        f"{int(cov_rc.get('race_n') or 0)}場 · {float(cov_rc.get('coverage') or 0):.0%}",
    )
    bc2.metric(
        "競賽報告覆蓋（racereport）",
        f"{cov_inc.get('covered_n', 0)}/{cov_inc.get('expected_n', 0)}",
        f"{int(cov_inc.get('race_n') or 0)}場 · {float(cov_inc.get('coverage') or 0):.0%}",
    )
    with bc3:
        if st.button(
            "入列／刷新本賽日遺留",
            use_container_width=True,
            help="依覆蓋門檻把缺口寫入 data_backlog",
        ):
            out = bl.enroll_meeting(racing_date, course)
            _rec("enroll_backlog", "NLP", str(out)[:500])
            st.success(out)
            st.rerun()
    if bl_rows is not None and not bl_rows.empty:
        st.dataframe(
            bl_rows[
                [
                    c
                    for c in (
                        "data_kind",
                        "status",
                        "covered_n",
                        "expected_n",
                        "coverage",
                        "attempt_count",
                        "next_attempt_at",
                        "detail",
                    )
                    if c in bl_rows.columns
                ]
            ],
            use_container_width=True,
            hide_index=True,
        )
    else:
        st.caption("本賽日暫無遺留列（無名次母體或已達標／未入列）。")
except Exception as e:
    st.warning(f"遺留清單暫不可用：{e}")

st.divider()
st.caption(
    "RACECARD／RESULTS 優先同步 jjjc（需設 JJJC_API_BASE）；HTML 重抓僅備援。"
    "【重要】NLP／沿路走勢＝可選強化，**不必人工放行**，也不阻擋「建立快照」或「結算快照」。"
    "無評述時干擾通道自動降覆蓋；有評述後再解析→重算干擾→修訂快照即可。"
    "結算只依賴：賽前快照 × 賽果名次（finish_order），與當日走勢評述無關。"
    "原料齊備／分段內容：本頁「③ 分段時間／走位」選場次即睇；"
    "舊賽日重跑：RESULTS「重跑賽果＋回填分段」或營運中心批次。"
    "英文馬／騎練名：RESULTS「修復中文名」→ 主頁重算因子。"
)
