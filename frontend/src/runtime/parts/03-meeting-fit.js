    function simulateOddsTickRefresh() {
      const race = currentMeet();
      if (!race || !Array.isArray(race.runners)) return;
      if (oddsTickFreshTimer) {
        clearTimeout(oddsTickFreshTimer);
        oddsTickFreshTimer = 0;
      }
      race.runners.forEach(function (r) {
        if (!r || r.scratched) return;
        if (numOrNull(r.win) != null) {
          r.winTick = flipOddsTick(r.winTick);
          r.win = nudgeOdds(r.win, r.winTick, "win");
          r._winTickFresh = true;
        }
        if (numOrNull(r.place) != null) {
          r.placeTick = flipOddsTick(r.placeTick);
          r.place = nudgeOdds(r.place, r.placeTick, "place");
          r._placeTickFresh = true;
        }
      });
      renderBoard();
      /* 呼吸約 3×0.65s；結束後清 fresh，避免整表重繪再閃一次 */
      oddsTickFreshTimer = setTimeout(function () {
        oddsTickFreshTimer = 0;
        clearOddsTickFreshFlags(race);
      }, 2100);
    }
    /* 示意：同檔同場同一勝率，各場略轉一檔，方便先看版面 */
    const DRAW_WIN_DEMO = [10.8, 9.9, 9.4, 8.7, 8.2, 7.8, 7.4, 7.1, 7.6, 7.3, 8.0, 7.8];
    function drawWinPct(r) {
      const n = numOrNull(r && r.drawWinPct);
      if (n != null) return n;
      const d = numOrNull(r && r.draw);
      if (d == null || d < 1) return null;
      const shift = ((currentRace - 1) * 2) % DRAW_WIN_DEMO.length;
      return DRAW_WIN_DEMO[(d - 1 + shift) % DRAW_WIN_DEMO.length];
    }
    function fmtDrawPct(v) {
      const n = numOrNull(v);
      if (n == null) return "—";
      return n.toFixed(1) + "%";
    }
    function bestDrawPct() {
      let maxP = -Infinity;
      currentRunners().forEach((r) => {
        if (r.scratched) return;
        const n = numOrNull(drawWinPct(r));
        if (n != null) maxP = Math.max(maxP, n);
      });
      return maxP;
    }
    function silkProxyUrl(url) {
      const m = String(url || "").match(/\/RaceColor\/([A-Za-z0-9]+)\.gif/i);
      if (!m) return url || "";
      /* 同源代理：避免手機網訪問 HKJC 外鏈失敗導致彩衣空白 */
      return "/silk/" + m[1] + ".gif";
    }
    function silkTag(r) {
      if (r.silk) {
        const src = silkProxyUrl(r.silk);
        return '<span class="silk has-img" style="background-image:url(\'' + esc(src) + '\')" aria-hidden="true"></span>';
      }
      return '<span class="' + silkClass(r.no) + '" aria-hidden="true"></span>';
    }
    function currentMeet() {
      return MEETING.races.find((r) => r.num === currentRace) || MEETING.races[0];
    }
    function currentRunners() {
      return (currentMeet().runners || []).slice();
    }
    /* 賽事狀態燈：依距開跑分鐘數／派彩資料判定 */
    const RACE_STATUS = {
      wait: { key: "wait", lab: "待開賽" },
      parade: { key: "parade", lab: "出跑道" },
      gate: { key: "gate", lab: "入閘中" },
      running: { key: "running", lab: "開跑中" },
      paid: { key: "paid", lab: "已派彩" }
    };
    function raceHasPayout(race) {
      if (!race) return false;
      if (race.paid === true || race.payoutReady === true || race.hasDividend === true) return true;
      if (race.dividends != null) {
        if (Array.isArray(race.dividends)) return race.dividends.length > 0;
        if (typeof race.dividends === "object") return Object.keys(race.dividends).length > 0;
        return !!race.dividends;
      }
      return false;
    }
    function parseRaceStartDate(dateIso, timeStr) {
      const p = String(dateIso || "").split("-");
      if (p.length !== 3) return null;
      const y = Number(p[0]);
      const m = Number(p[1]);
      const d = Number(p[2]);
      if (!y || !m || !d) return null;
      const tm = String(timeStr || "").match(/(\d{1,2})\s*:\s*(\d{2})/);
      const hh = tm ? Number(tm[1]) : 13;
      const mm = tm ? Number(tm[2]) : 0;
      const dt = new Date(y, m - 1, d, hh, mm, 0, 0);
      return Number.isNaN(dt.getTime()) ? null : dt;
    }
    function minutesUntilRaceStart(dateIso, timeStr, now) {
      const start = parseRaceStartDate(dateIso, timeStr);
      if (!start) return null;
      const t0 = now || new Date();
      return (start.getTime() - t0.getTime()) / 60000;
    }
    function resolveRaceStatus(opts) {
      const o = opts || {};
      if (raceHasPayout(o.race)) return RACE_STATUS.paid;
      const mins = typeof o.minutesUntil === "number"
        ? o.minutesUntil
        : minutesUntilRaceStart(o.dateIso, o.timeStr, o.now);
      if (mins == null || !Number.isFinite(mins)) return RACE_STATUS.wait;
      /* 優先：已過開跑 → 開跑中；其餘按閾值由遠到近 */
      if (mins < 0) return RACE_STATUS.running;
      if (mins > 30) return RACE_STATUS.wait;
      if (mins > 15) return RACE_STATUS.parade;
      if (mins > 5) return RACE_STATUS.gate;
      /* 0～5 分鐘：即將開跑，歸入開跑中 */
      return RACE_STATUS.running;
    }
    function applyRaceStatus(status) {
      const st = status || RACE_STATUS.wait;
      const box = document.getElementById("raceStatus");
      const lab = document.getElementById("raceStatusLab");
      if (box) {
        box.setAttribute("data-status", st.key);
        box.setAttribute("title", "賽事狀態：" + st.lab);
        box.setAttribute("aria-label", "賽事狀態：" + st.lab);
      }
      if (lab) lab.textContent = st.lab;
    }
    function syncRaceMetaScroll() {
      const run = document.getElementById("raceMetaRun");
      const vp = document.getElementById("raceMetaViewport");
      if (!run || !vp) return;
      run.classList.remove("is-marquee");
      run.style.removeProperty("--meta-overflow");
      run.style.removeProperty("--meta-dur");
      run.style.transform = "translateX(0)";
      /* 下一幀量寬度，決定是否來回滾動 */
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () {
          const overflow = Math.ceil(run.scrollWidth - vp.clientWidth);
          if (overflow > 6) {
            run.style.setProperty("--meta-overflow", overflow + "px");
            /* 約 32px/s，單程最短 5s、最長 22s；alternate 來回循環 */
            const dur = Math.max(5, Math.min(22, overflow / 32));
            run.style.setProperty("--meta-dur", dur.toFixed(2) + "s");
            run.classList.add("is-marquee");
          }
        });
      });
    }
    function setRaceMetaText(text) {
      const run = document.getElementById("raceMetaRun");
      const box = document.getElementById("raceMeta");
      const line = text == null ? "" : String(text);
      if (run) run.textContent = line;
      else if (box) box.textContent = line;
      syncRaceMetaScroll();
    }
    /* 場次信息：23/9 周三 20:40 谷草 四班 1650 "C" 好地 賽事名 */
    function formatRaceInfoLine(dateIso, race, meeting) {
      if (!race) return "該日暫無賽事";
      const p = String(dateIso || (meeting && meeting.date) || "").split("-");
      const md = (p.length === 3)
        ? (String(Number(p[2])) + "/" + String(Number(p[1])))
        : "";
      let wd = "";
      if (p.length === 3) {
        wd = WEEKDAY_SHORT[new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).getDay()] || "";
      } else if (meeting && meeting.weekday) {
        wd = String(meeting.weekday).replace(/^星期/, "周");
      }
      const raw = String(race.meta || "");
      const time = race.time || (raw.match(/(\d{1,2}:\d{2})/) || [])[1] || "—";
      let surface = "";
      const sm = raw.match(/(谷草|田草|全天候|泥地|草地)/);
      if (sm) {
        surface = sm[1] === "草地"
          ? ((meeting && meeting.courseLabel === "跑馬地") ? "谷草" : "田草")
          : sm[1];
      } else if (meeting && meeting.courseLabel === "跑馬地") {
        surface = "谷草";
      } else if (meeting && meeting.courseLabel) {
        surface = "田草";
      }
      let klass = "";
      const km = raw.match(/(第?[一二三四五]班|[1-5]班)/);
      if (km) {
        const map = { "第一班": "一班", "第二班": "二班", "第三班": "三班", "第四班": "四班", "第五班": "五班" };
        klass = map[km[1]] || String(km[1]).replace(/^第/, "");
      }
      let dist = "";
      const dm = raw.match(/(\d{3,4})\s*米/);
      if (dm) dist = dm[1];
      else if (race.dist) dist = String(race.dist).replace(/米$/, "");
      let rail = "";
      const rm = raw.match(/["\u201c\u201d]([A-Za-z+\-]+)["\u201c\u201d]/);
      if (rm) rail = ' "' + rm[1] + '"'; /* 前導空格 → 與路程之間雙空 */
      else if (race.rail) rail = ' "' + String(race.rail).replace(/^["']+|["']+$/g, "") + '"';
      let going = "";
      const gm = raw.match(/(好地至快地|好地|快地|濕慢地|封地|標準)/);
      if (gm) going = gm[1];
      const name = race.name || "";
      return [md, wd, time, surface, klass, dist, rail, going, name]
        .filter(function (x) { return x != null && String(x).trim() !== ""; })
        .join(" ");
    }
    function renderMeta() {
      const box = document.getElementById("raceMeta");
      if (!box) return;
      if (raceCalPreviewActive && raceCalSelected) {
        previewSelectedFixtureMeta();
        return;
      }
      const meet = currentMeet();
      setRaceMetaText(formatRaceInfoLine(MEETING && MEETING.date, meet, MEETING));
      applyRaceStatus(resolveRaceStatus({
        race: meet,
        dateIso: MEETING && MEETING.date,
        timeStr: meet && (meet.time || meet.meta)
      }));
      renderCapsuleRail();
    }

    function parseSignedNum(v) {
      if (v == null || v === "") return null;
      const s = String(v).trim().replace(/^\+/, "");
      const n = Number(s);
      return Number.isFinite(n) ? n : null;
    }
    /* 綜合指數推薦：暫以獨贏水位由低至高取前 6 匹（退出除外）；可指定 race（名家貼士用） */
    function indexPicksForStrategy(strategyId, limit, raceOpt) {
      const n = limit == null ? 6 : limit;
      const id = strategyId || "composite";
      const race = raceOpt || currentMeet();
      const rows = ((race && race.runners) || [])
        .filter(function (r) { return r && !r.scratched; })
        .slice();
      function cmpNum(getVal, dir) {
        const mul = dir === "desc" ? -1 : 1;
        return function (a, b) {
          const av = getVal(a);
          const bv = getVal(b);
          if (av == null && bv == null) return Number(a.no) - Number(b.no);
          if (av == null) return 1;
          if (bv == null) return -1;
          if (av !== bv) return mul * (av - bv);
          return Number(a.no) - Number(b.no);
        };
      }
      if (id === "water") {
        rows.sort(cmpNum(function (r) { return numOrNull(r.winWater); }, "desc"));
      } else if (id === "flow") {
        rows.sort(cmpNum(function (r) { return numOrNull(r.winFlow); }, "desc"));
      } else if (id === "expert") {
        rows.sort(cmpNum(function (r) { return numOrNull(r.rating); }, "desc"));
      } else if (id === "energy") {
        rows.sort(function (a, b) {
          const aw = numOrNull(a.win) || 99;
          const bw = numOrNull(b.win) || 99;
          const ah = numOrNull(a.hw) || 120;
          const bh = numOrNull(b.hw) || 120;
          const ad = parseSignedNum(a.rtgDelta);
          const bd = parseSignedNum(b.rtgDelta);
          const scoreA = (ah / aw) + (ad != null ? ad * 0.08 : 0);
          const scoreB = (bh / bw) + (bd != null ? bd * 0.08 : 0);
          if (scoreA !== scoreB) return scoreB - scoreA;
          return Number(a.no) - Number(b.no);
        });
      } else {
        rows.sort(cmpNum(function (r) { return numOrNull(r.winWater); }, "asc"));
      }
      return rows.slice(0, n).map(function (r) { return r.no; });
    }
    function topIndexPickNos(limit) {
      return indexPicksForStrategy(indexStrategyPinned, limit);
    }
    function setIndexStrategyPinned(id) {
      const ok = INDEX_STRATEGIES.some(function (s) { return s.id === id; });
      const next = ok ? id : "composite";
      if (next === indexStrategyPinned) return;
      indexStrategyPinned = next;
      scrubPointIdx = -1;
      syncIndexCapsuleHead();
      renderTimeScrub();
      renderCapsuleBodies();
    }
    function pad2(n) {
      return (n < 10 ? "0" : "") + String(n);
    }
    function clockFromRaceOffset(minsBefore) {
      const meet = currentMeet();
      const start = parseRaceStartDate(MEETING && MEETING.date, meet && (meet.time || meet.meta));
      if (!start) return "";
      const t = new Date(start.getTime() - (Number(minsBefore) || 0) * 60000);
      return pad2(t.getHours()) + ":" + pad2(t.getMinutes());
    }
    /* 參考稿時間軸：開始賠率 → 30'…0'；近開跑更密 */
    const SCRUB_MARK_DEFS = [
      { minsBefore: 180, lab: "開始賠率", pos: 0, openLab: true },
      { minsBefore: 30, lab: "30'", pos: 22 },
      { minsBefore: 15, lab: "15'", pos: 38 },
      { minsBefore: 10, lab: "10'", pos: 50 },
      { minsBefore: 5, lab: "5'", pos: 62 },
      { minsBefore: 4, lab: "4'", pos: 71 },
      { minsBefore: 3, lab: "3'", pos: 79 },
      { minsBefore: 2, lab: "2'", pos: 86 },
      { minsBefore: 1, lab: "1'", pos: 93 },
      { minsBefore: 0, lab: "0'", pos: 100 }
    ];
    /* 演示：賽前多個時間點快照；日後可接真實綜合指數序列 */
    function buildScrubPoints() {
      const base = topIndexPickNos(6).map(Number);
      return SCRUB_MARK_DEFS.map(function (def, i) {
        const picks = base.slice();
        const rot = Math.min(i, Math.max(0, picks.length - 1));
        if (rot > 0 && picks.length) {
          const head = picks.splice(0, rot);
          picks.push.apply(picks, head);
        }
        return {
          minsBefore: def.minsBefore,
          lab: def.lab,
          pos: def.pos,
          openLab: !!def.openLab,
          clock: clockFromRaceOffset(def.minsBefore),
          label: def.lab,
          picks: picks
        };
      });
    }
    function activeScrubPoint() {
      if (!scrubPoints.length) return null;
      let i = scrubPointIdx;
      if (i < 0 || i >= scrubPoints.length) i = scrubPoints.length - 1;
      return scrubPoints[i];
    }
    function scrubPosPct() {
      const pt = activeScrubPoint();
      if (!pt) return 100;
      return Number(pt.pos) || 0;
    }
    function currentListZoom() {
      let z = NaN;
      try {
        z = Number(getComputedStyle(document.documentElement).getPropertyValue("--ui-scale"));
      } catch (e) {}
      return z > 0 ? z : 1;
    }
    function syncInsightStickyHeight() {
      const pin = document.getElementById("insightPin");
      const h = pin ? Math.ceil(pin.getBoundingClientRect().height) : 0;
      /* board-head-pin 在 #boardMain 的 zoom 座標系內：sticky top 必須 ÷ zoom，
         否則字體放大後表頭會下沉，與膠囊行之間露出首行馬匹 */
      const z = currentListZoom();
      const stickyTop = z === 1 ? h : Math.round((h / z) * 100) / 100;
      document.documentElement.style.setProperty("--insight-h", stickyTop + "px");
    }
    function renderTimeScrub() {
      const scrub = document.getElementById("timeScrub");
      const fill = document.getElementById("timeScrubFill");
      const thumb = document.getElementById("timeScrubThumb");
      const marks = document.getElementById("timeScrubMarks");
      const labels = document.getElementById("timeScrubLabels");
      if (!scrub || !fill || !thumb || !marks || !labels) return;
      scrubPoints = buildScrubPoints();
      if (!scrubPoints.length) {
        scrubPointIdx = -1;
        fill.style.width = "0%";
        thumb.style.left = "0%";
        marks.innerHTML = "";
        labels.innerHTML = "";
        scrub.setAttribute("aria-valuemax", "0");
        scrub.setAttribute("aria-valuenow", "0");
        syncInsightStickyHeight();
        return;
      }
      if (scrubPointIdx < 0 || scrubPointIdx >= scrubPoints.length) {
        scrubPointIdx = scrubPoints.length - 1;
      }
      const pt = scrubPoints[scrubPointIdx];
      const pct = scrubPosPct().toFixed(2) + "%";
      fill.style.width = pct;
      thumb.style.left = pct;
      let marksHtml = "";
      let labelsHtml = "";
      for (let i = 0; i < scrubPoints.length; i++) {
        const sp = scrubPoints[i];
        const p = Number(sp.pos).toFixed(2) + "%";
        const active = i === scrubPointIdx;
        marksHtml += '<i class="time-scrub-mark' + (active ? " is-active" : "") +
          '" style="left:' + p + '" data-scrub-i="' + i + '"></i>';
        let labCls = "time-scrub-lab-item";
        if (active) labCls += " is-active";
        if (sp.openLab) labCls += " is-open-lab";
        if (i === 0) labCls += " is-edge-start";
        if (i === scrubPoints.length - 1) labCls += " is-edge-end";
        labelsHtml += '<span class="' + labCls + '" style="left:' + p + '">' + esc(sp.lab) + "</span>";
      }
      marks.innerHTML = marksHtml;
      labels.innerHTML = labelsHtml;
      scrub.setAttribute("aria-valuemin", "0");
      scrub.setAttribute("aria-valuemax", String(scrubPoints.length - 1));
      scrub.setAttribute("aria-valuenow", String(scrubPointIdx));
      scrub.setAttribute("aria-valuetext", pt.lab + (pt.minsBefore > 0 ? (" 距開跑" + pt.minsBefore + "分") : " 開跑"));
      syncInsightStickyHeight();
    }
    function setScrubIndex(idx) {
      if (!scrubPoints.length) return;
      const next = Math.max(0, Math.min(scrubPoints.length - 1, Math.round(idx)));
      scrubPointIdx = next;
      renderTimeScrub();
      renderCapsuleBodies();
    }
    function scrubIndexFromClientX(clientX) {
      const wrap = document.getElementById("timeScrubTrackWrap");
      if (!wrap || !scrubPoints.length) return 0;
      const rect = wrap.getBoundingClientRect();
      const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
      const pct = rect.width > 0 ? (x / rect.width) * 100 : 100;
      let best = 0;
      let bestDist = Infinity;
      for (let i = 0; i < scrubPoints.length; i++) {
        const d = Math.abs(Number(scrubPoints[i].pos) - pct);
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      }
      return best;
    }
    function bindTimeScrub() {
      const scrub = document.getElementById("timeScrub");
      const wrap = document.getElementById("timeScrubTrackWrap");
      if (!scrub || !wrap || scrub.getAttribute("data-bound") === "1") return;
      scrub.setAttribute("data-bound", "1");
      function onPointerDown(ev) {
        if (ev.button != null && ev.button !== 0) return;
        scrubDragging = true;
        scrub.classList.add("is-dragging");
        try { wrap.setPointerCapture(ev.pointerId); } catch (e) {}
        setScrubIndex(scrubIndexFromClientX(ev.clientX));
        ev.preventDefault();
      }
      function onPointerMove(ev) {
        if (!scrubDragging) return;
        setScrubIndex(scrubIndexFromClientX(ev.clientX));
        ev.preventDefault();
      }
      function onPointerUp(ev) {
        if (!scrubDragging) return;
        scrubDragging = false;
        scrub.classList.remove("is-dragging");
        try { wrap.releasePointerCapture(ev.pointerId); } catch (e) {}
      }
      wrap.addEventListener("pointerdown", onPointerDown);
      wrap.addEventListener("pointermove", onPointerMove);
      wrap.addEventListener("pointerup", onPointerUp);
      wrap.addEventListener("pointercancel", onPointerUp);
      scrub.addEventListener("keydown", function (ev) {
        if (!scrubPoints.length) return;
        if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") {
          setScrubIndex(scrubPointIdx - 1);
          ev.preventDefault();
        } else if (ev.key === "ArrowRight" || ev.key === "ArrowUp") {
          setScrubIndex(scrubPointIdx + 1);
          ev.preventDefault();
        } else if (ev.key === "Home") {
          setScrubIndex(0);
          ev.preventDefault();
        } else if (ev.key === "End") {
          setScrubIndex(scrubPoints.length - 1);
          ev.preventDefault();
        }
      });
    }
    function renderCapNoHtml(no, kind, title) {
      let cls = "cap-no";
      let badge = "";
      if (kind === "w") {
        cls += " is-w";
        badge = '<i class="cap-badge" aria-hidden="true">W</i>';
      } else if (kind === "p") {
        cls += " is-p";
        badge = '<i class="cap-badge" aria-hidden="true">P</i>';
      } else if (kind === "q") {
        cls += " is-q";
        badge = '<i class="cap-badge" aria-hidden="true">Q</i>';
      } else if (kind === "4" || kind === "fourth") {
        cls += " is-4";
        badge = '<i class="cap-badge" aria-hidden="true">四</i>';
      } else if (kind === "hot") {
        cls += " is-hot";
      }
      const tit = title ? (' title="' + esc(title) + '"') : "";
      return '<span class="' + cls + '"' + tit + ">" + badge + esc(no) + "</span>";
    }
    function renderCapNos(nos, emptyLab) {
      const slots = [];
      for (let i = 0; i < 6; i++) {
        const v = nos && nos[i] != null ? String(nos[i]) : "";
        if (v) slots.push(renderCapNoHtml(v, "", ""));
        else slots.push('<span class="cap-no is-empty">' + esc(emptyLab || "—") + "</span>");
      }
      return slots.join("");
    }
    function finishKindAt(i) {
      if (i === 0) return "w";
      if (i === 1) return "q";
      if (i === 2) return "p";
      return "";
    }
    /* 賽果名次：有 finish/position/rank 則按名次；否則演示用獨贏由低到高作名次 */
    function payoutFinishNosForRace(race) {
      const runners = ((race && race.runners) || []).filter(function (r) { return r && !r.scratched; });
      if (!runners.length) return [];
      const hasFinish = runners.every(function (r) { return finishOfRunner(r) != null; });
      const sorted = runners.slice().sort(function (a, b) {
        if (hasFinish) {
          const fa = finishOfRunner(a);
          const fb = finishOfRunner(b);
          if (fa !== fb) return fa - fb;
          return Number(a.no) - Number(b.no);
        }
        const aw = numOrNull(a.win);
        const bw = numOrNull(b.win);
        if (aw == null && bw == null) return Number(a.no) - Number(b.no);
        if (aw == null) return 1;
        if (bw == null) return -1;
        if (aw !== bw) return aw - bw;
        return Number(a.no) - Number(b.no);
      });
      return sorted.map(function (r) { return r.no; });
    }
    function payoutFinishNos() {
      return payoutFinishNosForRace(currentMeet());
    }
    function indexDropBarHtml(nos) {
      const finish = payoutFinishNosForRace(currentMeet());
      const w = finish[0] != null ? String(finish[0]) : "";
      const q = finish[1] != null ? String(finish[1]) : "";
      const p = finish[2] != null ? String(finish[2]) : "";
      const barHtml = (nos || []).map(function (n) {
        const s = String(n);
        let kind = "";
        if (s === w) kind = "w";
        else if (s === q) kind = "q";
        else if (s === p) kind = "p";
        return renderCapNoHtml(n, kind, "");
      }).join("");
      return barHtml || '<span class="cap-no is-empty">—</span>';
    }
    function renderPayoutCapNos(nos) {
      const list = nos || [];
      if (!list.length) {
        return '<div class="cap-nos-scroll"><span class="cap-no is-empty">—</span></div>';
      }
      const slots = list.map(function (n, i) {
        return renderCapNoHtml(n, finishKindAt(i), "第" + (i + 1) + "名");
      });
      return '<div class="cap-nos-scroll">' + slots.join("") + "</div>";
    }
    function renderDropBarNos(nos, withWpq) {
      const list = nos || [];
      if (!list.length) return '<span class="cap-no is-empty">—</span>';
      return list.map(function (n, i) {
        const kind = withWpq ? finishKindAt(i) : "";
        return renderCapNoHtml(n, kind, withWpq ? ("第" + (i + 1) + "名") : "");
      }).join("");
    }
    function closeCapsuleDrop() {
      capsuleDropOpen = false;
      const drop = document.getElementById("capsuleDrop");
      if (drop) {
        drop.setAttribute("hidden", "");
        drop.setAttribute("aria-hidden", "true");
        drop.removeAttribute("data-drop-kind");
        drop.innerHTML = "";
      }
      document.querySelectorAll(".capsule-chev.is-drop-open").forEach(function (el) {
        el.classList.remove("is-drop-open");
      });
      syncInsightStickyHeight();
    }
    function renderCapsuleDrop(which) {
      const drop = document.getElementById("capsuleDrop");
      if (!drop) return;
      drop.setAttribute("data-drop-kind", which === "payout" ? "payout" : "index");
      const races = (MEETING && MEETING.races) || [];
      if (!races.length) {
        drop.innerHTML = '<div class="cap-drop-row"><span class="cap-drop-lab">—</span><div class="cap-drop-bar"><span class="cap-no is-empty">—</span></div></div>';
        return;
      }
      const isPay = which === "payout";
      let html = "";
      if (isPay) {
        races.forEach(function (race) {
          const lab = "第" + esc(race.num) + "場";
          const nos = payoutFinishNosForRace(race);
          const barHtml = renderDropBarNos(nos, true);
          const paid = raceHasPayout(race);
          const payLab = paid ? "已派彩" : "未派彩";
          const payCls = "cap-drop-pay" + (paid ? " is-paid" : " is-unpaid");
          html += '<div class="cap-drop-row">' +
            '<span class="cap-drop-lab">' + lab + "</span>" +
            '<div class="cap-drop-bar">' + barHtml + "</div>" +
            '<button type="button" class="' + payCls + '" data-pay-race="' + esc(race.num) + '"' +
            ' aria-label="第' + esc(race.num) + "場" + payLab + '">' + payLab + "</button>" +
            "</div>";
        });
      } else {
        INDEX_STRATEGIES.forEach(function (strat) {
          const nos = indexPicksForStrategy(strat.id, 6);
          const barHtml = indexDropBarHtml(nos);
          const pinned = indexStrategyPinned === strat.id;
          html += '<div class="cap-drop-row">' +
            '<span class="cap-drop-lab">' +
            '<span class="cap-drop-ico" aria-hidden="true">' + strategyIconSvg(strat.id) + "</span>" +
            esc(strat.label) +
            "</span>" +
            '<div class="cap-drop-bar">' + barHtml + "</div>" +
            '<label class="cap-drop-pin">' +
            '<input type="radio" name="indexStrategyPin" value="' + esc(strat.id) + '"' +
            (pinned ? " checked" : "") +
            ' aria-label="' + esc(strat.label) + " 置頂" + '">' +
            "<span>置頂</span></label>" +
            "</div>";
        });
      }
      drop.innerHTML = html;
    }
    function openCapsuleDrop(which) {
      const drop = document.getElementById("capsuleDrop");
      if (!drop) return;
      capsuleDropOpen = true;
      drop.setAttribute("data-drop-kind", which === "payout" ? "payout" : "index");
      drop.removeAttribute("hidden");
      drop.setAttribute("aria-hidden", "false");
      renderCapsuleDrop(which);
      document.querySelectorAll(".capsule-chev").forEach(function (el) {
        const on = el.getAttribute("data-cap-menu") === which;
        el.classList.toggle("is-drop-open", on);
      });
      syncInsightStickyHeight();
    }
    function toggleCapsuleDrop(which) {
      const drop = document.getElementById("capsuleDrop");
      const open = drop && !drop.hasAttribute("hidden") && capsuleDropOpen;
      const kind = drop && drop.getAttribute("data-drop-kind");
      /* 收起看這份下拉自己的種類。電腦上兩個膠囊同時展開，capsuleActive 仍停在綜合指數 */
      if (open && kind === which) closeCapsuleDrop();
      else openCapsuleDrop(which);
    }
    function setCapsuleActive(which) {
      const next = (which === "payout") ? "payout" : "index";
      const switched = next !== capsuleActive;
      capsuleActive = next;
      const idx = document.getElementById("capsuleIndex");
      const pay = document.getElementById("capsulePayout");
      const both = document.documentElement.classList.contains("is-desk");
      if (idx) {
        const open = both || next === "index";
        idx.classList.toggle("is-open", open);
        const head = idx.querySelector(".capsule-head");
        if (head) head.setAttribute("aria-expanded", open ? "true" : "false");
      }
      if (pay) {
        const open = both || next === "payout";
        pay.classList.toggle("is-open", open);
        const head = pay.querySelector(".capsule-head");
        if (head) head.setAttribute("aria-expanded", open ? "true" : "false");
      }
      if (switched) closeCapsuleDrop();
      renderCapsuleBodies();
      syncInsightStickyHeight();
    }
    function renderCapsuleBodies() {
      const indexBody = document.getElementById("capsuleIndexBody");
      const payoutBody = document.getElementById("capsulePayoutBody");
      const both = document.documentElement.classList.contains("is-desk");
      syncIndexCapsuleHead();
      if (indexBody) {
        if (both || capsuleActive === "index") {
          const pt = activeScrubPoint();
          const nos = pt && pt.picks && pt.picks.length ? pt.picks : topIndexPickNos(6);
          indexBody.innerHTML = renderCapNos(nos);
        } else {
          indexBody.innerHTML = "";
        }
      }
      if (payoutBody) {
        if (both || capsuleActive === "payout") {
          const finishNos = payoutFinishNos();
          payoutBody.innerHTML = renderPayoutCapNos(finishNos);
        } else {
          payoutBody.innerHTML = "";
        }
      }
      syncPayoutStatusBadge();
      if (capsuleDropOpen) {
        const drop = document.getElementById("capsuleDrop");
        const kind = drop && drop.getAttribute("data-drop-kind");
        renderCapsuleDrop(kind === "payout" || kind === "index" ? kind : capsuleActive);
      }
    }
    function syncPayoutStatusBadge() {
      const payoutStatus = document.getElementById("capsulePayoutStatus");
      if (!payoutStatus) return;
      const paid = raceHasPayout(currentMeet());
      payoutStatusKind = paid ? "paid" : "unpaid";
      payoutStatus.textContent = paid ? "已派彩" : "未派彩";
      payoutStatus.classList.toggle("is-paid", paid);
      payoutStatus.setAttribute("aria-label", paid ? "查看派彩詳情" : "尚未派彩");
      if (paid) payoutStatus.removeAttribute("disabled");
      else payoutStatus.setAttribute("disabled", "");
    }
    function defaultSortForRace(race) {
      if (raceHasPayout(race) && ((race && race.runners) || []).some(function (r) {
        return finishOfRunner(r) != null;
      })) {
        return { key: "finish", dir: 1 };
      }
      return { key: "no", dir: 1 };
    }
    function applyDefaultSortForCurrentRace() {
      const d = defaultSortForRace(currentMeet());
      sortKey = d.key;
      sortDir = d.dir;
    }
    function renderCapsuleRail() {
      const rail = document.getElementById("capsuleRail");
      if (!rail) return;
      renderTimeScrub();
      setCapsuleActive(capsuleActive);
    }
    function bindCapsuleRail() {
      const rail = document.getElementById("capsuleRail");
      const pin = document.getElementById("insightPin");
      if (!rail || rail.getAttribute("data-bound") === "1") return;
      rail.setAttribute("data-bound", "1");
      rail.addEventListener("click", function (ev) {
        const statusBtn = ev.target && ev.target.closest ? ev.target.closest("#capsulePayoutStatus") : null;
        if (statusBtn) {
          ev.preventDefault();
          ev.stopPropagation();
          if (payoutStatusKind === "paid") openPayoutDetail();
          return;
        }
        const cap = ev.target && ev.target.closest ? ev.target.closest(".capsule") : null;
        if (!cap) return;
        const which = cap.getAttribute("data-capsule");
        if (which !== "index" && which !== "payout") return;
        /* 橫滑號碼區／狀態標不觸發 */
        if (ev.target.closest(".capsule-body") || ev.target.closest(".cap-nos-scroll") || ev.target.closest(".capsule-status")) return;
        const isOpen = cap.classList.contains("is-open");
        if (!isOpen) {
          ev.preventDefault();
          setCapsuleActive(which);
          return;
        }
        /* 已展開：點頭部文字或箭頭均可下展／收起 */
        if (ev.target.closest(".capsule-head-wrap") || ev.target.closest("[data-cap-open]") || ev.target.closest("[data-cap-menu]")) {
          ev.preventDefault();
          ev.stopPropagation();
          toggleCapsuleDrop(which);
        }
      });
      document.addEventListener("click", function (ev) {
        if (!capsuleDropOpen) return;
        if (pin && pin.contains(ev.target)) return;
        closeCapsuleDrop();
      });
      const drop = document.getElementById("capsuleDrop");
      if (drop) {
        drop.addEventListener("change", function (ev) {
          const t = ev.target;
          if (!t || t.name !== "indexStrategyPin") return;
          ev.stopPropagation();
          setIndexStrategyPinned(t.value);
        });
        drop.addEventListener("click", function (ev) {
          const payBtn = ev.target && ev.target.closest ? ev.target.closest(".cap-drop-pay") : null;
          if (!payBtn) return;
          ev.preventDefault();
          ev.stopPropagation();
          openPayoutForRace(payBtn.getAttribute("data-pay-race"));
        });
      }
    }

    function bestOdds() {
      let minW = Infinity, minP = Infinity;
      currentRunners().forEach((r) => {
        if (r.scratched) return;
        if (numOrNull(r.win) != null) minW = Math.min(minW, r.win);
        if (numOrNull(r.place) != null) minP = Math.min(minP, r.place);
      });
      return { minW, minP };
    }

    function sortIco(key) {
      const on = sortKey === key;
      const up = on && sortDir > 0 ? " on" : "";
      const dn = on && sortDir < 0 ? " on" : "";
      return '<span class="sort-ico" aria-hidden="true"><span class="u' + up + '">▲</span><span class="d' + dn + '">▼</span></span>';
    }
    function headOn(key) { return sortKey === key ? " sort-on" : ""; }
    function colOn(key) {
      return sortKey === key ? " sort-col" : "";
    }

    function sortedRows() {
      const arr = currentRunners();
      arr.sort((a, b) => {
        if (sortKey === "finish") {
          const fa = finishOfRunner(a);
          const fb = finishOfRunner(b);
          if (fa == null && fb == null) return Number(a.no) - Number(b.no);
          if (fa == null) return 1;
          if (fb == null) return -1;
          if (fa !== fb) return (fa - fb) * sortDir;
          return Number(a.no) - Number(b.no);
        }
        /* 心水標記：只按勾選序號正／反排；未勾選永遠在後 */
        if (sortKey === "tipNote") {
          const ta = getTipNoteOrder(a && a.no);
          const tb = getTipNoteOrder(b && b.no);
          if (ta == null && tb == null) return Number(a.no) - Number(b.no);
          if (ta == null) return 1;
          if (tb == null) return -1;
          if (ta !== tb) return (ta - tb) * sortDir;
          return Number(a.no) - Number(b.no);
        }
        /* 裝備變更：有更換（有 gearPrev）永遠排前；組內按本期裝備字串正／反排 */
        if (sortKey === "gear") {
          const ha = !!(a && !a.scratched && gearPrevOf(a));
          const hb = !!(b && !b.scratched && gearPrevOf(b));
          if (ha !== hb) return ha ? -1 : 1;
          const av = gearNowOf(a) || "";
          const bv = gearNowOf(b) || "";
          let cmp = String(av).localeCompare(String(bv), "zh-Hant");
          if (cmp === 0) cmp = Number(a.no) - Number(b.no);
          return cmp * sortDir;
        }
        const av = sortVal(a, sortKey), bv = sortVal(b, sortKey);
        const an = numOrNull(av), bn = numOrNull(bv);
        let cmp;
        if (an != null && bn != null) cmp = an - bn;
        else cmp = String(av == null ? "" : av).localeCompare(String(bv == null ? "" : bv), "zh-Hant");
        if (cmp === 0) cmp = a.no - b.no;
        return cmp * sortDir;
      });
      return arr;
    }

    function selectRace(num) {
      const n = Number(num);
      if (!Number.isFinite(n)) return false;
      const races = (MEETING && MEETING.races) || [];
      const race = races.find(function (r) { return Number(r.num) === n; });
      if (!race) return false;
      if (n === currentRace) {
        /* 同場仍刷新膠囊／詳情所需狀態 */
        return true;
      }
      if (closeHorseSheet() === false) return false;
      currentRace = n;
      applyDefaultSortForCurrentRace();
      scrubPointIdx = -1;
      waterCrossFocus = null;
      closeSynthReviewSheet();
      closeJtCollabSheet();
      renderPills();
      renderMeta();
      renderBoard();
      if (isWaterSheetOpen()) {
        syncWaterSheetTop();
        fillWaterSheet();
      }
      return true;
    }
    function openPayoutForRace(num) {
      if (!selectRace(num)) return;
      setCapsuleActive("payout");
      closeCapsuleDrop();
      if (payoutStatusKind === "paid") openPayoutDetail();
    }
    function renderPills() {
      el.pills.innerHTML = MEETING.races.map((r) => {
        const on = r.num === currentRace ? " active" : "";
        const demo = r.demo ? " demo" : "";
        return '<button type="button" class="' + (on + demo).trim() + '" data-n="' + r.num + '">' +
          r.num + "</button>";
      }).join("");
      el.pills.querySelectorAll("button").forEach((btn) => {
        btn.addEventListener("click", () => {
          selectRace(btn.getAttribute("data-n"));
        });
      });
      const active = el.pills.querySelector("button.active");
      if (active && typeof active.scrollIntoView === "function") {
        try {
          active.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
        } catch (e) {
          active.scrollIntoView(false);
        }
      }
    }

    function headBtn(key, label, withIco) {
      const on = sortKey === key;
      const htmlLabel = esc(label).replace(/\n/g, "<br>");
      const aria = on ? (sortDir > 0 ? "ascending" : "descending") : "none";
      return '<button type="button" class="odds-sort sortable' + (on ? " on" : "") +
        '" data-sort="' + key + '" aria-sort="' + aria + '">' +
        '<span class="lab">' + htmlLabel + "</span>" +
        (withIco === false ? "" : sortIco(key)) + "</button>";
    }
    function sortHit(key) {
      const on = sortKey === key ? " on" : "";
      return '<button type="button" class="sort-hit sortable' + on + '" data-sort="' + key +
        '" tabindex="-1" aria-hidden="true">' + sortIco(key) + "</button>";
    }
    function headStatic(label) {
      return '<span class="head-static">' + esc(label) + "</span>";
    }

    function applyColFitRule() {
      const root = document.documentElement;
      root.style.setProperty("--scroll-col-gap", COL_FIT.dataToRulePx + "px");
      root.style.setProperty("--scroll-col-rule", COL_FIT.rulePx + "px");
    }

    /* API / 快照灌入後必須走這裡，列寬才會按 COL_FIT 重算 */
    function applyMeeting(payload) {
      if (!payload || !Array.isArray(payload.races) || !payload.races.length) return;
      MEETING = payload;
      const exists = MEETING.races.some(function (r) { return r.num === currentRace; });
      if (!exists) currentRace = MEETING.races[0].num;
      renderPills();
      renderMeta();
      renderBoard();
    }

    function fixedScrollColW(key) {
      if (!key || FIXED_SCROLL_COL_W[key] == null) return null;
      return FIXED_SCROLL_COL_W[key];
    }
    function fitScrollColWidths() {
      const rows = el.board.querySelectorAll(".hrow");
      if (!rows.length) return;
      const cols = activeScrollCols();
      const n = cols.length;
      const widths = new Array(n).fill(0);
      const all = [];
      rows.forEach((row) => {
        const cells = row.querySelectorAll(".scroll-col");
        for (let i = 0; i < cells.length && i < n; i++) all.push({ cell: cells[i], key: cols[i] && cols[i].key });
      });
      all.forEach(function (item) {
        const cell = item.cell;
        const fw = fixedScrollColW(item.key);
        if (fw != null) {
          cell.style.width = fw + "px";
          cell.style.flex = "0 0 " + fw + "px";
          cell.style.overflow = "hidden";
          return;
        }
        cell.style.width = "max-content";
        cell.style.flex = "0 0 auto";
        cell.style.overflow = "visible";
      });
      rows.forEach((row) => {
        const cells = row.querySelectorAll(".scroll-col");
        for (let i = 0; i < cells.length && i < n; i++) {
          const fw = cols[i] ? fixedScrollColW(cols[i].key) : null;
          if (fw != null) {
            widths[i] = fw;
            continue;
          }
          widths[i] = Math.max(widths[i], Math.ceil(cells[i].getBoundingClientRect().width));
        }
      });
      rows.forEach((row) => {
        const cells = row.querySelectorAll(".scroll-col");
        for (let i = 0; i < cells.length && i < n; i++) {
          cells[i].style.width = widths[i] + "px";
          cells[i].style.flex = "0 0 " + widths[i] + "px";
          /* 水印列保持可見溢出，其餘清掉臨時 overflow */
          if (cells[i].classList.contains("finish-wm-host") || cells[i].classList.contains("finish-wm-pair")) {
            cells[i].style.overflow = "visible";
          } else if (fixedScrollColW(cols[i] && cols[i].key) != null) {
            cells[i].style.overflow = "hidden";
          } else {
            cells[i].style.overflow = "";
          }
        }
      });
    }

    const HORSE_SHEET_NOTE_STORE = "j18-horse-race-notes-v1";
    let hsNoteUi = null;

    function hkTodayYmd() {
      try {
        return new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Hong_Kong",
          year: "numeric",
          month: "2-digit",
          day: "2-digit"
        }).format(new Date());
      } catch (e) {
        const d = new Date();
        return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      }
    }
    function meetingYmd() {
      return MEETING && MEETING.date ? String(MEETING.date).trim() : "";
    }
    function meetingIsToday() {
      const ymd = meetingYmd();
      return !!ymd && ymd === hkTodayYmd();
    }
    function hsNoteLoadBook() {
      try {
        const raw = localStorage.getItem(HORSE_SHEET_NOTE_STORE);
        const data = raw ? JSON.parse(raw) : {};
        return data && typeof data === "object" ? data : {};
      } catch (e) {
        return {};
      }
    }
    function hsNoteSaveBook(book) {
      try { localStorage.setItem(HORSE_SHEET_NOTE_STORE, JSON.stringify(book)); } catch (e) {}
    }
    function hsNoteKey(date, raceNum) {
      return String(date || "") + "#" + String(Number(raceNum) || 0).padStart(2, "0");
    }
    function hsRacePlace() {
      const meet = currentMeet() || {};
      const meta = String(meet.meta || "");
      const distM = meta.match(/(\d{3,4})\s*米/);
      const course = (MEETING && MEETING.courseLabel) || "";
      let track = "";
      if (/全天候/.test(meta)) track = "全天候";
      else if (/草地|谷草/.test(meta)) track = "草地";
      return {
        course: course,
        track: track,
        dist: distM ? (distM[1] + "米") : ""
      };
    }
    function hsFinishLabel(finish) {
      const s = String(finish == null ? "" : finish).trim();
      if (!s) return "—";
      if (s === "退出" || s === "WX" || s === "W") return "退出";
      return "第" + s;
    }
    function hsNoteLabel(rec) {
      if (!rec) return "";
      const place = [rec.course, rec.track].filter(Boolean).join("");
      return [rec.date, place, rec.dist, rec.jockey, hsFinishLabel(rec.finish)].filter(Boolean).join(" ");
    }
    function hsSortedNoteKeys(map) {
      return Object.keys(map || {}).sort(function (a, b) { return a < b ? 1 : a > b ? -1 : 0; });
    }
    function hsCurrentFinish(r) {
      if (!r) return "";
      if (r.scratched) return "退出";
      const n = finishOfRunner(r);
      return n == null ? "" : String(n);
    }
    function hsEnsureDemoNotes(r) {
      const name = r && r.name ? String(r.name).trim() : "";
      if (!name) return;
      const book = hsNoteLoadBook();
      if (book[name]) return;
      const jockey = splitPersonName(r.jockey) || "";
      const place = hsRacePlace();
      const ymd = meetingYmd();
      const notes = {};
      notes[hsNoteKey("2025-11-26", 3)] = {
        date: "2025-11-26",
        raceNum: 3,
        course: "沙田",
        track: "草地",
        dist: "1400米",
        jockey: jockey || "潘頓",
        finish: "4",
        text: "上年同日這場，直路先有反應，步速偏快時不宜搶前。"
      };
      notes[hsNoteKey("2024-09-23", 1)] = {
        date: "2024-09-23",
        raceNum: 1,
        course: "跑馬地",
        track: "草地",
        dist: "1650米",
        jockey: jockey || "何澤堯",
        finish: "退出",
        text: "閘前退出，沒有走勢可記。"
      };
      if (ymd && !meetingIsToday()) {
        notes[hsNoteKey(ymd, currentRace)] = {
          date: ymd,
          raceNum: Number(currentRace) || 1,
          course: place.course,
          track: place.track,
          dist: place.dist,
          jockey: jockey,
          finish: hsCurrentFinish(r),
          text: "這一場的示範筆記。過了賽日日期之後只能查看，不能再改。"
        };
      }
      book[name] = notes;
      hsNoteSaveBook(book);
    }
    function hsNoteDirty() {
      return !!(hsNoteUi && hsNoteUi.editable && hsNoteUi.view === "today" &&
        String(hsNoteUi.draft || "") !== String(hsNoteUi.baseline || ""));
    }
    function confirmLeaveHorseNote() {
      if (!hsNoteDirty()) return true;
      return window.confirm("筆記還未保存，離開會丟掉剛才改的字。");
    }
    function paintHorseNoteBox() {
      if (!hsNoteUi) return;
      const pick = document.getElementById("hsNotePick");
      const input = document.getElementById("hsNoteInput");
      const btn = document.getElementById("hsNoteSave");
      const book = hsNoteLoadBook();
      const map = (book[hsNoteUi.name] || {});
      const todayKey = hsNoteUi.todayKey;
      let keys = hsSortedNoteKeys(map);
      if (hsNoteUi.editable) keys = keys.filter(function (k) { return k !== todayKey; });
      if (pick) {
        let html = "";
        if (hsNoteUi.editable) html += '<option value="">選擇歷史筆記</option>';
        keys.forEach(function (k) {
          html += '<option value="' + esc(k) + '">' + esc(hsNoteLabel(map[k])) + "</option>";
        });
        if (!keys.length && !hsNoteUi.editable) html = '<option value="">暫無歷史筆記</option>';
        pick.innerHTML = html;
        pick.value = hsNoteUi.view === "today" ? "" : hsNoteUi.view;
        pick.disabled = !keys.length && !hsNoteUi.editable;
        pick.hidden = hsNoteUi.editable && !keys.length;
      }
      let text = "";
      let readonly = true;
      if (hsNoteUi.view === "today") {
        text = hsNoteUi.draft || "";
        readonly = !hsNoteUi.editable;
      } else if (map[hsNoteUi.view]) {
        text = map[hsNoteUi.view].text || "";
        readonly = true;
      }
      if (input) {
        input.value = text;
        input.readOnly = readonly;
      }
      if (btn) {
        const showBack = hsNoteUi.editable && hsNoteUi.view !== "today";
        const showSave = hsNoteUi.editable && hsNoteUi.view === "today";
        btn.hidden = !(showBack || showSave);
        btn.textContent = showBack ? "回到今賽" : "保存";
        btn.setAttribute("data-hs-note", showBack ? "back" : "save");
      }
    }
    function onHorseNotePick(key) {
      if (!hsNoteUi) return;
      if (!key) {
        hsNoteUi.view = "today";
      } else {
        hsNoteUi.view = key;
      }
      paintHorseNoteBox();
    }
    function saveHorseSheetNote() {
      if (!hsNoteUi || !hsNoteUi.editable || hsNoteUi.view !== "today") return;
      if (!meetingIsToday()) return;
      const input = document.getElementById("hsNoteInput");
      const text = input ? String(input.value || "") : String(hsNoteUi.draft || "");
      const book = hsNoteLoadBook();
      if (!book[hsNoteUi.name]) book[hsNoteUi.name] = {};
      book[hsNoteUi.name][hsNoteUi.todayKey] = Object.assign({}, hsNoteUi.todayMeta, { text: text });
      hsNoteSaveBook(book);
      hsNoteUi.draft = text;
      hsNoteUi.baseline = text;
      const btn = document.getElementById("hsNoteSave");
      if (btn) {
        const prev = btn.textContent;
        btn.textContent = "已保存";
        window.setTimeout(function () {
          if (btn && hsNoteUi && hsNoteUi.view === "today") btn.textContent = prev === "已保存" ? "保存" : "保存";
        }, 800);
      }
    }
    function backHorseSheetNote() {
      if (!hsNoteUi) return;
      hsNoteUi.view = "today";
      paintHorseNoteBox();
    }
    function bindHorseSheetNoteEvents() {
      if (!el.sheet || el.sheet.dataset.noteBound) return;
      el.sheet.dataset.noteBound = "1";
      el.sheet.addEventListener("input", function (ev) {
        if (!hsNoteUi || !ev.target || ev.target.id !== "hsNoteInput") return;
        if (hsNoteUi.view === "today" && hsNoteUi.editable) hsNoteUi.draft = ev.target.value;
      });
      el.sheet.addEventListener("change", function (ev) {
        if (!ev.target || ev.target.id !== "hsNotePick") return;
        onHorseNotePick(ev.target.value);
      });
      el.sheet.addEventListener("click", function (ev) {
        const btn = ev.target && ev.target.closest ? ev.target.closest("[data-hs-note]") : null;
        if (!btn) return;
        ev.preventDefault();
        const act = btn.getAttribute("data-hs-note");
        if (act === "save") saveHorseSheetNote();
        if (act === "back") backHorseSheetNote();
      });
    }
    function hsNum(v, water) {
      const n = numOrNull(v);
      if (n == null) return "—";
      if (water) return esc(fmtWater(n));
      const rounded = Math.round(n * 10) / 10;
      return esc(Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1));
    }
    function horseOddsRange(current, no, kind) {
      const base = numOrNull(current);
      if (base == null) return { now: null, night: null, hi: null, lo: null };
      const raceNum = Number(currentRace) || 1;
      const vals = [base];
      const step = kind === "place" ? 0.45 : 1.1;
      for (let i = 1; i < 8; i++) {
        const jitter = ((Number(no) * 5 + raceNum * 3 + i * 7) % 5) - 1;
        vals.push(Math.max(1.1, Math.round((base + i * step + jitter * 0.3) * 10) / 10));
      }
      const night = vals[vals.length - 1];
      vals[3] = Math.round((night + (kind === "place" ? 1.8 : 3.2)) * 10) / 10;
      let hi = vals[0];
      let lo = vals[0];
      vals.forEach(function (n) {
        if (n > hi) hi = n;
        if (n < lo) lo = n;
      });
      return { now: base, night: night, hi: hi, lo: lo };
    }
    function horseWaterRange(r, field, sampleKey) {
      const now = r ? numOrNull(r[field]) : null;
      const vals = [];
      let night = null;
      if (!r || r.scratched) return { now: null, night: null, hi: null, lo: null };
      const nightIdx = Math.min(6, WATER_HOUR_COLS - 1);
      for (let i = 0; i < WATER_HOUR_COLS; i++) {
        const s = waterHourSample(r, i);
        const n = s ? numOrNull(s[sampleKey]) : null;
        if (n == null) continue;
        vals.push(n);
        if (i === nightIdx) night = n;
      }
      if (night == null && vals.length) night = vals[vals.length - 1];
      if (now != null) vals.push(now);
      if (!vals.length) return { now: null, night: null, hi: null, lo: null };
      let hi = vals[0];
      let lo = vals[0];
      vals.forEach(function (n) {
        if (n > hi) hi = n;
        if (n < lo) lo = n;
      });
      return { now: now, night: night, hi: hi, lo: lo };
    }
    function hsRangeHtml(range, water) {
      return '<span class="hs-mrange">' +
        '<span class="hi">最高 ' + hsNum(range.hi, water) + "</span>" +
        '<span class="lo">最低 ' + hsNum(range.lo, water) + "</span>" +
        "</span>";
    }
    function hsMetricHtml(label, range, water, tick, fresh, flow) {
      const second = flow == null
        ? '<div class="hs-movn">隔夜 ' + hsNum(range.night, water) + "</div>"
        : '<div class="hs-mflow">流量 ' + esc(fmtFlow(flow)) + "</div>";
      return '<div class="hs-mmetric">' +
        '<div class="hs-mnow"><i>' + label + "</i><b>" + hsNum(range.now, water) + oddsTickHtml(tick, !!fresh) + "</b></div>" +
        second +
        "</div>";
    }
    function hsMarketRow(r, kind) {
      const win = kind === "win";
      const odds = horseOddsRange(win ? r.win : r.place, r.no, kind);
      const water = horseWaterRange(r, win ? "winWater" : "placeWater", win ? "winW" : "plaW");
      return '<div class="hs-mrow">' +
        '<span class="hs-mlab">' + (win ? "獨贏" : "位置") + "</span>" +
        hsMetricHtml("賠率", odds, false, win ? r.winTick : r.placeTick, win ? r._winTickFresh : r._placeTickFresh, null) +
        hsRangeHtml(odds, false) +
        '<span class="hs-msplit" aria-hidden="true"></span>' +
        hsMetricHtml("水位", water, true, win ? r.winWaterTick : r.placeWaterTick, win ? r._winWaterTickFresh : r._placeWaterTickFresh, win ? r.winFlow : r.placeFlow) +
        hsRangeHtml(water, true) +
        "</div>";
    }
    function hsPaceRow(r) {
      return '<div class="hs-pace">' +
        '<div class="hs-pace-side">' +
          '<span class="v hs-age">' + esc(fmt(r.age)) + "</span>" +
          '<span class="v hs-layoff">' + esc(fmtLayoff(r.layoff)) + "</span>" +
        "</div>" +
        cellForm6(r) +
      "</div>";
    }
    function hsCmpCell(label, value) {
      return '<div><span class="k">' + esc(label) + '</span><span class="v">' + esc(value) + "</span></div>";
    }

    function sheetItem(label, value, wide) {
      const empty = value == null || value === "" || value === "—";
      return '<div class="item' + (wide ? " wide" : "") + '"><span class="k">' + esc(label) +
        '</span><span class="v' + (empty ? " muted" : "") + '">' + esc(empty ? "—" : value) + "</span></div>";
    }
    function closeHorseSheet() {
      if (!el.sheet || el.sheet.hasAttribute("hidden")) return true;
      if (!confirmLeaveHorseNote()) return false;
      el.sheet.setAttribute("hidden", "");
      el.sheet.setAttribute("aria-hidden", "true");
      hsNoteUi = null;
      return true;
    }
    function paintHorseMarks(r) {
      if (!el.sheetMarks) return;
      if (!r) { el.sheetMarks.innerHTML = ""; return; }
      const mark = getRowMark(r.no);
      const flagCls = mark === 1 ? " is-1" : mark === 2 ? " is-2" : "";
      const ord = getTipNoteOrder(r.no);
      const tipOn = ord != null;
      const full = !tipOn && tipNoteList().length >= TIP_NOTE_MAX;
      el.sheetMarks.innerHTML =
        '<button type="button" class="hs-flag' + flagCls + '" data-hs-flag="1" aria-label="' +
          (mark === 1 ? "燕尾黃" : mark === 2 ? "燕尾綠" : "燕尾") + '">' + HS_FLAG_SVG + "</button>" +
        '<button type="button" class="hs-tip' + (tipOn ? " is-on" : "") + '" data-hs-tip="1"' +
          (full ? " disabled" : "") + ' aria-label="' + (tipOn ? "取消心水標記" : (full ? "心水標記已滿" : "心水標記")) + '" aria-pressed="' + (tipOn ? "true" : "false") + '">' +
          '<span class="hs-tip-words"><span>心水</span><span>標記</span></span>' +
          '<span class="hs-tip-frac" aria-hidden="true"><span class="n">' + (tipOn ? ord : "–") + '</span><span class="bar"></span><span class="d">' + TIP_NOTE_MAX + "</span></span>" +
          '<span class="hs-tip-tick" aria-hidden="true">✓</span></button>';
    }
