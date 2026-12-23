    function openFamousTipsSheet() {
      const overlay = document.getElementById("famousTipsOverlay");
      if (!overlay) return;
      if (closeAllBoardOverlays("famousTipsOverlay") === false) return;
      famousAggHelpOpen = false;
      famousTipsRace = Number(currentRace) || famousTipsRaceNum();
      fillFamousTipsSheet();
      syncFamousTipsOverlayTop();
      overlay.removeAttribute("hidden");
      overlay.setAttribute("aria-hidden", "false");
      requestAnimationFrame(function () {
        syncFamousTipsLayout();
        requestAnimationFrame(syncFamousTipsSheetHeight);
      });
    }
    function bindFamousTipsSheet() {
      const overlay = document.getElementById("famousTipsOverlay");
      const sheet = document.getElementById("famousTipsSheet");
      const body = document.getElementById("famousTipsBody");
      const closeBtn = document.getElementById("famousTipsClose");
      const famousBtn = document.getElementById("navFamousBtn");
      if (closeBtn) {
        closeBtn.addEventListener("click", function (ev) {
          ev.preventDefault();
          closeFamousTipsSheet();
        });
      }
      if (famousBtn) {
        famousBtn.addEventListener("click", function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          const menuBtn = document.getElementById("navMenuBtn");
          const menu = document.getElementById("navMenu");
          if (menuBtn) menuBtn.setAttribute("aria-expanded", "false");
          if (menu) menu.setAttribute("hidden", "");
          openFamousTipsSheet();
        });
      }
      if (overlay) {
        overlay.addEventListener("click", function (ev) {
          if (ev.target === overlay) closeFamousTipsSheet();
        });
      }
      if (sheet) sheet.addEventListener("click", function (ev) { ev.stopPropagation(); });
      if (body && body.dataset.ftBound !== "1") {
        body.dataset.ftBound = "1";
        body.addEventListener("click", function (ev) {
          const helpBtn = ev.target && ev.target.closest ? ev.target.closest('[data-ft-act="help"]') : null;
          if (helpBtn && body.contains(helpBtn)) {
            ev.preventDefault();
            famousAggHelpOpen = !famousAggHelpOpen;
            const help = document.getElementById("famousAggHelp");
            if (help) {
              if (famousAggHelpOpen) help.removeAttribute("hidden");
              else help.setAttribute("hidden", "");
            }
            helpBtn.setAttribute("aria-expanded", famousAggHelpOpen ? "true" : "false");
            requestAnimationFrame(function () {
              syncFamousTipsSheetHeight();
              requestAnimationFrame(syncFamousTipsSheetHeight);
            });
            return;
          }
          const favBtn = ev.target && ev.target.closest ? ev.target.closest("[data-ft-fav]") : null;
          if (favBtn && body.contains(favBtn)) {
            ev.preventDefault();
            ev.stopPropagation();
            toggleFamousTipsterFav(favBtn.getAttribute("data-ft-fav"));
            fillFamousTipsSheet();
            requestAnimationFrame(syncFamousTipsSheetHeight);
            return;
          }
          const raceBtn = ev.target && ev.target.closest ? ev.target.closest("[data-ft-race]") : null;
          if (raceBtn && body.contains(raceBtn)) {
            ev.preventDefault();
            const next = Number(raceBtn.getAttribute("data-ft-race"));
            if (!Number.isFinite(next) || next === famousTipsRaceNum()) return;
            famousTipsRace = next;
            fillFamousTipsSheet();
            requestAnimationFrame(syncFamousTipsSheetHeight);
          }
        });
      }
      document.addEventListener("keydown", function (ev) {
        if (ev.key !== "Escape") return;
        const ov = document.getElementById("famousTipsOverlay");
        if (ov && !ov.hasAttribute("hidden")) closeFamousTipsSheet();
      });
      function syncFamousLayoutIfOpen() {
        const ov = document.getElementById("famousTipsOverlay");
        if (ov && !ov.hasAttribute("hidden")) syncFamousTipsLayout();
      }
      window.addEventListener("resize", syncFamousLayoutIfOpen);
      const boardWrap = document.getElementById("board");
      if (boardWrap) boardWrap.addEventListener("scroll", syncFamousLayoutIfOpen, { passive: true });
    }
    bindFamousTipsSheet();

    /* 綜合評述：上「評述：」黑一行＋下「筆記：」紅一行；彈層評述無標籤，筆記為場次綠左右滑動膠囊 */
    const SYNTH_REVIEW_DEMO =
      "在第五班1200米全天候跑道賽事中表現穩定，模型勝率達22.56%，預測排名第一，顯示其競爭力不俗。" +
      "然而，從外檔11起步可能增加比賽難度，且近績顯示其起步後居後列，直路時才略為追前，顯示其需要較長距離發揮。";
    const HORSE_NOTE_DEMO = "這匹馬上一仗發力基本在後期";
    function synthReviewOf(r) {
      if (!r || r.scratched) return "";
      if (r.synthReview != null) return String(r.synthReview).trim();
      if (r.review != null) return String(r.review).trim();
      /* 演示：未顯式清空時給默認評述；r.synthReview === "" 則留空標籤 */
      if (r._synthReviewEmpty) return "";
      const name = r.name ? String(r.name) : "該駒";
      return name + SYNTH_REVIEW_DEMO;
    }
    function horseNoteLatestRaw(r) {
      if (!r || r.scratched) return "";
      if (r.horseNote != null) return String(r.horseNote).trim();
      if (r.personalNote != null) return String(r.personalNote).trim();
      if (r.tipMemo != null) return String(r.tipMemo).trim();
      return "";
    }
    function formatHorseNoteDate(raw) {
      const s = raw == null ? "" : String(raw).trim();
      if (!s) return "";
      const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (m) {
        const dd = ("0" + m[3]).slice(-2);
        const mm = ("0" + m[2]).slice(-2);
        return dd + "/" + mm + "/" + m[1];
      }
      const m2 = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (m2) {
        return ("0" + m2[1]).slice(-2) + "/" + ("0" + m2[2]).slice(-2) + "/" + m2[3];
      }
      return s;
    }
    function horseNoteHistoryOf(r) {
      if (!r || r.scratched) return [];
      const raw = r.horseNoteHistory != null ? r.horseNoteHistory
        : (r.personalNotes != null ? r.personalNotes : r.noteHistory);
      if (Array.isArray(raw) && raw.length) {
        return raw.map(function (it, idx) {
          if (it == null) return null;
          if (typeof it === "string") {
            const t = String(it).trim();
            return t ? {
              id: "n" + idx,
              date: "",
              text: t,
              finish: "",
              jockey: "",
              dist: "",
              course: ""
            } : null;
          }
          const text = it.text != null ? String(it.text).trim()
            : (it.note != null ? String(it.note).trim() : (it.body != null ? String(it.body).trim() : ""));
          if (!text) return null;
          const date = it.date != null ? String(it.date).trim()
            : (it.at != null ? String(it.at).trim() : (it.time != null ? String(it.time).trim() : ""));
          const finish = it.finish != null ? String(it.finish).trim()
            : (it.place != null ? String(it.place).trim() : (it.pos != null ? String(it.pos).trim() : ""));
          const jockey = it.jockey != null ? String(it.jockey).trim() : "";
          const dist = it.dist != null ? String(it.dist).trim()
            : (it.distance != null ? String(it.distance).trim() : "");
          const course = it.course != null ? String(it.course).trim()
            : (it.venue != null ? String(it.venue).trim() : (it.track != null ? String(it.track).trim() : ""));
          return {
            id: it.id != null ? String(it.id) : ("n" + idx),
            date: date,
            text: text,
            finish: finish,
            jockey: jockey,
            dist: dist,
            course: course
          };
        }).filter(Boolean);
      }
      const one = horseNoteLatestRaw(r);
      return one ? [{ id: "n0", date: "", text: one, finish: "", jockey: "", dist: "", course: "" }] : [];
    }
    function horseNoteCountOf(r) {
      if (!r || r.scratched) return 0;
      if (r.horseNoteCount != null && Number.isFinite(Number(r.horseNoteCount))) {
        return Math.max(0, Math.floor(Number(r.horseNoteCount)));
      }
      return horseNoteHistoryOf(r).length;
    }
    function horseNoteOf(r) {
      if (!r || r.scratched) return "";
      const latest = horseNoteLatestRaw(r);
      if (latest) return latest;
      const hist = horseNoteHistoryOf(r);
      return hist.length ? hist[0].text : "";
    }
    function cellSynthReview(r) {
      if (!r || r.scratched) {
        return '<span class="synth-review-cell"><span class="sr-line sr-review">—</span></span>';
      }
      const review = synthReviewOf(r);
      const note = horseNoteOf(r);
      return '<span class="synth-review-cell">' +
        '<span class="sr-line sr-review">評述：' + esc(review) + "</span>" +
        '<span class="sr-line sr-note">筆記：' + esc(note) + "</span>" +
        "</span>";
    }
    /* 演示：若干馬有個人筆記歷史；個別馬清空評述以示「評述：」留空 */
    function ensureHorseNoteDemo() {
      if (!MEETING || !Array.isArray(MEETING.races)) return;
      const noteSpecs = [
        {
          num: 1, no: 3,
          note: HORSE_NOTE_DEMO,
          history: [
            { date: "2026-09-23", text: HORSE_NOTE_DEMO, finish: "2", jockey: "霍宏聲", dist: "1650米", course: "跑馬地" },
            { date: "2026-08-17", text: "中後段加速尚可，宜避快步場", finish: "5", jockey: "潘頓", dist: "1200米", course: "沙田" },
            { date: "2026-07-01", text: "初出未盡全力，後續值得跟進", finish: "8", jockey: "何澤堯", dist: "1400米", course: "沙田" }
          ]
        },
        {
          num: 1, no: 11,
          note: HORSE_NOTE_DEMO,
          history: [
            { date: "2026-09-23", text: HORSE_NOTE_DEMO, finish: "1", jockey: "潘頓", dist: "1650米", course: "跑馬地" },
            { date: "2026-09-03", text: "外檔起步後居後，直路才略追", finish: "4", jockey: "潘頓", dist: "1200米", course: "沙田" }
          ]
        },
        {
          num: 2, no: 4,
          note: "近走穩定，宜留意水位變化",
          history: [
            { date: "2026-09-23", text: "近走穩定，宜留意水位變化", finish: "3", jockey: "艾兆禮", dist: "1200米", course: "跑馬地" },
            { date: "2026-08-20", text: "谷草短途表現不俗", finish: "2", jockey: "艾兆禮", dist: "1000米", course: "跑馬地" },
            { date: "2026-07-13", text: "首次上陣節奏偏慢", finish: "6", jockey: "田泰安", dist: "1200米", course: "沙田" },
            { date: "2026-06-08", text: "試閘反應理想", finish: "—", jockey: "田泰安", dist: "1000米", course: "沙田" }
          ]
        },
        {
          num: 5, no: 5,
          note: HORSE_NOTE_DEMO,
          history: [
            { date: "2026-09-23", text: HORSE_NOTE_DEMO, finish: "1", jockey: "周俊樂", dist: "1650米", course: "跑馬地" }
          ]
        }
      ];
      noteSpecs.forEach(function (sp) {
        const race = MEETING.races.find(function (r) { return Number(r.num) === sp.num; });
        if (!race || !Array.isArray(race.runners)) return;
        const row = race.runners.find(function (r) { return r && Number(r.no) === sp.no; });
        if (!row || row.scratched) return;
        row.horseNote = sp.note;
        row.horseNoteHistory = sp.history.slice();
        row.horseNoteCount = sp.history.length;
      });
      const emptyReview = MEETING.races.find(function (r) { return Number(r.num) === 1; });
      if (emptyReview && Array.isArray(emptyReview.runners)) {
        const row2 = emptyReview.runners.find(function (r) { return r && Number(r.no) === 2; });
        if (row2) {
          row2.synthReview = "";
          row2._synthReviewEmpty = true;
        }
      }
    }
    ensureHorseNoteDemo();
    function gearPrevOf(r) {
      if (!r) return "";
      const v = r.gearPrev != null ? r.gearPrev : (r.prevGear != null ? r.prevGear : r.lastGear);
      const s = v == null ? "" : String(v).trim();
      return s === "—" ? "" : s;
    }
    function gearNowOf(r) {
      if (!r) return "";
      const s = r.gear == null ? "" : String(r.gear).trim();
      return s === "—" ? "" : s;
    }
    function cellGear(r) {
      if (!r || r.scratched) return '<span class="v">—</span>';
      const prev = gearPrevOf(r);
      const now = gearNowOf(r);
      if (!prev && !now) return '<span class="v">—</span>';
      if (!prev) return '<span class="v">' + esc(now) + "</span>";
      return '<span class="v gear-chg">' +
        '<span class="gear-prev">前：' + esc(prev) + "</span>" +
        '<span class="gear-now">' + esc(now || "—") + "</span>" +
        "</span>";
    }
    let synthReviewSheetNo = null;
    let synthNoteSide = "write"; /* write | hist */
    let synthNoteDraft = "";
    let synthNoteBaseline = ""; /* 已保存基準；與 draft 不同則視為未保存新內容 */
    let synthNoteExpandedId = null;
    function syncSynthReviewOverlayTop() {
      syncBoardOverlayTop("synthReviewOverlay");
    }
    function getSynthNoteDraftLive() {
      const ta = document.getElementById("srNoteInput");
      return ta ? String(ta.value) : String(synthNoteDraft || "");
    }
    function isSynthNoteDirty() {
      return getSynthNoteDraftLive() !== String(synthNoteBaseline || "");
    }
    function horseNoteMetaParts(it) {
      const parts = [];
      const d = formatHorseNoteDate(it && it.date);
      if (d) parts.push(d);
      if (it && it.finish) {
        const f = String(it.finish);
        parts.push(/^\d+$/.test(f) ? ("第" + f + "名") : f);
      }
      if (it && it.jockey) parts.push(it.jockey);
      if (it && it.dist) parts.push(it.dist);
      if (it && it.course) parts.push(it.course);
      return parts;
    }
    function renderHorseNoteHistHtml(hist) {
      if (!hist.length) {
        return '<div class="sr-note-hist-empty">暫無歷史筆記</div>';
      }
      return hist.map(function (it) {
        const open = synthNoteExpandedId != null && String(synthNoteExpandedId) === String(it.id);
        const parts = horseNoteMetaParts(it);
        const metaHtml = parts.length
          ? parts.map(function (p, i) {
              return (i ? '<span class="sep" aria-hidden="true">·</span>' : "") +
                "<span>" + esc(p) + "</span>";
            }).join("")
          : "<span>歷史筆記</span>";
        return '<div class="sr-note-hist-row' + (open ? " is-open" : "") + '" data-note-id="' + esc(it.id) + '">' +
          '<button type="button" class="sr-note-hist-sum" data-note-id="' + esc(it.id) + '"' +
            ' aria-expanded="' + (open ? "true" : "false") + '">' +
            '<div class="sr-note-hist-meta">' + metaHtml + "</div>" +
          "</button>" +
          '<div class="sr-note-hist-detail"' + (open ? "" : " hidden") + '>' +
            '<div class="sr-note-hist-detail-box" aria-readonly="true">' + esc(it.text) + "</div>" +
          "</div>" +
        "</div>";
      }).join("");
    }
    function renderHorseNoteWriteHtml(draft) {
      return '<textarea class="sr-note-input" id="srNoteInput" rows="5"' +
        ' placeholder="輸入本場賽馬筆記…">' + esc(draft || "") + "</textarea>" +
        '<div class="sr-note-actions">' +
          '<button type="button" class="sr-note-btn is-save" data-note-act="save">保存</button>' +
        "</div>";
    }
    function renderSynthNotePanelHtml(side, row) {
      if (side === "hist") {
        return '<div class="sr-note-hist" id="srNoteHist" aria-label="歷史筆記列表">' +
          renderHorseNoteHistHtml(horseNoteHistoryOf(row)) + "</div>";
      }
      return renderHorseNoteWriteHtml(synthNoteDraft);
    }
    function syncSynthNoteCapUi(side, count) {
      const body = document.getElementById("synthReviewBody");
      if (!body) return;
      const cap = body.querySelector(".sr-note-cap");
      if (!cap) return;
      const s = side === "hist" ? "hist" : "write";
      cap.setAttribute("data-side", s);
      const writeBtn = cap.querySelector('button.sr-note-cap-opt[data-note-side="write"]');
      const histBtn = cap.querySelector('button.sr-note-cap-opt[data-note-side="hist"]');
      if (writeBtn) {
        writeBtn.classList.toggle("is-on", s === "write");
        writeBtn.setAttribute("aria-selected", s === "write" ? "true" : "false");
      }
      if (histBtn) {
        histBtn.classList.toggle("is-on", s === "hist");
        histBtn.setAttribute("aria-selected", s === "hist" ? "true" : "false");
      }
      const countEl = cap.querySelector(".sr-note-cap-count");
      if (countEl && count != null) countEl.textContent = "（" + count + "條）";
    }
    function fillSynthNotePanelOnly() {
      const body = document.getElementById("synthReviewBody");
      const panel = body && body.querySelector(".sr-note-panel");
      if (!panel || !synthReviewSheetNo) return;
      const runners = currentRunners();
      const row = runners.find(function (r) { return r && String(r.no) === String(synthReviewSheetNo); });
      const side = synthNoteSide === "hist" ? "hist" : "write";
      panel.innerHTML = renderSynthNotePanelHtml(side, row);
      syncSynthNoteCapUi(side, horseNoteCountOf(row));
    }
    function fillSynthReviewSheet(no) {
      const body = document.getElementById("synthReviewBody");
      const title = document.getElementById("synthReviewTitle");
      const runners = currentRunners();
      const row = runners.find(function (r) { return r && String(r.no) === String(no); });
      const name = row && row.name ? String(row.name) : "";
      const review = synthReviewOf(row);
      const count = horseNoteCountOf(row);
      const side = synthNoteSide === "hist" ? "hist" : "write";
      synthReviewSheetNo = no != null && no !== "" ? String(no) : null;
      if (title) {
        title.textContent = synthReviewSheetNo
          ? ("綜合評述 · " + synthReviewSheetNo + (name ? (" " + name) : ""))
          : "綜合評述";
      }
      if (body) {
        body.innerHTML =
          '<div class="sr-sheet-block is-review">' +
            '<div class="sr-sheet-text">' + esc(review) + "</div>" +
          "</div>" +
          '<div class="sr-sheet-block is-note">' +
            '<div class="sr-note-cap" data-side="' + side + '" role="tablist" aria-label="馬匹個人筆記切換">' +
              '<span class="sr-note-cap-slider" aria-hidden="true"></span>' +
              '<button type="button" class="sr-note-cap-opt' + (side === "write" ? " is-on" : "") +
                '" data-note-side="write" role="tab" aria-selected="' + (side === "write" ? "true" : "false") + '">' +
                "為該馬匹創建個人筆記" +
              "</button>" +
              '<button type="button" class="sr-note-cap-opt' + (side === "hist" ? " is-on" : "") +
                '" data-note-side="hist" role="tab" aria-selected="' + (side === "hist" ? "true" : "false") + '">' +
                '點擊查看歷史筆記<span class="sr-note-cap-count">（' + count + "條）</span>" +
              "</button>" +
            "</div>" +
            '<div class="sr-note-panel">' + renderSynthNotePanelHtml(side, row) + "</div>" +
          "</div>";
      }
    }
    function setSynthNoteSide(side) {
      const next = side === "hist" ? "hist" : "write";
      synthNoteDraft = getSynthNoteDraftLive();
      if (synthNoteSide === next) return;
      /* 切到歷史筆記：未保存內容先自動保存 */
      if (next === "hist" && isSynthNoteDirty()) {
        saveSynthHorseNote({ silent: true, skipFill: true });
      }
      synthNoteSide = next;
      if (next === "write") synthNoteExpandedId = null;
      const body = document.getElementById("synthReviewBody");
      const cap = body && body.querySelector(".sr-note-cap");
      if (cap && synthReviewSheetNo != null) {
        /* 先改 data-side 讓滑塊動畫跑起來，再換面板內容 */
        syncSynthNoteCapUi(next, null);
        requestAnimationFrame(function () {
          fillSynthNotePanelOnly();
        });
      } else if (synthReviewSheetNo != null) {
        fillSynthReviewSheet(synthReviewSheetNo);
      }
    }
    function saveSynthHorseNote(opts) {
      const o = opts || {};
      const text = String(getSynthNoteDraftLive() || "").trim();
      if (!synthReviewSheetNo) return false;
      const runners = currentRunners();
      const row = runners.find(function (r) { return r && String(r.no) === String(synthReviewSheetNo); });
      if (!row || row.scratched) return false;
      synthNoteDraft = text;
      synthNoteBaseline = text;
      row.horseNote = text;
      if (!Array.isArray(row.horseNoteHistory)) row.horseNoteHistory = [];
      if (text) {
        const meet = currentMeet();
        const distMatch = meet && meet.meta ? String(meet.meta).match(/(\d{3,4})\s*米/) : null;
        const courseLabel = (MEETING && MEETING.courseLabel) || "";
        const course = /沙田/.test(courseLabel) ? "沙田" : (/跑馬地|谷/.test(courseLabel) ? "跑馬地" : (courseLabel || ""));
        const entry = {
          id: "n" + Date.now(),
          date: (MEETING && MEETING.date) || "",
          text: text,
          finish: row.finish != null ? String(row.finish) : "",
          jockey: row.jockey != null ? String(row.jockey) : "",
          dist: distMatch ? (distMatch[1] + "米") : "",
          course: course
        };
        row.horseNoteHistory = [entry].concat(row.horseNoteHistory.filter(function (it) {
          return !(it && String(it.text || it.note || "").trim() === text && String(it.date || "") === String(entry.date));
        }));
        row.horseNoteCount = row.horseNoteHistory.length;
      } else {
        row.horseNoteCount = horseNoteHistoryOf(row).length;
      }
      if (!o.silent) renderBoard();
      else {
        try { renderBoard(); } catch (e) {}
      }
      if (!o.skipFill && synthReviewSheetNo != null) {
        /* 保存後保持當前側，只刷新計數／面板，避免打掉滑塊動畫 */
        syncSynthNoteCapUi(synthNoteSide, horseNoteCountOf(row));
        if (synthNoteSide === "write") {
          const ta = document.getElementById("srNoteInput");
          if (ta) ta.value = synthNoteDraft;
        } else {
          fillSynthNotePanelOnly();
        }
      } else {
        syncSynthNoteCapUi(synthNoteSide, horseNoteCountOf(row));
      }
      return true;
    }
    function toggleSynthNoteExpanded(id) {
      const sid = id != null ? String(id) : "";
      if (!sid) return;
      synthNoteExpandedId = String(synthNoteExpandedId) === sid ? null : sid;
      fillSynthNotePanelOnly();
    }
    function openSynthReviewSheet(no) {
      const overlay = document.getElementById("synthReviewOverlay");
      if (!overlay) return;
      if (closeAllBoardOverlays("synthReviewOverlay") === false) return;
      synthNoteSide = "write";
      synthNoteExpandedId = null;
      const runners = currentRunners();
      const row = runners.find(function (r) { return r && String(r.no) === String(no); });
      synthNoteDraft = horseNoteOf(row) || "";
      synthNoteBaseline = synthNoteDraft;
      fillSynthReviewSheet(no);
      syncSynthReviewOverlayTop();
      overlay.removeAttribute("hidden");
      overlay.setAttribute("aria-hidden", "false");
      requestAnimationFrame(function () {
        syncSynthReviewOverlayTop();
      });
    }
    /* fromOutside：點遮罩；有未保存新內容時攔截關閉。其餘關閉路徑未保存則自動保存。 */
    function closeSynthReviewSheet(opts) {
      const o = opts || {};
      const overlay = document.getElementById("synthReviewOverlay");
      if (!overlay || overlay.hasAttribute("hidden")) return false;
      synthNoteDraft = getSynthNoteDraftLive();
      if (o.fromOutside && isSynthNoteDirty()) return false;
      if (isSynthNoteDirty()) saveSynthHorseNote({ silent: true, skipFill: true });
      overlay.setAttribute("hidden", "");
      overlay.setAttribute("aria-hidden", "true");
      synthReviewSheetNo = null;
      synthNoteSide = "write";
      synthNoteExpandedId = null;
      synthNoteDraft = "";
      synthNoteBaseline = "";
      return true;
    }
    function bindSynthReviewSheet() {
      const overlay = document.getElementById("synthReviewOverlay");
      const sheet = document.getElementById("synthReviewSheet");
      const body = document.getElementById("synthReviewBody");
      const closeBtn = document.getElementById("synthReviewClose");
      if (closeBtn) {
        closeBtn.addEventListener("click", function (ev) {
          ev.preventDefault();
          closeSynthReviewSheet({ fromOutside: false });
        });
      }
      if (overlay) {
        overlay.addEventListener("click", function (ev) {
          if (ev.target === overlay) closeSynthReviewSheet({ fromOutside: true });
        });
      }
      if (sheet) sheet.addEventListener("click", function (ev) { ev.stopPropagation(); });
      if (body && body.dataset.noteCapBound !== "1") {
        body.dataset.noteCapBound = "1";
        body.addEventListener("click", function (ev) {
          const sideBtn = ev.target && ev.target.closest ? ev.target.closest("button.sr-note-cap-opt[data-note-side]") : null;
          if (sideBtn && body.contains(sideBtn)) {
            ev.preventDefault();
            ev.stopPropagation();
            setSynthNoteSide(sideBtn.getAttribute("data-note-side"));
            return;
          }
          const actBtn = ev.target && ev.target.closest ? ev.target.closest("button.sr-note-btn[data-note-act]") : null;
          if (actBtn && body.contains(actBtn)) {
            ev.preventDefault();
            ev.stopPropagation();
            if (actBtn.getAttribute("data-note-act") === "save") saveSynthHorseNote();
            return;
          }
          const histBtn = ev.target && ev.target.closest ? ev.target.closest("button.sr-note-hist-sum[data-note-id]") : null;
          if (histBtn && body.contains(histBtn)) {
            ev.preventDefault();
            ev.stopPropagation();
            toggleSynthNoteExpanded(histBtn.getAttribute("data-note-id"));
          }
        });
        body.addEventListener("input", function (ev) {
          if (ev.target && ev.target.id === "srNoteInput") synthNoteDraft = ev.target.value;
        });
      }
      document.addEventListener("keydown", function (ev) {
        if (ev.key !== "Escape") return;
        const ov = document.getElementById("synthReviewOverlay");
        if (ov && !ov.hasAttribute("hidden")) closeSynthReviewSheet({ fromOutside: false });
      });
      window.addEventListener("resize", function () {
        const ov = document.getElementById("synthReviewOverlay");
        if (ov && !ov.hasAttribute("hidden")) syncSynthReviewOverlayTop();
      });
    }
    function bindSynthReviewOpens() {
      document.querySelectorAll('#board .hrow:not(.head) .cell[data-open="synthReview"]').forEach(function (cell) {
        cell.addEventListener("click", function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          const no = cell.getAttribute("data-synth-review-no");
          if (no != null && no !== "") openSynthReviewSheet(no);
        });
        cell.addEventListener("keydown", function (ev) {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            const no = cell.getAttribute("data-synth-review-no");
            if (no != null && no !== "") openSynthReviewSheet(no);
          }
        });
      });
    }

    /* 騎師／練馬師：同一彈窗顯示該組合歷史合作戰績（演示數據） */
    let jtCollabSheetNo = null;
    function syncJtCollabOverlayTop() {
      syncBoardOverlayTop("jtCollabOverlay");
    }
    function closeJtCollabSheet() {
      const overlay = document.getElementById("jtCollabOverlay");
      if (!overlay) return;
      overlay.setAttribute("hidden", "");
      overlay.setAttribute("aria-hidden", "true");
      jtCollabSheetNo = null;
    }
    function splitPersonName(raw) {
      const p = splitNameAllow(raw);
      const name = (p && p.name) || String(raw == null ? "" : raw).trim();
      return name && name !== "—" ? name : "";
    }
    function jtCollabCoreStats(r) {
      const jockey = splitPersonName(r && r.jockey);
      const trainer = splitPersonName(r && r.trainer);
      const no = Number(r && r.no) || 0;
      const raceNum = Number(currentRace) || 1;
      const seed = Math.abs(no * 17 + raceNum * 11 + (jockey.length * 3) + (trainer.length * 5));
      const runs = 6 + (seed % 10);
      const wins = seed % 4;
      const seconds = (seed >> 1) % 3;
      const thirds = (seed >> 2) % 3;
      const places = wins + seconds + thirds;
      const winPctNum = runs ? Number(((wins / runs) * 100).toFixed(1)) : 0;
      const placePctNum = runs ? Number(((places / runs) * 100).toFixed(1)) : 0;
      return {
        jockey: jockey,
        trainer: trainer,
        seed: seed,
        runs: runs,
        wins: wins,
        seconds: seconds,
        thirds: thirds,
        winPctNum: winPctNum,
        placePctNum: placePctNum,
        winPct: winPctNum.toFixed(1),
        placePct: placePctNum.toFixed(1)
      };
    }
    /* 本場未劃走馬中，騎練合作勝出率最高者（並列全標） */
    function jtBestCollabWinNos() {
      const out = {};
      const runners = currentRunners() || [];
      let best = null;
      const scored = [];
      runners.forEach(function (r) {
        if (!r || r.scratched) return;
        const st = jtCollabCoreStats(r);
        if (!st.jockey && !st.trainer) return;
        scored.push({ no: String(r.no), n: st.winPctNum });
        if (best == null || st.winPctNum > best) best = st.winPctNum;
      });
      if (best == null) return out;
      scored.forEach(function (s) {
        if (s.n === best) out[s.no] = true;
      });
      return out;
    }
    function jtCollabDemoOf(r) {
      const st = jtCollabCoreStats(r);
      const courses = ["沙田", "跑馬地", "沙田", "跑馬地"];
      const dists = ["1200米", "1400米", "1650米", "1000米", "1800米"];
      const hist = [];
      for (let i = 0; i < Math.min(st.runs, 6); i++) {
        const finRoll = (st.seed + i * 9) % 11;
        const finish = finRoll === 0 ? 1 : finRoll === 1 ? 2 : finRoll === 2 ? 3 : (4 + (finRoll % 7));
        const mo = ((9 - (i % 6)) + 11) % 12 + 1;
        const day = 3 + ((st.seed + i * 5) % 24);
        hist.push({
          date: "2026-" + String(mo).padStart(2, "0") + "-" + String(day).padStart(2, "0"),
          course: courses[(st.seed + i) % courses.length],
          dist: dists[(st.seed + i * 2) % dists.length],
          finish: finish
        });
      }
      return {
        jockey: st.jockey,
        trainer: st.trainer,
        main: "合作 " + st.runs + " 仗 · " + st.wins + "冠 " + st.seconds + "亞 " + st.thirds + "季",
        winRate: "勝出率 " + st.winPct + "%",
        placeRate: "位置率 " + st.placePct + "%",
        winPctNum: st.winPctNum,
        races: hist
      };
    }
    function fillJtCollabSheet(no) {
      const body = document.getElementById("jtCollabBody");
      const title = document.getElementById("jtCollabTitle");
      const runners = currentRunners();
      const row = runners.find(function (r) { return r && String(r.no) === String(no); });
      const data = jtCollabDemoOf(row);
      const horse = row && row.name ? String(row.name) : "";
      jtCollabSheetNo = no != null && no !== "" ? String(no) : null;
      if (title) {
        title.textContent = jtCollabSheetNo
          ? ("騎練合作 · " + jtCollabSheetNo + (horse ? (" " + horse) : ""))
          : "騎練合作";
      }
      if (!body) return;
      if (!data.jockey && !data.trainer) {
        body.innerHTML = '<div class="jt-collab-empty">暫無騎練資料</div>';
        return;
      }
      const pair = (data.jockey || "—") + " × " + (data.trainer || "—");
      const listHtml = data.races.length
        ? '<div class="jt-collab-list">' + data.races.map(function (it) {
            const finLab = it.finish != null ? ("第" + it.finish + "名") : "—";
            return '<div class="jt-collab-row">' +
              '<div class="jt-main">' + esc(it.date) +
                '<span class="jt-sub">' + esc(it.course) + " · " + esc(it.dist) + "</span>" +
              "</div>" +
              '<div class="jt-finish">' + esc(finLab) + "</div>" +
            "</div>";
          }).join("") + "</div>"
        : '<div class="jt-collab-empty">暫無歷史合作戰績</div>';
      body.innerHTML =
        '<div class="jt-collab-pair">' + esc(pair) + "</div>" +
        '<div class="jt-collab-summary">' +
          '<div class="jt-sum-main">' + esc(data.main) + "</div>" +
          '<div class="jt-sum-rates">' +
            '<div class="jt-sum-rate">' + esc(data.winRate) + "</div>" +
            '<div class="jt-sum-rate">' + esc(data.placeRate) + "</div>" +
          "</div>" +
        "</div>" +
        listHtml;
    }
    function openJtCollabSheet(no) {
      const overlay = document.getElementById("jtCollabOverlay");
      if (!overlay) return;
      if (closeAllBoardOverlays("jtCollabOverlay") === false) return;
      fillJtCollabSheet(no);
      syncJtCollabOverlayTop();
      overlay.removeAttribute("hidden");
      overlay.setAttribute("aria-hidden", "false");
      requestAnimationFrame(function () { syncJtCollabOverlayTop(); });
    }
    function bindJtCollabSheet() {
      const overlay = document.getElementById("jtCollabOverlay");
      const sheet = document.getElementById("jtCollabSheet");
      const closeBtn = document.getElementById("jtCollabClose");
      if (closeBtn) {
        closeBtn.addEventListener("click", function (ev) {
          ev.preventDefault();
          closeJtCollabSheet();
        });
      }
      if (overlay) {
        overlay.addEventListener("click", function (ev) {
          if (ev.target === overlay) closeJtCollabSheet();
        });
      }
      if (sheet) sheet.addEventListener("click", function (ev) { ev.stopPropagation(); });
      document.addEventListener("keydown", function (ev) {
        if (ev.key !== "Escape") return;
        const ov = document.getElementById("jtCollabOverlay");
        if (ov && !ov.hasAttribute("hidden")) closeJtCollabSheet();
      });
      window.addEventListener("resize", function () {
        const ov = document.getElementById("jtCollabOverlay");
        if (ov && !ov.hasAttribute("hidden")) syncJtCollabOverlayTop();
      });
    }
    function bindJtCollabOpens() {
      document.querySelectorAll('#board .hrow:not(.head) .cell[data-open="jtCollab"]').forEach(function (cell) {
        cell.addEventListener("click", function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          const no = cell.getAttribute("data-jt-no");
          if (no != null && no !== "") openJtCollabSheet(no);
        });
        cell.addEventListener("keydown", function (ev) {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            const no = cell.getAttribute("data-jt-no");
            if (no != null && no !== "") openJtCollabSheet(no);
          }
        });
      });
    }
    bindJtCollabSheet();

    /* 速勢走位圖：點預計跑法列 → 水位同款全幅殼展示馬會 RaceMap */
    const SPEEDMAP_CMS = "https://consvc.hkjc.com/-/media/Sites/JCRW/SpeedPro/current/sg_race_";
    const speedMapCache = Object.create(null);
    let speedMapReqToken = 0;
    function isSpeedMapSheetOpen() {
      const sheet = document.getElementById("speedMapSheet");
      return !!(sheet && !sheet.hasAttribute("hidden"));
    }
    function syncSpeedMapSheetTop() {
      /* 與水位彈窗同錨：insight／膠囊底邊＝列表頂（layout 座標，不受 zoom 干擾） */
      const sheet = document.getElementById("speedMapSheet");
      if (!sheet || !el.boardShell) return;
      if (el.board) el.board.scrollTop = 0;
      const shellRect = el.boardShell.getBoundingClientRect();
      const pin = document.getElementById("insightPin");
      let topPx = 0;
      if (pin) {
        topPx = Math.round(pin.getBoundingClientRect().bottom - shellRect.top);
      } else if (el.boardMain) {
        let y = 0;
        let n = el.boardMain;
        while (n && n !== el.boardShell) {
          y += n.offsetTop;
          n = n.parentElement;
        }
        topPx = Math.round(y);
      }
      sheet.style.top = Math.max(0, topPx) + "px";
    }
    function closeSpeedMapSheet() {
      const sheet = document.getElementById("speedMapSheet");
      if (!sheet || sheet.hasAttribute("hidden")) return;
      sheet.setAttribute("hidden", "");
      sheet.setAttribute("aria-hidden", "true");
      if (el.boardShell) el.boardShell.classList.remove("is-speed-map-open");
    }
    function mountSpeedMapInto(body, raceNo, data, emptyMsg) {
      if (!body) return;
      if (!data || !data.map) {
        body.innerHTML =
          '<div class="speed-map-error">' + esc(emptyMsg || "此場暫無走位圖") + "</div>";
        return;
      }
      body.innerHTML = "";
      body.scrollLeft = 0;
      body.scrollTop = 0;
      const img = document.createElement("img");
      img.src = data.map;
      img.alt = "第" + raceNo + "場速勢走位圖";
      img.decoding = "async";
      /* 載入後按可視寬再鎖一倍半以上，確保可左右滑 */
      img.onload = function () {
        if (body.id === "boardSpeedMapBody" && document.documentElement.classList.contains("is-desk")) {
          img.style.width = "100%";
          img.style.maxWidth = "100%";
          return;
        }
        const avail = Math.max(body.clientWidth || 0, 200);
        const target = Math.round(avail * 1.8);
        if (img.offsetWidth < target - 2) img.style.width = target + "px";
      };
      body.appendChild(img);
    }
    function renderSpeedMapLoading(raceNo) {
      const body = document.getElementById("speedMapBody");
      if (body) body.innerHTML = '<div class="speed-map-loading">正在載入全場跑位圖…</div>';
    }
    function renderSpeedMapError(raceNo, msg) {
      const body = document.getElementById("speedMapBody");
      if (body) {
        body.innerHTML =
          '<div class="speed-map-error">' + esc(msg || "暫未能載入走位圖") + "</div>";
      }
    }
    function renderSpeedMapImage(raceNo, data) {
      mountSpeedMapInto(document.getElementById("speedMapBody"), raceNo, data, "此場暫無走位圖");
    }
    let boardSpeedMapReqToken = 0;
    function renderBoardSpeedMapHtml() {
      return (
        '<section class="board-speed-map" id="boardSpeedMap" aria-label="速勢走位圖">' +
          '<div class="board-speed-map-head">速勢走位圖</div>' +
          '<div class="board-speed-map-body" id="boardSpeedMapBody">' +
            '<div class="speed-map-loading">正在載入全場跑位圖…</div>' +
          "</div>" +
        "</section>"
      );
    }
    function fillBoardSpeedMap() {
      const body = document.getElementById("boardSpeedMapBody");
      if (!body) return;
      const raceNo = Number(currentRace) || 1;
      const token = ++boardSpeedMapReqToken;
      body.innerHTML = '<div class="speed-map-loading">正在載入全場跑位圖…</div>';
      fetchSpeedMap(raceNo).then(function (data) {
        if (token !== boardSpeedMapReqToken) return;
        if (!document.getElementById("boardSpeedMapBody")) return;
        mountSpeedMapInto(body, raceNo, data, "此場暫無走位圖");
      }).catch(function () {
        if (token !== boardSpeedMapReqToken) return;
        if (!document.getElementById("boardSpeedMapBody")) return;
        body.innerHTML =
          '<div class="speed-map-error">暫未能載入走位圖，請稍後再試</div>';
      });
    }
    function fetchSpeedMap(raceNo) {
      const key = String(raceNo);
      if (speedMapCache[key]) return Promise.resolve(speedMapCache[key]);
      return fetch(SPEEDMAP_CMS + raceNo, {
        method: "GET",
        headers: { Accept: "application/json,text/plain,*/*" },
        credentials: "omit",
        cache: "default"
      }).then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      }).then(function (payload) {
        const block = (payload && (payload["zh-hk"] || payload["en-us"])) || null;
        const map = block && block.RaceMap ? String(block.RaceMap) : "";
        const info = (block && (block.RaceInfoChi || block.RaceInfoEng)) || {};
        if (!map || map.indexOf("data:image") !== 0) throw new Error("no RaceMap");
        const packed = { map: map, info: info };
        speedMapCache[key] = packed;
        return packed;
      });
    }
    function openSpeedMapSheet() {
      const sheet = document.getElementById("speedMapSheet");
      if (!sheet) return;
      if (closeAllBoardOverlays("speedMapSheet") === false) return;
      const raceNo = Number(currentRace) || 1;
      const token = ++speedMapReqToken;
      renderSpeedMapLoading(raceNo);
      if (el.boardShell) el.boardShell.classList.add("is-speed-map-open");
      sheet.removeAttribute("hidden");
      sheet.setAttribute("aria-hidden", "false");
      syncSpeedMapSheetTop();
      requestAnimationFrame(function () {
        syncSpeedMapSheetTop();
        requestAnimationFrame(syncSpeedMapSheetTop);
      });
      fetchSpeedMap(raceNo).then(function (data) {
        if (token !== speedMapReqToken) return;
        renderSpeedMapImage(raceNo, data);
        syncSpeedMapSheetTop();
      }).catch(function () {
        if (token !== speedMapReqToken) return;
        renderSpeedMapError(raceNo, "暫未能載入走位圖，請稍後再試");
      });
    }
    function bindSpeedMapSheet() {
      const sheet = document.getElementById("speedMapSheet");
      const closeBtn = document.getElementById("speedMapClose");
      if (closeBtn) {
        closeBtn.addEventListener("click", function (ev) {
          ev.preventDefault();
          closeSpeedMapSheet();
        });
      }
      if (sheet) sheet.addEventListener("click", function (ev) { ev.stopPropagation(); });
      window.addEventListener("resize", function () {
        if (isSpeedMapSheetOpen()) syncSpeedMapSheetTop();
      });
    }
    function bindSpeedMapOpens() {
      document.querySelectorAll('#board .hrow:not(.head) .cell[data-open="speedMap"]').forEach(function (cell) {
        cell.addEventListener("click", function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          openSpeedMapSheet();
        });
        cell.addEventListener("keydown", function (ev) {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            openSpeedMapSheet();
          }
        });
      });
    }
    bindSpeedMapSheet();
    function cycleRowMark(no) {
      const k = rowMarkKey(no);
      const next = ((rowMarks[k] || 0) + 1) % 3;
      if (next === 0) delete rowMarks[k];
      else rowMarks[k] = next;
      return next;
    }
    const HS_FLAG_SVG =
      '<svg viewBox="0 0 12 22" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
        '<path fill="currentColor" d="M2 .6h8v17.2L6 13.4 2 17.8V.6z"/>' +
      "</svg>";
    const ROW_FLAG_SVG =
      '<svg viewBox="0 0 12 14" aria-hidden="true" focusable="false">' +
        /* 書籤／燕尾旗：頂平、底中凹三角缺口 */
        '<path fill="currentColor" d="M2 1h8v9.2L6 7.4 2 10.2V1z"/>' +
      "</svg>";
    function renderRowFlag(no, mark) {
      const m = mark === 1 || mark === 2 ? mark : 0;
      const lab = m === 1 ? "黃標，再點改綠標" : m === 2 ? "綠標，再點取消" : "標記此馬";
      return (
        '<button type="button" class="row-flag" data-no="' + esc(no) +
          '" data-mark="' + m + '" aria-pressed="' + (m ? "true" : "false") +
          '" aria-label="' + lab + '">' + ROW_FLAG_SVG + "</button>"
      );
    }

    /* 測試用：追加第 20 場（20 匹），點場次「20」可預覽連贏橫滑 */
    function ensureQinDemo20Race() {
      if (!MEETING || !Array.isArray(MEETING.races)) return;
      if (MEETING.races.some(function (r) { return r.num === 20; })) return;
      const base = MEETING.races[0] || { runners: [] };
      const srcList = base.runners || [];
      const runners = [];
      for (let i = 1; i <= QIN_MAX_N; i++) {
        const src = srcList[(i - 1) % Math.max(srcList.length, 1)] || {};
        runners.push({
          no: i,
          name: i <= srcList.length && src.name ? src.name : ("演示馬" + i),
          draw: i,
          form6: src.form6 || "—",
          jockey: src.jockey || "—",
          trainer: src.trainer || "—",
          age: src.age || 4,
          rating: src.rating || 40,
          rtgDelta: src.rtgDelta || "0",
          hw: src.hw || 126,
          bodyWt: src.bodyWt || 1100,
          gear: src.gear || "",
          career: src.career || "—",
          recent: src.recent || "—",
          rail: src.rail || "C",
          dam: src.dam || "—",
          sire: src.sire || "—",
          damsire: src.damsire || "—",
          owner: src.owner || "演示",
          prize: src.prize || "0",
          silk: src.silk || "",
          scratched: false,
          win: Math.max(2.4, Math.round((2.6 + i * 1.05 + (i % 5) * 0.35) * 10) / 10),
          place: Math.max(1.2, Math.round((1.15 + i * 0.22) * 10) / 10)
        });
      }
      MEETING.races.push({
        num: 20,
        name: "二十駒演示",
        time: "—",
        meta: "演示場　20 匹連贏矩陣（測試用，矩陣右滑可看 13–20）",
        runners: runners,
        demo: true
      });
    }
    ensureQinDemo20Race();

    /* 測試用：第 9 場補足 14 匹，方便預覽 14 格連贏視口 */
    function ensureRace9Has14Runners() {
      if (!MEETING || !Array.isArray(MEETING.races)) return;
      const race = MEETING.races.find(function (r) { return r.num === 9; });
      if (!race || !Array.isArray(race.runners)) return;
      const target = QIN_FIT_N;
      if (race.runners.length >= target) return;
      const srcList = race.runners.slice();
      let nextNo = 0;
      race.runners.forEach(function (r) {
        const n = Number(r && r.no);
        if (Number.isFinite(n) && n > nextNo) nextNo = n;
      });
      while (race.runners.length < target) {
        nextNo += 1;
        const i = race.runners.length;
        const src = srcList[i % Math.max(srcList.length, 1)] || {};
        race.runners.push({
          no: nextNo,
          name: "演示馬" + nextNo,
          draw: nextNo,
          form6: src.form6 || "—",
          jockey: src.jockey || "—",
          trainer: src.trainer || "—",
          age: src.age || 4,
          rating: src.rating || 40,
          rtgDelta: src.rtgDelta || "0",
          hw: src.hw || 126,
          bodyWt: src.bodyWt || 1100,
          gear: src.gear || "",
          career: src.career || "—",
          recent: src.recent || "—",
          rail: src.rail || "C",
          dam: src.dam || "—",
          sire: src.sire || "—",
          damsire: src.damsire || "—",
          owner: src.owner || "演示",
          prize: src.prize || "0",
          silk: src.silk || "",
          scratched: false,
          win: Math.max(2.4, Math.round((2.8 + nextNo * 0.95 + (nextNo % 4) * 0.3) * 10) / 10),
          place: Math.max(1.2, Math.round((1.2 + nextNo * 0.18) * 10) / 10),
          demo: true
        });
      }
      race.meta = (race.meta || race.name || "第9場") + "　（演示補足 14 匹）";
      race.demoPad14 = true;
    }
    ensureRace9Has14Runners();

    /* 測試用：第 8 場改為 8 匹，預覽少駒連贏矩陣鋪滿效果 */
    function ensureRace8Has8Runners() {
      if (!MEETING || !Array.isArray(MEETING.races)) return;
      const race = MEETING.races.find(function (r) { return r.num === 8; });
      if (!race || !Array.isArray(race.runners)) return;
      const target = 8;
      const sorted = race.runners.slice().sort(function (a, b) {
        return (Number(a && a.no) || 0) - (Number(b && b.no) || 0);
      });
      if (sorted.length > target) {
        race.runners = sorted.slice(0, target);
      } else if (sorted.length < target) {
        const srcList = sorted.slice();
        let nextNo = 0;
        sorted.forEach(function (r) {
          const n = Number(r && r.no);
          if (Number.isFinite(n) && n > nextNo) nextNo = n;
        });
        while (sorted.length < target) {
          nextNo += 1;
          const i = sorted.length;
          const src = srcList[i % Math.max(srcList.length, 1)] || {};
          sorted.push({
            no: nextNo,
            name: "演示馬" + nextNo,
            draw: nextNo,
            form6: src.form6 || "—",
            jockey: src.jockey || "—",
            trainer: src.trainer || "—",
            age: src.age || 4,
            rating: src.rating || 40,
            rtgDelta: src.rtgDelta || "0",
            hw: src.hw || 126,
            bodyWt: src.bodyWt || 1100,
            gear: src.gear || "",
            career: src.career || "—",
            recent: src.recent || "—",
            rail: src.rail || "C",
            dam: src.dam || "—",
            sire: src.sire || "—",
            damsire: src.damsire || "—",
            owner: src.owner || "演示",
            prize: src.prize || "0",
            silk: src.silk || "",
            scratched: false,
            win: Math.max(2.4, Math.round((2.8 + nextNo * 0.95 + (nextNo % 4) * 0.3) * 10) / 10),
            place: Math.max(1.2, Math.round((1.2 + nextNo * 0.18) * 10) / 10),
            demo: true
          });
        }
        race.runners = sorted;
      } else {
        race.runners = sorted;
      }
      race.meta = (race.meta || race.name || "第8場") + "　（演示 8 匹）";
      race.demoTrim8 = true;
    }
    ensureRace8Has8Runners();

    /* 測試用：第 7 場改為 6 匹，預覽更少駒連贏矩陣鋪滿效果 */
    function ensureRace7Has6Runners() {
      if (!MEETING || !Array.isArray(MEETING.races)) return;
      const race = MEETING.races.find(function (r) { return r.num === 7; });
      if (!race || !Array.isArray(race.runners)) return;
      const target = 6;
      const sorted = race.runners.slice().sort(function (a, b) {
        return (Number(a && a.no) || 0) - (Number(b && b.no) || 0);
      });
      if (sorted.length > target) {
        race.runners = sorted.slice(0, target);
      } else if (sorted.length < target) {
        const srcList = sorted.slice();
        let nextNo = 0;
        sorted.forEach(function (r) {
          const n = Number(r && r.no);
          if (Number.isFinite(n) && n > nextNo) nextNo = n;
        });
        while (sorted.length < target) {
          nextNo += 1;
          const i = sorted.length;
          const src = srcList[i % Math.max(srcList.length, 1)] || {};
          sorted.push({
            no: nextNo,
            name: "演示馬" + nextNo,
            draw: nextNo,
            form6: src.form6 || "—",
            jockey: src.jockey || "—",
            trainer: src.trainer || "—",
            age: src.age || 4,
            rating: src.rating || 40,
            rtgDelta: src.rtgDelta || "0",
            hw: src.hw || 126,
            bodyWt: src.bodyWt || 1100,
            gear: src.gear || "",
            career: src.career || "—",
            recent: src.recent || "—",
            rail: src.rail || "C",
            dam: src.dam || "—",
            sire: src.sire || "—",
            damsire: src.damsire || "—",
            owner: src.owner || "演示",
            prize: src.prize || "0",
            silk: src.silk || "",
            scratched: false,
            win: Math.max(2.4, Math.round((2.8 + nextNo * 0.95 + (nextNo % 4) * 0.3) * 10) / 10),
            place: Math.max(1.2, Math.round((1.2 + nextNo * 0.18) * 10) / 10),
            demo: true
          });
        }
        race.runners = sorted;
      } else {
        race.runners = sorted;
      }
      race.meta = (race.meta || race.name || "第7場") + "　（演示 6 匹）";
      race.demoTrim6 = true;
    }
    ensureRace7Has6Runners();

    /* 測試用：第 6 場改為 10 匹，且 7 號退出，預覽退出駒對連贏矩陣影響 */
    function ensureRace6Has10WithScratch7() {
      if (!MEETING || !Array.isArray(MEETING.races)) return;
      const race = MEETING.races.find(function (r) { return r.num === 6; });
      if (!race || !Array.isArray(race.runners)) return;
      const target = 10;
      const sorted = race.runners.slice().sort(function (a, b) {
        return (Number(a && a.no) || 0) - (Number(b && b.no) || 0);
      });
      if (sorted.length > target) {
        race.runners = sorted.slice(0, target);
      } else if (sorted.length < target) {
        const srcList = sorted.slice();
        let nextNo = 0;
        sorted.forEach(function (r) {
          const n = Number(r && r.no);
          if (Number.isFinite(n) && n > nextNo) nextNo = n;
        });
        while (sorted.length < target) {
          nextNo += 1;
          const i = sorted.length;
          const src = srcList[i % Math.max(srcList.length, 1)] || {};
          sorted.push({
            no: nextNo,
            name: "演示馬" + nextNo,
            draw: nextNo,
            form6: src.form6 || "—",
            jockey: src.jockey || "—",
            trainer: src.trainer || "—",
            age: src.age || 4,
            rating: src.rating || 40,
            rtgDelta: src.rtgDelta || "0",
            hw: src.hw || 126,
            bodyWt: src.bodyWt || 1100,
            gear: src.gear || "",
            career: src.career || "—",
            recent: src.recent || "—",
            rail: src.rail || "C",
            dam: src.dam || "—",
            sire: src.sire || "—",
            damsire: src.damsire || "—",
            owner: src.owner || "演示",
            prize: src.prize || "0",
            silk: src.silk || "",
            scratched: false,
            win: Math.max(2.4, Math.round((2.8 + nextNo * 0.95 + (nextNo % 4) * 0.3) * 10) / 10),
            place: Math.max(1.2, Math.round((1.2 + nextNo * 0.18) * 10) / 10),
            demo: true
          });
        }
        race.runners = sorted;
      } else {
        race.runners = sorted;
      }
      let has7 = false;
      race.runners.forEach(function (r) {
        if (Number(r.no) !== 7) return;
        has7 = true;
        r.scratched = true;
        r.win = null;
        r.place = null;
      });
      if (!has7 && race.runners.length) {
        const r = race.runners[Math.min(6, race.runners.length - 1)];
        r.no = 7;
        r.scratched = true;
        r.win = null;
        r.place = null;
      }
      race.meta = (race.meta || race.name || "第6場") + "　（演示 10 匹，7號退出）";
      race.demoTrim10Scratch7 = true;
    }
    ensureRace6Has10WithScratch7();

    /* 演示：為部分馬補負磅超磅加減，方便對照「有加減」顯示（騎師讓磅仍由 jockey 括號推導） */
    function ensureHwDeltaDemo() {
      if (!MEETING || !Array.isArray(MEETING.races)) return;
      MEETING.races.forEach(function (race) {
        if (!race || !Array.isArray(race.runners)) return;
        race.runners.forEach(function (r, idx) {
          if (!r || r.hwDelta != null || r.overWt != null) return;
          if (splitNameAllow(r.jockey).allow) return;
          /* 隔幾匹示意超磅 +1／+2 */
          if (idx % 5 === 1) r.hwDelta = "+1";
          else if (idx % 7 === 3) r.hwDelta = "+2";
        });
      });
    }
    ensureHwDeltaDemo();

    /* 演示：入圍數｜%（例 16/32｜50%）— 入圍次數／出賽次數｜入圍率 */
    function ensurePlaceInDemo() {
      if (!MEETING || !Array.isArray(MEETING.races)) return;
      MEETING.races.forEach(function (race) {
        if (!race || !Array.isArray(race.runners)) return;
        const raceNum = Number(race.num) || 1;
        race.runners.forEach(function (r) {
          if (!r) return;
          if (r.scratched) {
            if (r.placeInN == null) r.placeInN = null;
            if (r.placeInTotal == null) r.placeInTotal = null;
            if (r.placeInPct == null) r.placeInPct = null;
            return;
          }
          if (r.placeInN != null && r.placeInTotal != null) {
            if (r.placeInPct == null && Number(r.placeInTotal) > 0) {
              r.placeInPct = Math.round((Number(r.placeInN) / Number(r.placeInTotal)) * 100);
            }
            return;
          }
          const no = Number(r.no) || 0;
          /* 出賽 6～36；入圍率約 20%～70% */
          const total = 6 + ((no * 5 + raceNum * 7) % 31);
          const rate = 20 + ((no * 11 + raceNum * 3) % 51);
          let n = Math.round(total * rate / 100);
          if (n < 0) n = 0;
          if (n > total) n = total;
          r.placeInN = n;
          r.placeInTotal = total;
          r.placeInPct = total ? Math.round((n / total) * 100) : 0;
        });
        /* 範例錨點：第1場 1號 → 16/32｜50% */
        if (raceNum === 1) {
          race.runners.forEach(function (r) {
            if (!r || Number(r.no) !== 1 || r.scratched) return;
            r.placeInN = 16;
            r.placeInTotal = 32;
            r.placeInPct = 50;
          });
        }
      });
    }
    ensurePlaceInDemo();

    /* 演示：同班賽／同場同程／同程 — 出賽（冠-亞-季），例 23（6-4-5） */
    function ensureSameTrackDemo() {
      if (!MEETING || !Array.isArray(MEETING.races)) return;
      const keys = ["sameClass", "sameCourseDist", "sameDist"];
      MEETING.races.forEach(function (race) {
        if (!race || !Array.isArray(race.runners)) return;
        const raceNum = Number(race.num) || 1;
        race.runners.forEach(function (r) {
          if (!r) return;
          if (r.scratched) {
            keys.forEach(function (k) {
              if (r[k] == null) r[k] = null;
            });
            return;
          }
          const no = Number(r.no) || 0;
          keys.forEach(function (key, ki) {
            if (r[key] != null && r[key] !== "") return;
            const seed = no * (13 + ki * 5) + raceNum * (7 + ki * 3) + ki * 17;
            const runs = 2 + (seed % 29); /* 2～30 */
            let first = seed % (Math.floor(runs / 2) + 1);
            let second = (seed * 3) % (Math.floor(runs / 3) + 1);
            let third = (seed * 5) % (Math.floor(runs / 4) + 1);
            if (first + second + third > runs) {
              third = Math.max(0, runs - first - second);
            }
            r[key] = { runs: runs, first: first, second: second, third: third };
          });
        });
        /* 範例錨點：第1場 1號同班賽 → 23（6-4-5） */
        if (raceNum === 1) {
          race.runners.forEach(function (r) {
            if (!r || Number(r.no) !== 1 || r.scratched) return;
            r.sameClass = { runs: 23, first: 6, second: 4, third: 5 };
          });
        }
      });
    }
    ensureSameTrackDemo();

    /* 演示：久休復出＝是／否；上仗水位＝獨贏上、位置下（例 82／78） */
    function ensureLayoffLastOddsDemo() {
      if (!MEETING || !Array.isArray(MEETING.races)) return;
      MEETING.races.forEach(function (race) {
        if (!race || !Array.isArray(race.runners)) return;
        const raceNum = Number(race.num) || 1;
        race.runners.forEach(function (r) {
          if (!r) return;
          if (r.scratched) {
            if (r.layoff == null) r.layoff = null;
            if (r.lastWinOdds == null) r.lastWinOdds = null;
            if (r.lastPlaceOdds == null) r.lastPlaceOdds = null;
            return;
          }
          const no = Number(r.no) || 0;
          if (r.layoff == null || r.layoff === "") {
            r.layoff = ((no * 3 + raceNum * 5) % 5 === 0) ? "是" : "否";
          } else {
            r.layoff = fmtLayoff(r.layoff);
          }
          if (r.lastWinOdds == null && r.lastPlaceOdds == null) {
            const win = 35 + ((no * 11 + raceNum * 7) % 60); /* 35～94 */
            const pla = Math.max(18, win - 2 - ((no + raceNum) % 8));
            r.lastWinOdds = win;
            r.lastPlaceOdds = pla;
          }
        });
        /* 範例錨點：第1場 1號 → 上仗水位 82／78，久休復出 否 */
        if (raceNum === 1) {
          race.runners.forEach(function (r) {
            if (!r || Number(r.no) !== 1 || r.scratched) return;
            r.layoff = "否";
            r.lastWinOdds = 82;
            r.lastPlaceOdds = 78;
          });
        }
      });
    }
    ensureLayoffLastOddsDemo();

    /* 演示：水位／流量（上獨贏／中位置／下 WP）；參考 j18 PC 20240403 第1場 9號：水位 86/84、流量 10/05 */
    function ensureWaterFlowDemo() {
      if (!MEETING || !Array.isArray(MEETING.races)) return;
      MEETING.races.forEach(function (race) {
        if (!race || !Array.isArray(race.runners)) return;
        const raceNum = Number(race.num) || 1;
        race.runners.forEach(function (r) {
          if (!r || r.scratched) return;
          const no = Number(r.no) || 0;
          const win = numOrNull(r.win);
          const pla = numOrNull(r.place);
          if (r.winWater == null && win != null) {
            /* 熱門偏高水位；由賠率反推示意 40–99 */
            r.winWater = Math.max(40, Math.min(99, Math.round(100 - Math.min(win, 40) * 1.6 + ((no * 3 + raceNum) % 7))));
          }
          if (r.placeWater == null && pla != null) {
            const base = r.winWater != null ? r.winWater : 70;
            r.placeWater = Math.max(35, Math.min(99, base - 2 - (no % 4)));
          }
          if (r.winFlow == null && win != null) {
            r.winFlow = Math.max(1, Math.min(30, Math.round(28 / Math.max(win, 1.2) + ((no + raceNum) % 5))));
          }
          if (r.placeFlow == null && pla != null) {
            const wf = r.winFlow != null ? r.winFlow : 8;
            r.placeFlow = Math.max(1, Math.min(25, Math.round(wf * 0.55) + (no % 3)));
          }
          /* 第三行 WP（獨贏+位置混合池）：占位演示，日後接 API，不在此混合推算 */
          if (r.wpWater == null) {
            r.wpWater = Math.max(30, Math.min(99, 70 + ((no * 5 + raceNum * 3) % 13) - 6));
          }
          if (r.wpFlow == null) {
            r.wpFlow = Math.max(0, Math.min(40, 6 + ((no * 4 + raceNum) % 8)));
          }
          if (r.wpOdd == null) {
            r.wpOdd = Math.round((6.5 + (no % 15) * 0.7 + (raceNum % 5) * 0.3) * 10) / 10;
          }
          /* 對照參考：第1場 9號 */
          if (raceNum === 1 && no === 9) {
            r.winWater = 86;
            r.placeWater = 84;
            r.winFlow = 10;
            r.placeFlow = 5;
            r.wpWater = 80;
            r.wpFlow = 6;
            r.wpOdd = 18.5;
          }
        });
      });
    }
    ensureWaterFlowDemo();

    /* 演示：近 5 分鐘獨贏／位置賠率漲跌（日後可接真實 tick） */
    function ensureOddsTickDemo() {
      if (!MEETING || !Array.isArray(MEETING.races)) return;
      MEETING.races.forEach(function (race) {
        if (!race || !Array.isArray(race.runners)) return;
        const raceNum = Number(race.num) || 1;
        race.runners.forEach(function (r) {
          if (!r || r.scratched) return;
          const no = Number(r.no) || 0;
          if (r.winTick == null && numOrNull(r.win) != null) {
            const roll = (no * 5 + raceNum * 3) % 3;
            r.winTick = roll === 0 ? "up" : roll === 1 ? "down" : "flat";
          }
          if (r.placeTick == null && numOrNull(r.place) != null) {
            const roll = (no * 7 + raceNum * 11) % 3;
            r.placeTick = roll === 0 ? "up" : roll === 1 ? "down" : "flat";
          }
        });
      });
    }
    ensureOddsTickDemo();

    /* 演示：近 5 分鐘水位／流量漲跌（與賠率箭頭同款，日後可接真實 tick） */
    function ensureWaterFlowTickDemo() {
      if (!MEETING || !Array.isArray(MEETING.races)) return;
      MEETING.races.forEach(function (race) {
        if (!race || !Array.isArray(race.runners)) return;
        const raceNum = Number(race.num) || 1;
        race.runners.forEach(function (r) {
          if (!r || r.scratched) return;
          const no = Number(r.no) || 0;
          if (r.winWaterTick == null && numOrNull(r.winWater) != null) {
            const roll = (no * 11 + raceNum * 5) % 3;
            r.winWaterTick = roll === 0 ? "up" : roll === 1 ? "down" : "flat";
          }
          if (r.placeWaterTick == null && numOrNull(r.placeWater) != null) {
            const roll = (no * 13 + raceNum * 7) % 3;
            r.placeWaterTick = roll === 0 ? "up" : roll === 1 ? "down" : "flat";
          }
          if (r.winFlowTick == null && numOrNull(r.winFlow) != null) {
            const roll = (no * 17 + raceNum * 9) % 3;
            r.winFlowTick = roll === 0 ? "up" : roll === 1 ? "down" : "flat";
          }
          if (r.placeFlowTick == null && numOrNull(r.placeFlow) != null) {
            const roll = (no * 19 + raceNum * 13) % 3;
            r.placeFlowTick = roll === 0 ? "up" : roll === 1 ? "down" : "flat";
          }
        });
      });
    }
    ensureWaterFlowTickDemo();

    /* 演示：預計跑法四選一（每匹僅一種）— 前領／跟前／中置／後上 */
    const RUN_STYLES = ["前領", "跟前", "中置", "後上"];
    function ensureRunStyleDemo() {
      if (!MEETING || !Array.isArray(MEETING.races)) return;
      MEETING.races.forEach(function (race) {
        if (!race || !Array.isArray(race.runners)) return;
        const raceNum = Number(race.num) || 1;
        race.runners.forEach(function (r) {
          if (!r) return;
          if (r.runStyle != null && String(r.runStyle).trim() !== "") return;
          const no = Number(r.no) || 0;
          const nameLen = r.name ? String(r.name).length : 0;
          const idx = Math.abs(no * 17 + raceNum * 31 + nameLen * 3) % RUN_STYLES.length;
          r.runStyle = RUN_STYLES[idx];
        });
      });
    }
    ensureRunStyleDemo();

    /* 演示：同等跑道歷史最佳用時（分:秒.百分秒，例 1:10.17） */
    function parseRaceDistM(race) {
      const m = String((race && (race.meta || race.name)) || "").match(/(\d{3,4})\s*米/);
      return m ? Number(m[1]) : 1200;
    }
    function bestTimeBaseCs(dist) {
      const map = {
        1000: 5620, 1200: 6905, 1400: 8210, 1600: 9425,
        1650: 9910, 1800: 10740, 2000: 12120, 2200: 13450
      };
      if (map[dist] != null) return map[dist];
      return Math.round(6905 + (dist - 1200) * 6.2);
    }
    function fmtRaceTimeCs(cs) {
      if (cs == null || !Number.isFinite(cs) || cs < 0) return null;
      let total = Math.round(cs);
      const min = Math.floor(total / 6000);
      total -= min * 6000;
      const sec = Math.floor(total / 100);
      const hun = total % 100;
      return min + ":" + String(sec).padStart(2, "0") + "." + String(hun).padStart(2, "0");
    }
    function bestTimeSeconds(v) {
      if (v == null || v === "" || v === "—") return null;
      const m = String(v).trim().match(/^(\d+):(\d{1,2})\.(\d{1,2})$/);
      if (!m) return null;
      return Number(m[1]) * 60 + Number(m[2]) + Number(m[3]) / 100;
    }
    function ensureBestTimeDemo() {
      if (!MEETING || !Array.isArray(MEETING.races)) return;
      MEETING.races.forEach(function (race) {
        if (!race || !Array.isArray(race.runners)) return;
        const raceNum = Number(race.num) || 1;
        const base = bestTimeBaseCs(parseRaceDistM(race));
        race.runners.forEach(function (r) {
          if (!r || r.bestTime != null) return;
          if (r.scratched) {
            r.bestTime = null;
            return;
          }
          const no = Number(r.no) || 0;
          /* 少數無同場紀錄 */
          if ((no * 3 + raceNum * 5) % 13 === 0) {
            r.bestTime = null;
            return;
          }
          const delta = ((no * 7 + raceNum * 11) % 48) - 10; /* -10～+37 百分秒 */
          r.bestTime = fmtRaceTimeCs(base + delta);
        });
      });
    }
    ensureBestTimeDemo();

    function parseSlashParts(s) {
      return String(s == null ? "" : s)
        .split("/")
        .map(function (x) { return String(x).trim(); })
        .filter(function (x) { return x && x !== "—" && x !== "-"; });
    }
    /* 班次序（左＝最近）：相對上一仗 升／降／平 */
    function classMovesFrom(class6) {
      const parts = parseSlashParts(class6).map(function (x) {
        const n = Number(x);
        return Number.isFinite(n) ? n : null;
      });
      return parts.map(function (c, i) {
        const prev = parts[i + 1];
        if (c == null || prev == null) return "flat";
        if (c < prev) return "up";
        if (c > prev) return "down";
        return "flat";
      });
    }
    /* 演示：合成近六班次，並算出升降平，供合併列圖例 */
    function ensureClass6Demo() {
      if (!MEETING || !Array.isArray(MEETING.races)) return;
      MEETING.races.forEach(function (race) {
        if (!race || !Array.isArray(race.runners)) return;
        const raceNum = Number(race.num) || 1;
        race.runners.forEach(function (r) {
          if (!r) return;
          const formParts = parseSlashParts(r.form6 != null ? r.form6 : r.recent);
          const n = Math.max(formParts.length, 1);
          if (r.class6 == null || String(r.class6).trim() === "") {
            const base = 3 + ((Number(r.no) || 0) + raceNum) % 3; /* 3–5 班 */
            const arr = [];
            let cur = base;
            for (let i = 0; i < n; i++) {
              arr.push(cur);
              const roll = (Number(r.no) * 17 + raceNum * 13 + i * 9) % 5;
              if (roll <= 1) cur = Math.max(1, Math.min(5, cur - 1));
              else if (roll >= 3) cur = Math.max(1, Math.min(5, cur + 1));
            }
            r.class6 = arr.join("/");
          }
          r.class6Moves = classMovesFrom(r.class6);
        });
      });
    }
    ensureClass6Demo();

    function runStyleIndex(style) {
      const lab = String(style == null ? "" : style).trim();
      const i = RUN_STYLES.indexOf(lab);
      return i >= 0 ? i : -1;
    }
    /* 首列角標：兩字全稱（前領／跟前／中置／後上） */
    const RUN_STYLE_SHORT = {
      "前領": { ch: "前領", cls: "lead" },
      "跟前": { ch: "跟前", cls: "press" },
      "中置": { ch: "中置", cls: "mid" },
      "後上": { ch: "後上", cls: "late" }
    };
    function runStyleChipHtml(style) {
      const lab = String(style == null ? "" : style).trim();
      const meta = RUN_STYLE_SHORT[lab];
      if (!meta) return "";
      return (
        '<span class="rs-chip ' + meta.cls + '" title="預計跑法：' + esc(lab) + '" aria-label="預計跑法 ' + esc(lab) + '">' +
          esc(meta.ch) +
        "</span>"
      );
    }
    function cellRunStyle(style) {
      const lab = String(style == null ? "" : style).trim();
      const active = runStyleIndex(lab);
      if (!lab) return '<span class="v">—</span>';
      let marks = '<span class="rs-marks" aria-hidden="true">';
      for (let i = 0; i < 4; i++) {
        const on = i === active ? " on" : "";
        /* 向左等邊三角：右上／左尖／右下 */
        marks +=
          '<svg class="rs-tri' + on + '" viewBox="0 0 8 8" width="7" height="8" focusable="false">' +
            '<polygon points="7.2,0.6 0.9,4 7.2,7.4" />' +
          "</svg>";
      }
      marks += "</span>";
      return (
        '<span class="v run-style">' +
          '<span class="nm">' + esc(lab) + "</span>" +
          marks +
        "</span>"
      );
    }
    function fcMarkSvg(kind) {
      if (kind === "up") {
        return (
          '<svg class="fc-m up" viewBox="0 0 8 8" width="7" height="8" focusable="false">' +
            '<polygon points="4,0.8 7.2,7.1 0.8,7.1" />' +
          "</svg>"
        );
      }
      if (kind === "down") {
        return (
          '<svg class="fc-m down" viewBox="0 0 8 8" width="7" height="8" focusable="false">' +
            '<polygon points="0.8,0.9 7.2,0.9 4,7.2" />' +
          "</svg>"
        );
      }
      return (
        '<svg class="fc-m flat" viewBox="0 0 8 8" width="7" height="8" focusable="false">' +
          '<rect x="0.8" y="3.2" width="6.4" height="1.6" rx="0.6" />' +
        "</svg>"
      );
    }
    function cellForm6(r) {
      const raw = r.form6 != null ? r.form6 : r.recent;
      const parts = parseSlashParts(raw);
      const moves = Array.isArray(r.class6Moves) ? r.class6Moves : classMovesFrom(r.class6);
      if (!parts.length) return '<span class="v">—</span>';
      let html = '<span class="v form-class" title="每位近績下：綠▲升　灰－平　紅▼降">';
      parts.forEach(function (p, i) {
        if (i) html += '<span class="fc-sep">/</span>';
        const kind = moves[i] === "up" || moves[i] === "down" ? moves[i] : "flat";
        html +=
          '<span class="fc-seg">' +
            '<span class="fc-num">' + esc(p) + "</span>" +
            fcMarkSvg(kind) +
          "</span>";
      });
      html += "</span>";
      return html;
    }

    function esc(s) {
      return String(s == null ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;")
        .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }
    function silkClass(n) { return "silk silk-" + (((Number(n) - 1 + SILK_N) % SILK_N) + 1); }
    function fmt(v) {
      if (v == null || v === "") return "—";
      return v;
    }
    /* 姓氏首字：中文取首字，西文取首字母；騎師先去掉讓磅括號 */
    function nameInitial(name) {
      const s = String(name == null ? "" : name).trim();
      if (!s || s === "—" || s === "-") return "—";
      return s.charAt(0);
    }
    function jockeyInitial(jockey) {
      const p = splitNameAllow(jockey);
      return nameInitial(p.name || jockey);
    }
    function trainerInitial(trainer) {
      return nameInitial(trainer);
    }
    function jtInitialsHtml(r) {
      const j = jockeyInitial(r && r.jockey);
      const t = trainerInitial(r && r.trainer);
      return (
        '<span class="jt-ini" aria-hidden="true">' +
          '<span class="j-ini">' + esc(j) + "</span>" +
          '<span class="t-ini">' + esc(t) + "</span>" +
        "</span>"
      );
    }
    function splitNameAllow(s) {
      const t = String(s == null ? "" : s).trim();
      const m = t.match(/^(.*?)[\s\u3000]*([(\uFF08][+\-]?\d+[)\uFF09])$/);
      if (!m || !String(m[1]).trim()) return { name: t, allow: "", delta: "" };
      const allow = m[2];
      const dm = String(allow).match(/([+\-]?\d+)/);
      const n = dm ? numOrNull(dm[1]) : null;
      /* 騎師括號多為可減磅；正數亦按原文符號，無符號時視為減磅 */
      let delta = "";
      if (n != null && n !== 0) {
        if (/^[(\uFF08]\+/.test(allow)) delta = fmtDelta(n);
        else if (/^[(\uFF08]-/.test(allow) || n < 0) delta = fmtDelta(n);
        else delta = fmtDelta(-Math.abs(n));
      }
      return { name: m[1].trim(), allow: allow, delta: delta };
    }
    /* 水位彈窗：外文名超過 4 字只顯示前 4 字（不加省略號）；中文全名 */
    function shortWaterJtName(name) {
      const s = String(name == null ? "" : name).trim();
      if (!s || s === "—" || s === "-") return s || "—";
      if (!/[A-Za-z]/.test(s)) return s;
      const chars = Array.from(s);
      if (chars.length <= 4) return s;
      return chars.slice(0, 4).join("");
    }
    function fmtDelta(v) {
      if (v == null || v === "" || v === "—" || v === "-") return "";
      const raw = String(v).trim();
      const n = numOrNull(raw.replace(/^\+/, ""));
      if (n == null) {
        if (raw === "0" || raw === "+0" || raw === "-0") return "";
        if (/^[+\-]\d+/.test(raw)) return raw;
        return raw;
      }
      if (n === 0) return "";
      return (n > 0 ? "+" : "") + String(n);
    }
    function deltaClass(deltaStr) {
      if (!deltaStr) return "";
      if (deltaStr.charAt(0) === "+") return " delta delta-pos";
      if (deltaStr.charAt(0) === "-") return " delta delta-neg";
      return " delta";
    }
    /* 負磅加減：優先 hwDelta／overWt；否則用騎師讓磅作示意（方便對照顯示） */
    function hwDeltaOf(r) {
      if (!r) return "";
      if (r.hwDelta != null && r.hwDelta !== "") return fmtDelta(r.hwDelta);
      if (r.overWt != null && r.overWt !== "") return fmtDelta(r.overWt);
      const allow = splitNameAllow(r.jockey).allow;
      if (!allow) return "";
      const m = String(allow).match(/([+\-]?\d+)/);
      if (!m) return "";
      const n = numOrNull(m[1]);
      if (n == null || n === 0) return "";
      /* 騎師括號內為可減磅，負磅欄示意為負向 */
      return fmtDelta(n > 0 ? -n : n);
    }
    function finishOfRunner(r) {
      if (!r || r.scratched) return null;
      const a = numOrNull(r.finish);
      if (a != null) return a;
      const b = numOrNull(r.position);
      if (b != null) return b;
      const c = numOrNull(r.rank);
      if (c != null) return c;
      const d = numOrNull(r.placePos);
      if (d != null) return d;
      return null;
    }
    function sortVal(row, key) {
      if (key === "finish") return finishOfRunner(row);
      if (key === "jockey") return splitNameAllow(row.jockey).name;
      if (key === "placeIn") {
        const n = row.placeInN != null ? row.placeInN : row.placeN;
        if (n != null && n !== "") return n;
        return row.placeInPct != null ? row.placeInPct : row.gatePct;
      }
      if (key === "prizePair") {
        return row.prizeTotal != null ? row.prizeTotal : row.prize;
      }
      if (key === "water") return row.winWater;
      if (key === "flow") return row.winFlow;
      if (key === "bestTime") return bestTimeSeconds(row.bestTime);
      if (key === "sameClass" || key === "sameCourseDist" || key === "sameDist") {
        return recordTripleRuns(row[key]);
      }
      if (key === "career") {
        const o = parseCareerRecord(row.career);
        return o ? o.runs : null;
      }
      if (key === "lastOdds") return row.lastWinOdds != null ? row.lastWinOdds : row.lastOdds;
      if (key === "layoff") {
        const v = fmtLayoff(row.layoff);
        return v === "是" ? 1 : v === "否" ? 0 : null;
      }
      return row[key];
    }
    function fmtPctCell(v) {
      if (v == null || v === "") return "—";
      const s = String(v);
      if (s.indexOf("%") >= 0) return s;
      const n = numOrNull(v);
      if (n != null) return n.toFixed(n % 1 === 0 ? 0 : 1) + "%";
      return s;
    }
    function fmtPlaceInLeft(r) {
      if (!r) return "—";
      const n = r.placeInN != null ? r.placeInN : r.placeN;
      const tot = r.placeInTotal != null ? r.placeInTotal : r.placeTotal;
      if (n == null || n === "") return "—";
      if (tot == null || tot === "") return String(n);
      return String(n) + "/" + String(tot);
    }
    function cellPlaceIn(r) {
      if (r && r.scratched) return '<span class="v">—</span>';
      const left = fmtPlaceInLeft(r);
      let pct = r ? (r.placeInPct != null ? r.placeInPct : r.gatePct) : null;
      if ((pct == null || pct === "") && r) {
        const n = numOrNull(r.placeInN != null ? r.placeInN : r.placeN);
        const tot = numOrNull(r.placeInTotal != null ? r.placeInTotal : r.placeTotal);
        if (n != null && tot != null && tot > 0) pct = Math.round((n / tot) * 100);
      }
      const right = fmtPctCell(pct);
      if (left === "—" && right === "—") return '<span class="v">—</span>';
      return '<span class="v">' + esc(left + "｜" + right) + "</span>";
    }
    /* 同班／同場同程／同程：出賽（冠-亞-季），例 23（6-4-5） */
    function recordTripleRuns(v) {
      if (v == null || v === "" || v === "—") return null;
      if (typeof v === "object") {
        const n = numOrNull(v.runs != null ? v.runs : v.n);
        return n;
      }
      const m = String(v).trim().match(/^(\d+)\s*[（(]/);
      return m ? numOrNull(m[1]) : numOrNull(v);
    }
    function fmtRecordTriple(v) {
      if (v == null || v === "" || v === "—") return "—";
      if (typeof v === "object") {
        const runs = v.runs != null ? v.runs : v.n;
        if (runs == null || runs === "") return "—";
        const a = v.first != null ? v.first : (v.w != null ? v.w : 0);
        const b = v.second != null ? v.second : (v.p != null ? v.p : 0);
        const c = v.third != null ? v.third : (v.s != null ? v.s : 0);
        return String(runs) + "（" + String(a) + "-" + String(b) + "-" + String(c) + "）";
      }
      const s = String(v).trim();
      const m = s.match(/^(\d+)\s*[（(]\s*(\d+)\s*[-–]\s*(\d+)\s*[-–]\s*(\d+)\s*[）)]$/);
      if (m) return m[1] + "（" + m[2] + "-" + m[3] + "-" + m[4] + "）";
      return s || "—";
    }
    function cellRecordTriple(r, key) {
      if (r && r.scratched) return '<span class="v">—</span>';
      return '<span class="v">' + esc(fmtRecordTriple(r ? r[key] : null)) + "</span>";
    }
    /* 歷季出賽：HKJC「冠-亞-季-出賽」→「出賽（冠-亞-季）」，與同班賽同款 */
    function parseCareerRecord(v) {
      if (v == null || v === "" || v === "—") return null;
      if (typeof v === "object") {
        const runs = v.runs != null ? v.runs : v.n;
        if (runs == null) return null;
        return {
          runs: runs,
          first: v.first != null ? v.first : (v.w != null ? v.w : 0),
          second: v.second != null ? v.second : (v.p != null ? v.p : 0),
          third: v.third != null ? v.third : (v.s != null ? v.s : 0)
        };
      }
      const s = String(v).trim();
      const mNew = s.match(/^(\d+)\s*[（(]\s*(\d+)\s*[-–]\s*(\d+)\s*[-–]\s*(\d+)\s*[）)]$/);
      if (mNew) {
        return { runs: Number(mNew[1]), first: Number(mNew[2]), second: Number(mNew[3]), third: Number(mNew[4]) };
      }
      /* 原格式：wins-2nds-3rds-starts，如 2-0-2-20 */
      const mOld = s.match(/^(\d+)\s*[-–]\s*(\d+)\s*[-–]\s*(\d+)\s*[-–]\s*(\d+)$/);
      if (mOld) {
        return { runs: Number(mOld[4]), first: Number(mOld[1]), second: Number(mOld[2]), third: Number(mOld[3]) };
      }
      return null;
    }
    function fmtCareer(v) {
      const o = parseCareerRecord(v);
      if (!o) return v == null || v === "" ? "—" : String(v);
      return fmtRecordTriple(o);
    }
    function fmtLayoff(v) {
      if (v == null || v === "" || v === "—") return "—";
      if (v === true || v === 1 || v === "1" || v === "是" || v === "Y" || v === "y" || v === "yes" || v === "YES") return "是";
      if (v === false || v === 0 || v === "0" || v === "否" || v === "N" || v === "n" || v === "no" || v === "NO") return "否";
      const s = String(v).trim();
      if (s === "是" || s === "否") return s;
      return "—";
    }
    function fmtLastOdds(v) {
      const n = numOrNull(v);
      if (n == null) return "—";
      return String(Math.round(n));
    }
    function fmtWater(v) {
      const n = numOrNull(v);
      if (n == null) return "—";
      return String(Math.round(n));
    }
    function fmtFlow(v) {
      const n = numOrNull(v);
      if (n == null) return "—";
      return String(Math.max(0, Math.round(n))).padStart(2, "0");
    }
    function cellWinPlacePair(r, winKey, plaKey, fmtFn, winTickKey, plaTickKey) {
      if (r && r.scratched) return '<span class="v">—</span>';
      const w = r ? r[winKey] : null;
      const p = r ? r[plaKey] : null;
      if ((w == null || w === "") && (p == null || p === "")) return '<span class="v">—</span>';
      const wTick = winTickKey && r ? r[winTickKey] : "";
      const pTick = plaTickKey && r ? r[plaTickKey] : "";
      return (
        '<span class="wp">' +
          wpLineHtml("w", fmtFn(w), wTick) +
          wpLineHtml("p", fmtFn(p), pTick) +
        "</span>"
      );
    }
    function wpLineHtml(cls, text, tick) {
      const dir = tick === "up" || tick === "down" ? tick : "";
      const label = dir === "up" ? "近5分鐘升" : dir === "down" ? "近5分鐘降" : "";
      return (
        '<span class="' + cls + '"' + (label ? ' title="' + label + '"' : "") + ">" +
          '<span class="od-n">' + esc(text) + "</span>" +
          oddsTickHtml(dir) +
        "</span>"
      );
    }
    function cellStackedMainDelta(main, deltaStr) {
      const d = fmtDelta(deltaStr);
      if (!d) return '<span class="v">' + esc(fmt(main)) + "</span>";
      return (
        '<span class="v stacked"><span class="nm">' + esc(fmt(main)) +
          '</span><span class="sub' + deltaClass(d) + '">' + esc(d) + "</span></span>"
      );
    }
    function cellValue(c, r) {
      if (c.key === "water") {
        return cellWinPlacePair(r, "winWater", "placeWater", fmtWater, "winWaterTick", "placeWaterTick");
      }
      if (c.key === "flow") {
        return cellWinPlacePair(r, "winFlow", "placeFlow", fmtFlow, "winFlowTick", "placeFlowTick");
      }
      if (c.key === "runStyle") {
        return cellRunStyle(r.runStyle);
      }
      if (c.key === "bestTime") {
        return '<span class="v">' + esc(fmt(r.bestTime)) + "</span>";
      }
      if (c.key === "form6") {
        return cellForm6(r);
      }
      if (c.key === "jockey") {
        const p = splitNameAllow(r.jockey);
        return cellStackedMainDelta(p.name || r.jockey, p.delta);
      }
      if (c.key === "hw") {
        return cellStackedMainDelta(r.hw, hwDeltaOf(r) || r.hwDelta || r.overWt);
      }
      if (c.key === "rating") {
        return cellStackedMainDelta(r.rating, r.rtgDelta);
      }
      if (c.key === "placeIn") {
        return cellPlaceIn(r);
      }
      if (c.key === "sameClass" || c.key === "sameCourseDist" || c.key === "sameDist") {
        return cellRecordTriple(r, c.key);
      }
      if (c.key === "career") {
        if (r && r.scratched) return '<span class="v">—</span>';
        return '<span class="v">' + esc(fmtCareer(r.career)) + "</span>";
      }
      if (c.key === "layoff") {
        if (r && r.scratched) return '<span class="v">—</span>';
        return '<span class="v">' + esc(fmtLayoff(r.layoff)) + "</span>";
      }
      if (c.key === "lastOdds") {
        return cellWinPlacePair(r, "lastWinOdds", "lastPlaceOdds", fmtLastOdds);
      }
      if (c.key === "synthReview") {
        return cellSynthReview(r);
      }
      if (c.key === "gear") {
        return cellGear(r);
      }
      if (c.key === "prizePair") {
        const season = r.prizeSeason;
        const total = r.prizeTotal != null ? r.prizeTotal : r.prize;
        return (
          '<span class="v stacked"><span class="nm">' + esc(fmt(season)) +
            '</span><span class="sub">' + esc(fmt(total)) + "</span></span>"
        );
      }
      if (c.key === "tipNote") {
        return cellTipNote(r);
      }
      if (c.key === "owner") {
        return cellOwner(r);
      }
      return '<span class="v">' + esc(fmt(r[c.key])) + "</span>";
    }
    function cellOwner(r) {
      if (!r || r.scratched) return '<span class="v">—</span>';
      const name = r.owner == null ? "" : String(r.owner).trim();
      if (!name || name === "—") return '<span class="v">—</span>';
      return '<span class="v owner-name">' + esc(name) + "</span>";
    }
    function numOrNull(v) {
      if (v == null || v === "" || v === "—") return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    }
    function fmtOdds(v, kind) {
      const n = numOrNull(v);
      if (n == null) return "—";
      if (kind === "place") return n.toFixed(1);
      return Number.isInteger(n) ? String(n) : String(n);
    }
    /* 近5分鐘漲跌字符箭頭：▲升／▼降；絕對定位不佔寬；fresh＝剛刷新呼吸 */
    function oddsTickHtml(tick, fresh) {
      if (tick !== "up" && tick !== "down") return "";
      const ch = tick === "down" ? "▼" : "▲";
      return '<span class="od-tick ' + tick + (fresh ? " fresh" : "") + '" aria-hidden="true">' + ch + "</span>";
    }
    function oddsLineHtml(cls, value, kind, hotCls, tick, fresh) {
      const n = fmtOdds(value, kind);
      if (n === "—") return '<span class="' + cls + '"><span class="od-n">—</span></span>';
      const dir = tick === "up" || tick === "down" ? tick : "";
      const label = dir === "up" ? "近5分鐘升" : dir === "down" ? "近5分鐘降" : "";
      return (
        '<span class="' + cls + hotCls + '"' + (label ? ' title="' + label + '"' : "") + ">" +
          '<span class="od-n">' + esc(n) + "</span>" +
          oddsTickHtml(dir, !!fresh) +
        "</span>"
      );
    }
    /* 無實時數據時：模擬一次刷新，翻轉箭頭並觸發呼吸燈 */
    function flipOddsTick(cur) {
      if (cur === "up") return "down";
      if (cur === "down") return "up";
      return Math.random() < 0.5 ? "up" : "down";
    }
    function nudgeOdds(v, tick, kind) {
      const n = numOrNull(v);
      if (n == null) return v;
      const step = kind === "place" ? (0.1 + Math.random() * 0.3) : (0.5 + Math.random() * 1.2);
      const next = tick === "up" ? n + step : n - step;
      const rounded = Math.round(Math.max(1.01, next) * 10) / 10;
      return kind === "place" ? rounded : (Number.isInteger(rounded) ? rounded : rounded);
    }
    let oddsTickFreshTimer = 0;
    function clearOddsTickFreshFlags(race) {
      if (!race || !Array.isArray(race.runners)) return;
      race.runners.forEach(function (r) {
        if (!r) return;
        delete r._winTickFresh;
        delete r._placeTickFresh;
      });
      document.querySelectorAll(".od-tick.fresh").forEach(function (node) {
        node.classList.remove("fresh");
      });
    }
