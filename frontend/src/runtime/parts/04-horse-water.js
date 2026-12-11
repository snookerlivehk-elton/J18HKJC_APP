    function openHorseSheet(no) {
      if (el.sheet && !el.sheet.hasAttribute("hidden")) {
        if (hsNoteUi && String(hsNoteUi.no) === String(no)) return;
        if (!confirmLeaveHorseNote()) return;
      }
      if (closeAllBoardOverlays("horseSheet") === false) return;
      const r = currentRunners().find(function (x) { return Number(x.no) === Number(no); });
      if (!r || !el.sheet) return;
      const j = splitNameAllow(r.jockey);
      const jName = splitPersonName(r.jockey) || "—";
      const tName = splitPersonName(r.trainer) || (r.trainer ? String(r.trainer) : "—");
      el.sheetNo.textContent = String(r.no);
      el.sheetName.textContent = r.name || "";
      paintHorseMarks(r);
      if (r.silk) {
        el.sheetSilk.style.backgroundImage = "url('" + silkProxyUrl(r.silk).replace(/'/g, "%27") + "')";
        el.sheetSilk.className = "horse-sheet-silk";
      } else {
        el.sheetSilk.style.backgroundImage = "";
        el.sheetSilk.className = "horse-sheet-silk " + silkClass(r.no);
      }
      const st = jtCollabCoreStats(r);
      const places = st.wins + st.seconds + st.thirds;
      const rateDelta = fmtDelta(r.rtgDelta);
      const place = hsRacePlace();
      const ymd = meetingYmd();
      const editable = meetingIsToday() && !r.scratched;
      hsEnsureDemoNotes(r);
      const book = hsNoteLoadBook();
      const name = String(r.name || "").trim();
      const map = book[name] || {};
      const todayKey = hsNoteKey(ymd, currentRace);
      const todayRec = map[todayKey] || {};
      hsNoteUi = {
        no: r.no,
        name: name,
        editable: editable,
        todayKey: todayKey,
        todayMeta: {
          date: ymd,
          raceNum: Number(currentRace) || 1,
          course: place.course,
          track: place.track,
          dist: place.dist,
          jockey: jName === "—" ? "" : jName,
          finish: hsCurrentFinish(r)
        },
        draft: todayRec.text || "",
        baseline: todayRec.text || "",
        view: editable ? "today" : (map[todayKey] ? todayKey : (hsSortedNoteKeys(map)[0] || "today"))
      };
      const oddsBlock = r.scratched
        ? '<section class="hs-block"><h3>賠率與水位</h3><p class="hs-note-hint">已退出</p></section>'
        : '<section class="hs-block hs-market" aria-label="賠率與水位">' +
            hsMarketRow(r, "win") +
            hsMarketRow(r, "place") +
          "</section>";
      const review = synthReviewOf(r);
      el.sheetBody.innerHTML =
        oddsBlock +
        '<section class="hs-block" aria-label="預計跑法與近績">' +
          '<div class="hs-mini">' +
            '<div><span class="k">預計跑法</span>' + cellRunStyle(r.runStyle) + "</div>" +
            '<div><span class="k">最佳時間</span><span class="v">' + esc(fmt(r.bestTime)) + "</span></div>" +
          "</div>" +
          '<div class="hs-pace-head">' +
            '<div class="hs-pace-side">' +
              '<span class="k">年齡</span>' +
              '<span class="k mid">久休復出</span>' +
            "</div>" +
            '<span class="k">近六賽績與班次升降</span>' +
          "</div>" +
          hsPaceRow(r) +
          '<div class="hs-people">' +
            '<div class="hs-person"><span class="k">騎師</span><span class="v">' + esc(j.delta ? (jName + "（" + j.delta + "）") : jName) + "</span></div>" +
            '<div class="hs-person"><span class="k">練馬師</span><span class="v">' + esc(tName) + "</span></div>" +
          "</div>" +
          '<div class="hs-collab">' +
            "<span>合作 <b>" + st.runs + "</b></span>" +
            "<span>勝出 <b>" + st.wins + "</b></span>" +
            "<span>入位 <b>" + places + "</b></span>" +
            "<span>勝出率 <b>" + st.winPct + "%</b></span>" +
            "<span>位置率 <b>" + st.placePct + "%</b></span>" +
          "</div>" +
        "</section>" +
        '<section class="hs-block" aria-label="對比"><div class="hs-cmp">' +
          hsCmpCell("歷季出賽", fmtCareer(r.career)) +
          hsCmpCell("生涯入圍", (function () {
            const left = fmtPlaceInLeft(r);
            let pct = r.placeInPct != null ? r.placeInPct : r.gatePct;
            return left + "｜" + fmtPctCell(pct);
          })()) +
          hsCmpCell("評分", fmt(r.rating) + (rateDelta ? "（" + rateDelta + "）" : "")) +
          hsCmpCell("同程", fmtRecordTriple(r.sameDist)) +
          hsCmpCell("同班賽", fmtRecordTriple(r.sameClass)) +
          hsCmpCell("同場同程", fmtRecordTriple(r.sameCourseDist)) +
        "</div></section>" +
        '<section class="hs-block"><h3>綜合評述</h3><p class="hs-review">' + esc(review || "—") + "</p></section>" +
        '<section class="hs-block" id="hsNoteBlock"><h3>筆記</h3>' +
          (editable ? "" : '<p class="hs-note-hint">此賽日已過，筆記只可查看</p>') +
          '<select class="hs-note-pick" id="hsNotePick" aria-label="歷史筆記"></select>' +
          '<textarea class="hs-note-input" id="hsNoteInput" aria-label="馬匹筆記"></textarea>' +
          '<button type="button" class="hs-note-btn" id="hsNoteSave" data-hs-note="save">保存</button>' +
        "</section>";
      bindHorseSheetNoteEvents();
      paintHorseNoteBox();
      el.sheet.removeAttribute("hidden");
      el.sheet.setAttribute("aria-hidden", "false");
      if (el.sheetClose) el.sheetClose.focus();
    }
    function isWaterSheetOpen() {
      return !!(el.waterSheet && !el.waterSheet.hasAttribute("hidden"));
    }
    function syncWaterSheetTop() {
      if (!el.waterSheet || !el.boardShell) return;
      if (el.board && !document.documentElement.classList.contains("is-desk")) el.board.scrollTop = 0;
      const shellRect = el.boardShell.getBoundingClientRect();
      const pin = document.getElementById("insightPin");
      let topPx = 0;
      if (pin) {
        /* insight／膠囊不 zoom：以其底邊＝馬匹列表頂。勿用 #boardMain.getBoundingClientRect().top，
           CSS zoom 放大後該值會偏高，導致水位殼上移遮住綜合指數膠囊。 */
        topPx = Math.round(pin.getBoundingClientRect().bottom - shellRect.top);
      } else if (el.boardMain) {
        /* 回退：累加 offsetTop（layout 座標，不受 zoom 視覺縮放干擾） */
        let y = 0;
        let n = el.boardMain;
        while (n && n !== el.boardShell) {
          y += n.offsetTop;
          n = n.parentElement;
        }
        topPx = Math.round(y);
      }
      el.waterSheet.style.top = Math.max(0, topPx) + "px";
    }
    /* 水位彈窗時段：近→遠（左新右舊），箭頭相對右側更早時段比較 */
    const WATER_HOUR_COLS = 8;
    function parseMeetHour(meet) {
      const t = meet && (meet.time || meet.meta);
      const m = String(t || "").match(/(\d{1,2})\s*:\s*(\d{2})/);
      if (!m) return 14;
      return Math.max(0, Math.min(23, Number(m[1])));
    }
    function waterHourLabels(count) {
      const n = Math.max(1, Number(count) || WATER_HOUR_COLS);
      const base = parseMeetHour(currentMeet());
      const out = [];
      /* i=0 最左＝最近整點；往右每列更早一小時 */
      for (let i = 0; i < n; i++) {
        const h = (base - i + 24) % 24;
        out.push((h < 10 ? "0" : "") + h + ":00");
      }
      return out;
    }
    function clampInt(v, lo, hi) {
      const n = Math.round(Number(v));
      if (!Number.isFinite(n)) return lo;
      return Math.max(lo, Math.min(hi, n));
    }
    /* hourAgo：距開跑整點幾小時前；0＝最近。演示：越早水位略高、流量略低 */
    function waterHourSample(r, hourAgo) {
      if (!r || r.scratched) {
        return { winW: null, winF: null, plaW: null, plaF: null, wpW: null, wpF: null };
      }
      const no = Number(r.no) || 0;
      const raceNum = Number(currentRace) || 1;
      const hourIdx = Math.max(0, Number(hourAgo) || 0);
      const jitter = ((no * 3 + raceNum * 5 + hourIdx * 7) % 5) - 2;
      const winW0 = numOrNull(r.winWater);
      const plaW0 = numOrNull(r.placeWater);
      const wpW0 = numOrNull(r.wpWater);
      const winF0 = numOrNull(r.winFlow);
      const plaF0 = numOrNull(r.placeFlow);
      const wpF0 = numOrNull(r.wpFlow);
      const winW = winW0 == null ? null : clampInt(winW0 + hourIdx * 1.2 + jitter, 40, 99);
      const plaW = plaW0 == null ? null : clampInt(plaW0 + hourIdx * 1.0 + (jitter % 3), 35, 99);
      /* WP 時序抖動僅作占位；真實值日後由 API 提供 */
      const wpW = wpW0 == null ? null : clampInt(wpW0 + hourIdx * 1.1 + ((jitter + 1) % 3), 30, 99);
      const winF = winF0 == null ? null : clampInt(winF0 - hourIdx + ((no + hourIdx) % 3), 0, 40);
      const plaF = plaF0 == null ? null : clampInt(plaF0 - Math.max(0, hourIdx - 1) + ((no * 2 + hourIdx) % 3), 0, 40);
      const wpF = wpF0 == null ? null : clampInt(wpF0 - Math.max(0, hourIdx - 1) + ((no + hourIdx * 2) % 3), 0, 40);
      return { winW: winW, winF: winF, plaW: plaW, plaF: plaF, wpW: wpW, wpF: wpF };
    }
    /* 本時段 vs 更早時段（右鄰）：升＝綠↖，降＝紅↙。例：14:00=87、13:00=90 → 87 下紅↙ */
    function waterTrendDir(cur, earlier) {
      const a = numOrNull(cur);
      const b = numOrNull(earlier);
      if (a == null || b == null || a === b) return "";
      return a > b ? "up" : "down";
    }
    function waterTrendArrowHtml(dir) {
      if (dir !== "up" && dir !== "down") {
        return '<span class="wh-arr none" aria-hidden="true">↖</span>';
      }
      const label = dir === "up" ? "高於更早時段（升）" : "低於更早時段（降）";
      const ch = dir === "up" ? "↖" : "↙";
      return '<span class="wh-arr ' + dir + '" title="' + label + '" aria-hidden="true">' + ch + "</span>";
    }
    /* showArrow：水位箭頭在數字前；流量不顯示箭頭 */
    function waterMetricHtml(cls, val, fmtFn, earlierVal, showArrow) {
      const empty = val == null;
      const numHtml =
        '<span class="' + cls + (empty ? " muted" : "") + '">' +
          esc(empty ? "—" : fmtFn(val)) +
        "</span>";
      if (!showArrow) {
        return '<span class="wh-metric no-arr">' + numHtml + "</span>";
      }
      return (
        '<span class="wh-metric">' +
          waterTrendArrowHtml(waterTrendDir(val, earlierVal)) +
          numHtml +
        "</span>"
      );
    }
    function waterHourCellHtml(sample, earlier, colIdx) {
      const e = earlier || {};
      const colAttr = ' data-wh-col="' + esc(String(colIdx)) + '"';
      const empty =
        !sample ||
        (sample.winW == null && sample.plaW == null && sample.wpW == null &&
         sample.winF == null && sample.plaF == null && sample.wpF == null);
      if (empty) {
        return (
          '<div class="whour"' + colAttr + ' role="button" tabindex="0">' +
            '<div class="wh-line win">' +
              waterMetricHtml("wv", null, fmtWater, null, true) +
              waterMetricHtml("fv", null, fmtFlow, null, false) +
            "</div>" +
            '<div class="wh-line pla">' +
              waterMetricHtml("wv", null, fmtWater, null, true) +
              waterMetricHtml("fv", null, fmtFlow, null, false) +
            "</div>" +
            '<div class="wh-line wp">' +
              waterMetricHtml("wv", null, fmtWater, null, true) +
              waterMetricHtml("fv", null, fmtFlow, null, false) +
            "</div>" +
          "</div>"
        );
      }
      return (
        '<div class="whour"' + colAttr + ' role="button" tabindex="0">' +
          '<div class="wh-line win">' +
            waterMetricHtml("wv", sample.winW, fmtWater, e.winW, true) +
            waterMetricHtml("fv", sample.winF, fmtFlow, e.winF, false) +
          "</div>" +
          '<div class="wh-line pla">' +
            waterMetricHtml("wv", sample.plaW, fmtWater, e.plaW, true) +
            waterMetricHtml("fv", sample.plaF, fmtFlow, e.plaF, false) +
          "</div>" +
          '<div class="wh-line wp">' +
            waterMetricHtml("wv", sample.wpW, fmtWater, e.wpW, true) +
            waterMetricHtml("fv", sample.wpF, fmtFlow, e.wpF, false) +
          "</div>" +
        "</div>"
      );
    }
    /* 水位表十字焦點：{ no, col }；滑動不清除，點其他格切換 */
    let waterCrossFocus = null;
    function clearWaterCrossFocus() {
      const board = el.waterSheetBody && el.waterSheetBody.querySelector(".water-board");
      if (!board) return;
      board.querySelectorAll(".is-wh-cross-row").forEach(function (n) {
        n.classList.remove("is-wh-cross-row");
      });
      board.querySelectorAll(".is-wh-cross-col, .is-wh-cross-cell").forEach(function (n) {
        n.classList.remove("is-wh-cross-col");
        n.classList.remove("is-wh-cross-cell");
      });
    }
    function applyWaterCrossFocus() {
      clearWaterCrossFocus();
      if (!waterCrossFocus) return;
      const board = el.waterSheetBody && el.waterSheetBody.querySelector(".water-board");
      if (!board) return;
      const no = String(waterCrossFocus.no);
      const col = Number(waterCrossFocus.col);
      if (!Number.isFinite(col)) {
        waterCrossFocus = null;
        return;
      }
      const row = board.querySelector('.water-row[data-no="' + no.replace(/"/g, "") + '"]');
      if (!row) {
        waterCrossFocus = null;
        return;
      }
      row.classList.add("is-wh-cross-row");
      board.querySelectorAll('.whour[data-wh-col="' + col + '"]').forEach(function (cell) {
        cell.classList.add("is-wh-cross-col");
      });
      const hit = row.querySelector('.whour[data-wh-col="' + col + '"]');
      if (hit) hit.classList.add("is-wh-cross-cell");
    }
    function setWaterCrossFocus(no, col) {
      waterCrossFocus = { no: String(no), col: Number(col) };
      applyWaterCrossFocus();
    }
    function clearWaterCrossFocusState() {
      waterCrossFocus = null;
      clearWaterCrossFocus();
    }
    function bindWaterCrossFocus() {
      const body = el.waterSheetBody;
      if (!body || body.dataset.crossBound === "1") return;
      body.dataset.crossBound = "1";
      let tapMoved = false;
      body.addEventListener("touchstart", function () { tapMoved = false; }, { passive: true });
      body.addEventListener("touchmove", function () { tapMoved = true; }, { passive: true });
      function activateFrom(cell) {
        if (!cell) return;
        const row = cell.closest(".water-row[data-no]");
        if (!row || row.classList.contains("head")) return;
        const no = row.getAttribute("data-no");
        const col = cell.getAttribute("data-wh-col");
        if (no == null || col == null) return;
        /* 再點同一格：取消十字高亮 */
        if (
          waterCrossFocus &&
          String(waterCrossFocus.no) === String(no) &&
          Number(waterCrossFocus.col) === Number(col)
        ) {
          clearWaterCrossFocusState();
          return;
        }
        setWaterCrossFocus(no, col);
      }
      body.addEventListener("click", function (ev) {
        if (tapMoved) return;
        const cell = ev.target && ev.target.closest
          ? ev.target.closest(".water-row:not(.head) .whour[data-wh-col]")
          : null;
        if (!cell || !body.contains(cell)) return;
        activateFrom(cell);
      });
      body.addEventListener("keydown", function (ev) {
        if (ev.key !== "Enter" && ev.key !== " ") return;
        const cell = ev.target && ev.target.closest
          ? ev.target.closest(".water-row:not(.head) .whour[data-wh-col]")
          : null;
        if (!cell || !body.contains(cell)) return;
        ev.preventDefault();
        activateFrom(cell);
      });
    }
    function fillWaterSheet() {
      if (!el.waterSheetBody) return;
      const hours = waterHourLabels(WATER_HOUR_COLS);
      const rows = currentRunners().slice().sort(function (a, b) {
        return (Number(a.no) || 0) - (Number(b.no) || 0);
      });
      const head =
        '<div class="water-row head">' +
          '<div class="water-lock">' +
            '<div class="water-pin"><span class="pin-lab">馬號／馬名</span></div>' +
            '<div class="wp-odds"><span class="pin-lab">賠率</span></div>' +
          "</div>" +
          hours.map(function (lab, hi) {
            return '<div class="whour" data-wh-col="' + hi + '">' + esc(lab) + "</div>";
          }).join("") +
        "</div>";
      const hot = bestOdds();
      const body = rows.map(function (r, i) {
        const alt = i % 2 ? " alt" : "";
        const scratch = r.scratched ? " scratched" : "";
        const winHot = !r.scratched && r.win === hot.minW ? " hot" : "";
        const plaHot = !r.scratched && r.place === hot.minP ? " hot" : "";
        const jFull = (splitNameAllow(r.jockey).name || r.jockey || "—");
        const tFull = (r.trainer != null && String(r.trainer).trim() !== "") ? String(r.trainer).trim() : "—";
        const jShow = shortWaterJtName(jFull);
        const tShow = shortWaterJtName(tFull);
        const lock =
          '<div class="water-lock">' +
            '<div class="water-pin">' +
              '<div class="wp-stack">' +
                '<div class="wp-id">' +
                  '<span class="hno"><span>' + esc(r.no) + "</span></span>" +
                  '<span class="wp-jt-col">' +
                    '<span class="wp-jname" title="' + esc(jFull) + '">' + esc(jShow) + "</span>" +
                    '<span class="wp-tname" title="' + esc(tFull) + '">' + esc(tShow) + "</span>" +
                  "</span>" +
                "</div>" +
                '<span class="nm" title="' + esc(r.name) + '">' + esc(r.name) + "</span>" +
              "</div>" +
            "</div>" +
            '<div class="wp-odds">' +
              oddsLineHtml("win", r.scratched ? null : r.win, "win", winHot, r.winTick, r._winTickFresh) +
              oddsLineHtml("pla", r.scratched ? null : r.place, "place", plaHot, r.placeTick, r._placeTickFresh) +
              /* 第三行無獨立 WP 賠率，固定標「WP+」對齊時段列下 WP 行 */
              '<span class="wp"><span class="od-n">WP+</span></span>' +
            "</div>" +
          "</div>";
        /* 左＝最近（hourAgo 0），右＝更早；與右鄰更早時段比升降 */
        const samples = hours.map(function (_lab, hi) {
          return waterHourSample(r, hi);
        });
        const hourCells = samples.map(function (sample, hi) {
          const earlier = hi + 1 < samples.length ? samples[hi + 1] : null;
          return waterHourCellHtml(sample, earlier, hi);
        }).join("");
        return '<div class="water-row' + alt + scratch + '" data-no="' + esc(r.no) + '">' + lock + hourCells + "</div>";
      }).join("");
      el.waterSheetBody.innerHTML = '<div class="water-board">' + head + body + "</div>";
      bindWaterCrossFocus();
      applyWaterCrossFocus();
    }
    function closeWaterSheet() {
      if (!el.waterSheet || el.waterSheet.hasAttribute("hidden")) return;
      el.waterSheet.setAttribute("hidden", "");
      el.waterSheet.setAttribute("aria-hidden", "true");
      if (el.boardShell) el.boardShell.classList.remove("is-water-open");
    }
    function openWaterSheet() {
      if (!el.waterSheet) return;
      if (closeAllBoardOverlays("waterSheet") === false) return;
      if (el.board && !document.documentElement.classList.contains("is-desk")) el.board.scrollTop = 0;
      if (el.boardShell) el.boardShell.classList.add("is-water-open");
      fillWaterSheet();
      el.waterSheet.removeAttribute("hidden");
      el.waterSheet.setAttribute("aria-hidden", "false");
      syncWaterSheetTop();
      /* overflow 鎖定後再量一次，避免頂邊差 1–2px */
      requestAnimationFrame(function () {
        syncWaterSheetTop();
        requestAnimationFrame(syncWaterSheetTop);
      });
      if (el.waterSheetClose) el.waterSheetClose.focus();
    }
    function bindHorseSheetOpens() {
      document.querySelectorAll("#board .hrow:not(.head) .cell.pin-id[data-no]").forEach(function (cell) {
        cell.addEventListener("click", function () {
          openHorseSheet(cell.getAttribute("data-no"));
        });
        cell.addEventListener("keydown", function (ev) {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            openHorseSheet(cell.getAttribute("data-no"));
          }
        });
      });
    }
    function bindWaterSheetOpens() {
      document.querySelectorAll('#board .hrow:not(.head) .cell[data-open="water"]').forEach(function (cell) {
        cell.addEventListener("click", function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          openWaterSheet();
        });
        cell.addEventListener("keydown", function (ev) {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            openWaterSheet();
          }
        });
      });
    }

    /* 連贏示意：由獨贏／位置合成三角矩陣；日後可換成真實 QIN／QPL 盤 */
    let qinMode = "qin"; /* qin=正Q；qpl=連贏位置 */
    function qinPairKey(a, b) {
      return a < b ? a + "-" + b : b + "-" + a;
    }
    function synthQinOdds(wa, wb) {
      const a = numOrNull(wa), b = numOrNull(wb);
      if (a == null || b == null) return null;
      let v = a * b * 0.26;
      if (v >= 999) return 999;
      if (v >= 100) return Math.round(v);
      if (v >= 20) return Math.round(v * 2) / 2;
      return Math.round(v * 10) / 10;
    }
    function synthQplOdds(pa, pb) {
      const a = numOrNull(pa), b = numOrNull(pb);
      if (a == null || b == null) return null;
      let v = a * b * 0.62;
      if (v >= 999) return 999;
      if (v >= 100) return Math.round(v);
      if (v >= 20) return Math.round(v * 2) / 2;
      return Math.round(v * 10) / 10;
    }
    function fmtQinOdds(v) {
      const n = numOrNull(v);
      if (n == null) return "—";
      if (n >= 100) return String(Math.round(n));
      if (Number.isInteger(n)) return String(n);
      return n.toFixed(1);
    }
    function synthQinIndex(odds) {
      const n = numOrNull(odds);
      if (n == null) return null;
      const raw = 98 - Math.log10(Math.max(n, 1.05)) * 14;
      return Math.max(70, Math.min(92, Math.round(raw)));
    }
    function qinDropClass(a, b, raceNum, mode) {
      const seed = (mode || qinMode) === "qpl" ? 7 : 0;
      const s = (a * 17 + b * 31 + (raceNum + seed) * 13) % 23;
      if (s === 0) return "drop50";
      if (s === 1 || s === 2) return "drop20";
      return "";
    }
    function qinIndexClass(idx) {
      const n = numOrNull(idx);
      if (n == null) return "";
      if (n >= 89) return "idx-b";
      if (n >= 87) return "idx-g";
      if (n >= 85) return "idx-r";
      return "";
    }
