    function buildQinPairs(mode) {
      const useMode = mode === "qpl" || mode === "qin" ? mode : qinMode;
      let runners = currentRunners()
        .filter(function (r) { return numOrNull(r.no) != null; })
        .slice()
        .sort(function (a, b) { return a.no - b.no; });
      /* 超過 20 匹也畫出來。電腦版格子停在 14 匹那一檔，多出來的靠拉動。 */
      const nos = runners.map(function (r) { return r.no; });
      const byNo = {};
      const scratch = {};
      runners.forEach(function (r) {
        byNo[r.no] = r;
        if (r.scratched) scratch[r.no] = true;
      });
      const oddsMap = {};
      let hotKey = null;
      let hotOdds = Infinity;
      const useQpl = useMode === "qpl";
      for (let i = 0; i < nos.length; i++) {
        for (let j = i + 1; j < nos.length; j++) {
          const a = nos[i], b = nos[j];
          const key = qinPairKey(a, b);
          if (scratch[a] || scratch[b]) {
            oddsMap[key] = null;
            continue;
          }
          const od = useQpl
            ? synthQplOdds(byNo[a].place, byNo[b].place)
            : synthQinOdds(byNo[a].win, byNo[b].win);
          oddsMap[key] = od;
          if (od != null && od < hotOdds) {
            hotOdds = od;
            hotKey = key;
          }
        }
      }
      const present = {};
      nos.forEach(function (no) { present[no] = true; });
      return { nos: nos, oddsMap: oddsMap, hotKey: hotKey, mode: useMode, scratch: scratch, present: present };
    }
    /* 少於 12 匹：軸固定 1–12，讓碼號顯示齊。12–14 匹用實際馬號並鋪滿。 */
    function qinAxis(nos) {
      if (!nos || nos.length < QIN_BASE_N) {
        const axis = [];
        for (let no = 1; no <= QIN_BASE_N; no++) axis.push(no);
        return axis;
      }
      return nos.slice();
    }
    function qinHasHorse(qin, no) {
      return !!(qin && qin.present && qin.present[no]);
    }
    function qinHorseScratched(qin, no) {
      return !!(qin && qin.scratch && qin.scratch[no]);
    }
    function qinPairInvolvesScratch(qin, a, b) {
      return qinHorseScratched(qin, a) || qinHorseScratched(qin, b);
    }
    function renderQinModeSwitchBtn(extraClass) {
      const side = qinMode === "qpl" ? "qpl" : "qin";
      const cls = "qin-mode-switch" + (extraClass ? " " + extraClass : "");
      return (
        '<button type="button" class="' + cls + '" data-qin-side="' + side +
          '" role="switch" aria-checked="' + (side === "qin" ? "true" : "false") +
          '" aria-label="連贏盤種：位置或連贏">' +
          '<span class="qin-sw-track" aria-hidden="true">' +
            '<span class="qin-sw-thumb"></span>' +
            '<span class="qin-sw-lab" data-qin-mode="qpl">位置</span>' +
            '<span class="qin-sw-lab" data-qin-mode="qin">連贏</span>' +
          "</span>" +
        "</button>"
      );
    }
    function renderQinModeSwitch() {
      return (
        '<th class="qin-switch-cell" colspan="2">' +
          renderQinModeSwitchBtn() +
        "</th>"
      );
    }
    function qinVacantCell() {
      return '<td class="qin-vacant"></td>';
    }
    /* 單一矩陣：上三角＝賠率，下三角＝指數；角標開關切正Q／位置Q；首列「1」位為靜態指數
       少於 12 匹時仍畫 1–12 號，沒有馬的交叉格留空、不寫賠率 */
    function renderQinTable(qin, cornerLabel) {
      const nos = qinAxis(qin.nos);
      const n = nos.length;
      const horseCount = qin.nos.length;
      const useQpl = qin.mode === "qpl";
      const oddsLab = useQpl ? "連贏位置" : "連贏";
      const idxLab = useQpl ? "位置指數" : "連贏指數";
      if (horseCount < 2) {
        return '<div class="qin-block"><div class="qin-legend" style="padding:12px 10px">暫無連贏組合</div></div>';
      }
      const corner = cornerLabel
        ? '<th class="qin-switch-cell qin-corner-lab" colspan="2">' + esc(cornerLabel) + "</th>"
        : renderQinModeSwitch();
      let html =
        '<div class="qin-block">' +
          '<div class="qin-x"' + (cornerLabel ? "" : ' id="qinX"') + ">" +
            '<table class="qin-tbl" data-n="' + n + '" data-qin-horses="' + horseCount + '" data-qin-mode="' + esc(qin.mode || "qin") +
            '" aria-label="' + oddsLab + '賠率（上三角）與' + idxLab + '（下三角）">' +
            '<colgroup><col class="qin-col-rh" />';
      for (let c = 0; c < n; c++) html += '<col class="qin-col-c" />';
      html +=
            "</colgroup>" +
            '<thead><tr role="group" aria-label="連贏盤種切換">' +
            corner;
      for (let j = 1; j < n; j++) {
        const sc = qinHorseScratched(qin, nos[j]) ? " scratch" : "";
        html += '<th class="qin-ch' + sc + '">' + esc(nos[j]) + "</th>";
      }
      html += "</tr></thead><tbody>";
      for (let i = 0; i < n; i++) {
        const rowHorse = nos[i];
        html += "<tr>";
        if (i === 0) {
          const sc = qinHorseScratched(qin, rowHorse) ? " scratch" : "";
          html += '<th class="qin-rh qin-idx-lab' + sc + '" scope="row">' +
            '<span class="qin-idx-inner">' +
              '<span class="qin-idx-txt">指數</span>' +
            "</span></th>";
        } else {
          const sc = qinHorseScratched(qin, rowHorse) ? " scratch" : "";
          html += '<th class="qin-rh' + sc + '" scope="row">' + esc(rowHorse) + "</th>";
        }
        for (let j = 0; j < n; j++) {
          const colHorse = nos[j];
          if (i === j) {
            const sc = qinHasHorse(qin, rowHorse) && qinHorseScratched(qin, rowHorse) ? " scratch" : "";
            html += '<th class="qin-h' + sc + '">' + esc(rowHorse) + "</th>";
            continue;
          }
          if (!qinHasHorse(qin, rowHorse) || !qinHasHorse(qin, colHorse)) {
            html += qinVacantCell();
            continue;
          }
          const key = qinPairKey(rowHorse, colHorse);
          const scratched = qinPairInvolvesScratch(qin, rowHorse, colHorse);
          const od = scratched ? null : qin.oddsMap[key];
          if (j > i) {
            let cls = "qin-c";
            let text = "—";
            let attrs = ' data-qin-key="' + esc(key) + '" data-qin-kind="odds"';
            if (scratched) {
              cls += " scratch";
              attrs += ' data-qin-scratch="1" aria-disabled="true" aria-label="退出 ' + esc(key) + '"';
            } else {
              text = fmtQinOdds(od);
              if (key === qin.hotKey) cls += " hot";
              else {
                const drop = qinDropClass(rowHorse, colHorse, currentRace, qin.mode);
                if (drop) cls += " " + drop;
              }
              attrs += ' role="button" tabindex="0" aria-label="' + oddsLab + " " + esc(key) + '"';
            }
            html += '<td class="' + cls + '"' + attrs + ">" + esc(text) + "</td>";
          } else {
            let cls = "qin-c idx-cell";
            let text = "—";
            let attrs = ' data-qin-key="' + esc(key) + '" data-qin-kind="idx"';
            if (scratched) {
              cls += " scratch";
              attrs += ' data-qin-scratch="1" aria-disabled="true" aria-label="退出 ' + esc(key) + '"';
            } else {
              const idx = synthQinIndex(od);
              text = idx == null ? "—" : String(idx);
              const ic = qinIndexClass(idx);
              if (ic) cls += " " + ic;
              attrs += ' role="button" tabindex="0" aria-label="' + idxLab + " " + esc(key) + '"';
            }
            html += '<td class="' + cls + '"' + attrs + ">" + esc(text) + "</td>";
          }
        }
        html += "</tr>";
      }
      html += "</tbody></table></div></div>";
      return html;
    }
    function renderQinLegend(shared) {
      const useQpl = qinMode === "qpl";
      const oddsName = shared ? "賠率" : (useQpl ? "連贏位置賠率" : "連贏賠率");
      const idxName = shared ? "指數" : (useQpl ? "連贏位置指數" : "連贏指數");
      return (
        '<div class="qin-legend' + (shared ? " qin-legend-shared" : "") + '">' +
          '<div class="qin-legend-main">' +
            '<div class="qin-legend-row">' +
              '<span class="lab">上三角</span>' +
              '<span class="qin-leg">' + oddsName + "</span>" +
              '<span class="qin-leg"><span class="qin-swatch hot">00</span>大熱</span>' +
              '<span class="qin-leg"><span class="qin-swatch drop20">00</span>降20%</span>' +
              '<span class="qin-leg"><span class="qin-swatch drop50">00</span>降50%</span>' +
            "</div>" +
            '<div class="qin-legend-row">' +
              '<span class="lab">下三角</span>' +
              '<span class="qin-leg">' + idxName + "</span>" +
              '<span class="qin-leg"><span class="qin-swatch hot">00</span>85–86</span>' +
              '<span class="qin-leg"><span class="qin-swatch drop20">00</span>87–88</span>' +
              '<span class="qin-leg"><span class="qin-swatch drop50">00</span>89+</span>' +
            "</div>" +
          "</div>" +
          (shared ? "" : (
            '<div class="qin-legend-actions">' +
              renderQinModeSwitchBtn("qin-mode-switch-lg") +
            "</div>"
          )) +
        "</div>"
      );
    }
    function renderQinPanelHtml() {
      if (document.documentElement.classList.contains("is-desk")) return "";
      const qin = buildQinPairs();
      return (
        '<div class="qin-panel" id="qinPanel">' +
          renderQinTable(qin) +
          renderQinLegend() +
        "</div>"
      );
    }
    /* 電腦右欄：正Q 在上，圖例居中，位置Q 在下 */
    function renderDeskQinInner() {
      return (
        '<div class="desk-qin-zoom">' +
          '<div class="qin-panel" data-qin-slot="qin">' + renderQinTable(buildQinPairs("qin"), "連贏") + "</div>" +
          renderQinLegend(true) +
          '<div class="qin-panel" data-qin-slot="qpl">' + renderQinTable(buildQinPairs("qpl"), "位置") + "</div>" +
        "</div>"
      );
    }
    function syncDeskQin() {
      const host = document.getElementById("deskQin");
      if (!host) return;
      const desk = document.documentElement.classList.contains("is-desk");
      if (!desk) {
        if (host.childElementCount) host.textContent = "";
        if (!host.hidden) host.hidden = true;
        return;
      }
      host.innerHTML = renderDeskQinInner();
      if (host.hidden) host.hidden = false;
      bindQinPairFocus();
      if (typeof syncDeskPaneIdle === "function") syncDeskPaneIdle();
    }
    function refreshQinPanel() {
      const panel = document.getElementById("qinPanel");
      const tbl = panel && panel.querySelector(".qin-tbl");
      if (!panel || !tbl || !el.boardMain) return;

      /* 就地改數值／按鈕態，不拆 qinX，避免 replace 瞬間撐高把整頁捲動上推 */
      const boardSt = el.board.scrollTop;
      const qinX = document.getElementById("qinX");
      const sl = qinX ? qinX.scrollLeft : 0;
      const st = qinX ? qinX.scrollTop : 0;
      const keepFocus = qinFocusKey;
      const active = document.activeElement;
      if (active && panel.contains(active) && typeof active.blur === "function") active.blur();

      const qin = buildQinPairs();
      const useQpl = qin.mode === "qpl";
      const oddsLab = useQpl ? "連贏位置" : "連贏";
      const idxLab = useQpl ? "位置指數" : "連贏指數";

      tbl.setAttribute("data-qin-mode", qin.mode || "qin");
      tbl.setAttribute("aria-label", oddsLab + "賠率（上三角）與" + idxLab + "（下三角）");

      const side = qinMode === "qpl" ? "qpl" : "qin";
      panel.querySelectorAll("button.qin-mode-switch").forEach(function (btn) {
        btn.setAttribute("data-qin-side", side);
        btn.setAttribute("aria-checked", side === "qin" ? "true" : "false");
      });

      tbl.querySelectorAll("td.qin-c[data-qin-key]").forEach(function (td) {
        const key = td.getAttribute("data-qin-key");
        const kind = td.getAttribute("data-qin-kind");
        const parts = String(key || "").split("-");
        const a = Number(parts[0]);
        const b = Number(parts[1]);
        const scratched = qinPairInvolvesScratch(qin, a, b);
        const keptFocus = !scratched && td.classList.contains("is-qin-focus");
        if (scratched) {
          td.className = "qin-c" + (kind === "idx" ? " idx-cell" : "") + " scratch";
          td.textContent = "—";
          td.setAttribute("data-qin-scratch", "1");
          td.setAttribute("aria-disabled", "true");
          td.setAttribute("aria-label", "退出 " + key);
          td.removeAttribute("role");
          td.removeAttribute("tabindex");
          return;
        }
        td.removeAttribute("data-qin-scratch");
        td.removeAttribute("aria-disabled");
        td.setAttribute("role", "button");
        td.setAttribute("tabindex", "0");
        const od = qin.oddsMap[key];
        if (kind === "odds") {
          let cls = "qin-c";
          if (key === qin.hotKey) cls += " hot";
          else {
            const drop = qinDropClass(a, b, currentRace);
            if (drop) cls += " " + drop;
          }
          if (keptFocus) cls += " is-qin-focus";
          td.className = cls;
          td.textContent = fmtQinOdds(od);
          td.setAttribute("aria-label", oddsLab + " " + key);
        } else {
          const idx = synthQinIndex(od);
          let cls = "qin-c idx-cell";
          const ic = qinIndexClass(idx);
          if (ic) cls += " " + ic;
          if (keptFocus) cls += " is-qin-focus";
          td.className = cls;
          td.textContent = idx == null ? "—" : String(idx);
          td.setAttribute("aria-label", idxLab + " " + key);
        }
      });

      /* 表頭／對角退出態隨資料刷新（換場後結構不變時） */
      const nos = qin.nos || [];
      tbl.querySelectorAll("th.qin-ch").forEach(function (th, idx) {
        const no = nos[idx + 1];
        th.classList.toggle("scratch", qinHorseScratched(qin, no));
      });
      const idxLabTh = tbl.querySelector("th.qin-rh.qin-idx-lab");
      if (idxLabTh) {
        const no0 = nos[0];
        idxLabTh.classList.toggle("scratch", qinHorseScratched(qin, no0));
      }
      tbl.querySelectorAll("th.qin-rh:not(.qin-idx-lab)").forEach(function (th, idx) {
        const no = nos[idx + 1];
        th.classList.toggle("scratch", qinHorseScratched(qin, no));
      });
      tbl.querySelectorAll("th.qin-h").forEach(function (th, idx) {
        const no = nos[idx];
        th.classList.toggle("scratch", qinHorseScratched(qin, no));
      });

      const legend = panel.querySelector(".qin-legend");
      if (legend) {
        const wrap = document.createElement("div");
        wrap.innerHTML = renderQinLegend();
        if (wrap.firstElementChild) legend.replaceWith(wrap.firstElementChild);
      }

      if (qinX) {
        qinX.scrollLeft = sl;
        qinX.scrollTop = st;
      }
      el.board.scrollTop = boardSt;
      qinFocusKey = keepFocus;
      if (keepFocus) setQinPairFocus(keepFocus, tbl);
    }
    function setQinMode(mode) {
      if (mode !== "qin" && mode !== "qpl") return;
      if (qinMode === mode) return;
      qinMode = mode;
      refreshQinPanel();
    }
    function bindQinModeSwitch() {
      const panel = document.getElementById("qinPanel");
      if (!panel || panel.dataset.modeBound === "1") return;
      panel.dataset.modeBound = "1";
      /* 整塊角標或圖例右側大號開關，任意點擊均切換（與角標聯動） */
      function toggleQinMode(ev) {
        const hit = ev.target && ev.target.closest
          ? (ev.target.closest(".qin-switch-cell") ||
             ev.target.closest("button.qin-mode-switch") ||
             ev.target.closest(".qin-legend-actions"))
          : null;
        if (!hit || !panel.contains(hit)) return;
        ev.preventDefault();
        ev.stopPropagation();
        setQinMode(qinMode === "qin" ? "qpl" : "qin");
      }
      panel.addEventListener("click", toggleQinMode);
    }
    /* 連贏格寬規矩：
       - 任何時候（含字體縮放後）首列與各數據列等寬均分
       - 畫出的列數 ≤14（含不足 12 匹時補成的 12 號）：等分鋪滿可用寬
       - >14 匹：鎖定首行／首列，橫滑看其餘；列寬仍等寬（按 14 匹＋首列密度） */
    var fitQinLock = false;
    function fitQinTableWidths() {
      if (fitQinLock) return;
      fitQinLock = true;
      try {
        document.querySelectorAll(".qin-panel").forEach(fitOneQinPanel);
      } finally {
        fitQinLock = false;
      }
    }
    function fitOneQinPanel(panel) {
        const tbl = panel.querySelector(".qin-tbl");
        const qinX = panel.querySelector(".qin-x");
        if (!tbl) return;
        const n = Number(tbl.getAttribute("data-n") || 0);
        if (n < 2) return;
        if (panel.closest(".desk-qin")) {
          fitDeskQinPanel(panel, tbl, qinX, n);
          return;
        }
        const colCount = n + 1; /* 首列馬號 + n 匹 */
        const raw = panel.clientWidth;
        if (raw < 40) return;
        const avail = Math.max(raw, 200);
        if (panel.dataset.qinAvail === String(avail) && panel.dataset.qinN === String(n)) return;
        panel.dataset.qinAvail = String(avail);
        panel.dataset.qinN = String(n);
        panel.style.removeProperty("--qin-row-h");
        let cell;
        let total;
        if (n <= QIN_FIT_N) {
          cell = avail / colCount;
          total = avail;
        } else {
          cell = Math.max(1, Math.floor(avail / (QIN_FIT_N + 1)));
          total = cell * colCount;
        }
        const titleW = cell; /* 與數據列同寬 */
        panel.style.setProperty("--qin-title-w", titleW + "px");
        panel.style.setProperty("--qin-cell", cell + "px");
        tbl.style.width = total + "px";
        tbl.style.minWidth = total + "px";
        tbl.style.height = "";
        const fs = cell >= 28 ? 12 : cell >= 24 ? 11 : 10;
        tbl.style.fontSize = fs + "px";
        if (qinX) {
          /* 約鎖 14 列可視高度，超出（如 20 匹）在格內豎滑，首行 sticky 才會生效 */
          const rowsVisible = Math.min(n, QIN_FIT_N);
          qinX.style.maxHeight = (cell * (rowsVisible + 1) + 2) + "px";
        }
    }
    /* 電腦右欄：12/13/14 匹鋪滿；20 匹及以上按 14 匹格子，左右上下拉動；其餘不上下拉。 */
    function fitDeskQinPanel(panel, tbl, qinX, n) {
        if (!qinX) return;
        const horses = Number(tbl.getAttribute("data-qin-horses") || 0);
        const colCount = n + 1;
        const rowCount = n + 1;
        qinX.classList.toggle("is-qin-pan", horses >= 20);
        qinX.classList.toggle("is-qin-xonly", horses > QIN_FIT_N && horses < 20);
        const availW = Math.floor(qinX.clientWidth);
        const availH = Math.floor(qinX.clientHeight);
        if (availW < 40 || availH < 40) {
          if (panel.dataset.qinWait !== "1") {
            panel.dataset.qinWait = "1";
            requestAnimationFrame(function () {
              panel.dataset.qinWait = "";
              fitDeskQinPanel(panel, tbl, qinX, n);
            });
          }
          return;
        }
        const key = horses + ":" + n + ":" + availW + "x" + availH;
        if (panel.dataset.qinFit === key) return;
        const prev = (panel.dataset.qinFit || "").split(":");
        const prevBox = (prev[2] || "").split("x");
        if (prev[0] === String(horses) && prev[1] === String(n) &&
            Math.abs(Number(prevBox[0]) - availW) < 24 &&
            Math.abs(Number(prevBox[1]) - availH) < 24) return;
        panel.dataset.qinFit = key;
        let cellW;
        let cellH;
        let totalW;
        let totalH;
        if (horses >= 12 && horses <= 14) {
          cellW = availW / colCount;
          cellH = availH / rowCount;
          totalW = availW;
          totalH = availH;
        } else if (horses >= 20) {
          cellW = Math.max(1, Math.floor(availW / (QIN_FIT_N + 1)));
          cellH = cellW;
          totalW = cellW * colCount;
          totalH = cellH * rowCount;
        } else if (horses > QIN_FIT_N) {
          cellW = Math.max(1, Math.floor(availW / (QIN_FIT_N + 1)));
          cellH = availH / rowCount;
          totalW = cellW * colCount;
          totalH = availH;
        } else {
          cellW = availW / colCount;
          cellH = Math.min(cellW, availH / rowCount);
          totalW = availW;
          totalH = cellH * rowCount;
        }
        panel.style.setProperty("--qin-title-w", cellW + "px");
        panel.style.setProperty("--qin-cell", cellW + "px");
        panel.style.setProperty("--qin-row-h", cellH + "px");
        tbl.style.width = totalW + "px";
        tbl.style.minWidth = totalW + "px";
        tbl.style.height = totalH + "px";
        /* 邊線會讓表比視口高出幾像素。不滿 20 匹時收回去，避免最後一行被裁、也避免冒出豎向滾動。 */
        if (horses < 20) {
          const extraH = tbl.offsetHeight - availH;
          const extraW = tbl.offsetWidth - availW;
          if (extraH > 0) {
            cellH = Math.max(1, cellH - extraH / rowCount);
            panel.style.setProperty("--qin-row-h", cellH + "px");
            totalH = horses >= 12 && horses <= 14 ? availH : cellH * rowCount;
            tbl.style.height = totalH + "px";
          }
          if (extraW > 0 && horses <= QIN_FIT_N) {
            cellW = Math.max(1, cellW - extraW / colCount);
            panel.style.setProperty("--qin-title-w", cellW + "px");
            panel.style.setProperty("--qin-cell", cellW + "px");
            tbl.style.width = availW + "px";
            tbl.style.minWidth = availW + "px";
          }
        }
        const edge = Math.min(cellW, cellH);
        tbl.style.fontSize = (edge >= 28 ? 12 : edge >= 24 ? 11 : 10) + "px";
    }
    /* 輕點連贏格：同座標賠率／指數雙邊高亮提醒 */
    let qinFocusKey = "";
    function clearQinPairFocus(tbl) {
      const root = tbl || document.querySelector("#qinPanel .qin-tbl");
      if (!root) return;
      root.querySelectorAll(".qin-c.is-qin-focus").forEach(function (el) {
        el.classList.remove("is-qin-focus");
      });
      qinFocusKey = "";
    }
    function setQinPairFocus(key, tbl) {
      const root = tbl || document.querySelector("#qinPanel .qin-tbl");
      if (!root || !key) return;
      clearQinPairFocus(root);
      const nodes = root.querySelectorAll('.qin-c[data-qin-key="' + key + '"]');
      if (!nodes.length) return;
      nodes.forEach(function (el) { el.classList.add("is-qin-focus"); });
      qinFocusKey = key;
    }
    function bindQinPairFocus() {
      document.querySelectorAll(".qin-tbl").forEach(function (tbl) {
        const qinX = tbl.closest(".qin-x");
        if (qinFocusKey && tbl.getAttribute("data-qin-mode") === (qinMode || "qin")) setQinPairFocus(qinFocusKey, tbl);
        if (tbl.dataset.focusBound === "1") return;
        tbl.dataset.focusBound = "1";
        let tapMoved = false;
        if (qinX) {
          qinX.addEventListener("touchstart", function () { tapMoved = false; }, { passive: true });
          qinX.addEventListener("touchmove", function () { tapMoved = true; }, { passive: true });
        }
        function onActivate(cell) {
          if (!cell) return;
          if (cell.getAttribute("data-qin-scratch") === "1" || cell.classList.contains("scratch")) return;
          const key = cell.getAttribute("data-qin-key");
          if (!key) return;
          if (qinFocusKey === key && cell.closest(".qin-tbl") === tbl) clearQinPairFocus(tbl);
          else setQinPairFocus(key, tbl);
        }
        tbl.addEventListener("click", function (ev) {
          if (tapMoved) return;
          const cell = ev.target && ev.target.closest ? ev.target.closest("td.qin-c[data-qin-key]") : null;
          if (!cell || !tbl.contains(cell)) return;
          onActivate(cell);
        });
        tbl.addEventListener("keydown", function (ev) {
          if (ev.key !== "Enter" && ev.key !== " ") return;
          const cell = ev.target && ev.target.closest ? ev.target.closest("td.qin-c[data-qin-key]") : null;
          if (!cell || !tbl.contains(cell)) return;
          ev.preventDefault();
          onActivate(cell);
        });
      });
    }

    /* 豎向觸邊 1:1 帶頁；松手短慣性且可被新觸摸立刻打斷；橫向觸邊只擋回彈 */
    function bindQinOverscrollGuard() {
      const qinX = document.getElementById("qinX");
      const wrap = el.board;
      if (!qinX || !wrap || qinX.dataset.overscrollBound === "1") return;
      qinX.dataset.overscrollBound = "1";

      let startX = 0;
      let startY = 0;
      let lastY = 0;
      let axis = "";
      let samples = [];
      let wrapInertiaRaf = 0;
      let inertiaVel = 0;
      const DECEl = 0.994;

      function stopWrapInertia() {
        if (!wrapInertiaRaf) return;
        cancelAnimationFrame(wrapInertiaRaf);
        wrapInertiaRaf = 0;
        inertiaVel = 0;
      }

      function pushSample(y, t) {
        samples.push({ y: y, t: t });
        while (samples.length > 1 && t - samples[0].t > 80) samples.shift();
      }

      function sampleFingerVel() {
        if (samples.length < 2) return 0;
        const a = samples[0];
        const b = samples[samples.length - 1];
        const dt = b.t - a.t;
        if (dt < 12) return 0;
        return (b.y - a.y) / dt;
      }

      function startWrapInertia(fingerVelY) {
        stopWrapInertia();
        let v = fingerVelY;
        if (v > 2.2) v = 2.2;
        else if (v < -2.2) v = -2.2;
        if (Math.abs(v) < 0.08) return;
        inertiaVel = v;
        let prev = performance.now();
        function step(now) {
          const dt = Math.min(34, Math.max(0, now - prev));
          prev = now;
          v *= Math.pow(DECEl, dt);
          inertiaVel = v;
          wrap.scrollTop -= v * dt;
          if (Math.abs(v) > 0.04) wrapInertiaRaf = requestAnimationFrame(step);
          else {
            wrapInertiaRaf = 0;
            inertiaVel = 0;
          }
        }
        wrapInertiaRaf = requestAnimationFrame(step);
      }

      /* 整頁任意新觸摸／滾輪立刻打斷慣性，避免頂掉用戶新操作 */
      wrap.addEventListener("touchstart", stopWrapInertia, { passive: true, capture: true });
      wrap.addEventListener("pointerdown", stopWrapInertia, { passive: true, capture: true });
      wrap.addEventListener("wheel", stopWrapInertia, { passive: true, capture: true });

      qinX.addEventListener("touchstart", function (ev) {
        stopWrapInertia();
        axis = "";
        samples = [];
        if (!ev.touches || !ev.touches[0]) return;
        startX = ev.touches[0].clientX;
        startY = ev.touches[0].clientY;
        lastY = startY;
        pushSample(startY, performance.now());
      }, { passive: true });

      qinX.addEventListener("touchmove", function (ev) {
        if (!ev.touches || !ev.touches[0]) return;
        const x = ev.touches[0].clientX;
        const y = ev.touches[0].clientY;
        const now = performance.now();
        const dx = x - startX;
        const dy = y - startY;
        const deltaY = y - lastY;
        lastY = y;
        pushSample(y, now);

        /* 慣性進行中一旦再拖，立刻交出控制權 */
        if (wrapInertiaRaf) stopWrapInertia();

        if (!axis) {
          if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
          axis = Math.abs(dx) > Math.abs(dy) ? "h" : "v";
        }

        const maxL = Math.max(0, qinX.scrollWidth - qinX.clientWidth);
        const maxT = Math.max(0, qinX.scrollHeight - qinX.clientHeight);
        const sl = qinX.scrollLeft;
        const st = qinX.scrollTop;

        if (axis === "h") {
          if ((sl <= 0 && dx > 0) || (sl >= maxL - 0.5 && dx < 0)) ev.preventDefault();
          return;
        }

        const atTop = st <= 0;
        const atBottom = st >= maxT - 0.5;
        if ((atTop && deltaY > 0) || (atBottom && deltaY < 0)) {
          wrap.scrollTop -= deltaY;
          ev.preventDefault();
        }
      }, { passive: false });

      qinX.addEventListener("touchend", function () {
        const maxT = Math.max(0, qinX.scrollHeight - qinX.clientHeight);
        const st = qinX.scrollTop;
        const atTop = st <= 0;
        const atBottom = st >= maxT - 0.5;
        const vel = sampleFingerVel();
        /* 僅在手指仍觸邊松手時給很短續滑；不再把表內原生慣性自動甩到整頁 */
        if (axis === "v" && ((atTop && vel > 0.1) || (atBottom && vel < -0.1))) {
          startWrapInertia(vel * 0.85);
        }
        samples = [];
      }, { passive: true });
      qinX.addEventListener("touchcancel", function () {
        samples = [];
        stopWrapInertia();
      }, { passive: true });

      qinX.addEventListener("wheel", function (ev) {
        stopWrapInertia();
        const maxT = Math.max(0, qinX.scrollHeight - qinX.clientHeight);
        const st = qinX.scrollTop;
        const atTop = st <= 0;
        const atBottom = st >= maxT - 0.5;
        if ((atTop && ev.deltaY < 0) || (atBottom && ev.deltaY > 0)) {
          wrap.scrollTop += ev.deltaY;
          ev.preventDefault();
        }
      }, { passive: false });
    }

    /* 豎向：board-head-pin CSS sticky；橫向：board-head-x.scrollLeft 跟隨 board-x（無 transform） */
    let headScrollBound = false;
    function syncHeadScrollLeft() {
      const body = el.boardX;
      const headX = el.boardHeadX;
      if (!body || !headX) return;
      const sl = body.scrollLeft || 0;
      if (headX.scrollLeft !== sl) headX.scrollLeft = sl;
    }
    function bindHorseHeadScroll() {
      if (!el.boardX || !el.boardHeadX) return;
      if (!headScrollBound) {
        headScrollBound = true;
        el.boardX.addEventListener("scroll", syncHeadScrollLeft, { passive: true });
      }
      syncHeadScrollLeft();
    }

    function renderBoard() {
      const hot = bestOdds();
      const rows = sortedRows();
      const sl = el.boardX ? el.boardX.scrollLeft : 0;
      const st = el.board.scrollTop;
      const lockHead =
        '<div class="lock-cluster">' +
          '<div class="cell pin-id head-split' + headOn("no") + '">' +
            headBtn("no", "馬名｜馬號", false) + sortHit("no") +
          "</div>" +
          '<div class="cell pin-odds' + headOn("draw") + '">' +
            '<div class="odds-labs">' + headStatic("獨贏") + headStatic("位置") + "</div>" +
            '<button type="button" class="draw-sort sortable' + (sortKey === "draw" ? " on" : "") +
            '" data-sort="draw" aria-sort="' +
            (sortKey === "draw" ? (sortDir > 0 ? "ascending" : "descending") : "none") +
            '"><span class="draw-lab"><span>檔</span><span>位</span></span>' +
            sortIco("draw") + "</button></div></div>";
      const scrollCols = activeScrollCols();
      const scrollHeadCells = scrollCols.map((c) => {
        let peekCls = "";
        let peekHtml = "";
        if (scrollColHasPopupHint(c.key)) {
          peekCls = " has-cell-peek";
          peekHtml = '<span class="cell-peek" aria-hidden="true"></span>';
        }
        return '<div class="cell ' + c.cls + headOn(c.key) + peekCls + '">' +
          headBtn(c.key, c.label) + peekHtml + "</div>";
      }).join("");
      const head =
        '<div class="hrow head">' +
          lockHead +
          '<div class="board-head-x" id="boardHeadX">' +
            '<div class="head-scroll-inner">' + scrollHeadCells + "</div>" +
          "</div>" +
        "</div>";

      const jtBestWin = jtBestCollabWinNos();
      const body = rows.map((r, i) => {
        const alt = i % 2 ? " alt" : "";
        const scratch = r.scratched ? " scratched" : "";
        const mark = getRowMark(r.no);
        const markCls = mark === 1 ? " mark-1" : mark === 2 ? " mark-2" : "";
        const winHot = !r.scratched && r.win === hot.minW ? " hot" : "";
        const plaHot = !r.scratched && r.place === hot.minP ? " hot" : "";
        const odds = r.scratched || r.win == null
          ? '<div class="odds"><span class="na">—</span></div>'
          : '<div class="odds">' +
              oddsLineHtml("win", r.win, "win", winHot, r.winTick, r._winTickFresh) +
              oddsLineHtml("pla", r.place, "place", plaHot, r.placeTick, r._placeTickFresh) +
            "</div>";
        const name = '<span class="hname">' + esc(r.name) + "</span>";
        const rsChip = runStyleChipHtml(r.runStyle);
        const lock =
          '<div class="lock-cluster">' +
            '<div class="cell pin-id' + colOn("no") + '" data-no="' + esc(r.no) + '" role="button" tabindex="0" aria-label="查看 ' + esc(r.name) + ' 詳情">' + silkTag(r) +
            '<span class="hno"><span>' + esc(r.no) + "</span></span>" +
            jtInitialsHtml(r) +
            name + rsChip + "</div>" +
            '<div class="cell odds pin-odds' + colOn("draw") + '">' + odds +
            '<div class="draw-flag-col">' +
              renderRowFlag(r.no, mark) +
              '<span class="draw-no"><span>' + esc(r.draw) + "</span></span>" +
            "</div></div>" +
          "</div>";
        const cells = scrollCols.map((c) => {
          let openAttr = "";
          if (c.key === "water" || c.key === "flow") {
            openAttr = ' data-open="water" role="button" tabindex="0" aria-label="查看 ' + esc(r.name) + ' 水位／流量詳情"';
          } else if ((c.key === "jockey" || c.key === "trainer") && !r.scratched) {
            openAttr = ' data-open="jtCollab" data-jt-no="' + esc(r.no) +
              '" role="button" tabindex="0" aria-label="查看 ' + esc(r.name) + ' 騎練合作戰績"';
          } else if (c.key === "synthReview" && !r.scratched) {
            openAttr = ' data-open="synthReview" data-synth-review-no="' + esc(r.no) +
              '" role="button" tabindex="0" aria-label="查看 ' + esc(r.name) + ' 綜合評述與筆記"';
          }
          const fin = finishOfRunner(r);
          const top4 = raceHasPayout(currentMeet()) && fin != null && fin >= 1 && fin <= 4;
          let extraCls = "";
          let wmHtml = "";
          if (top4 && c.key === "hw") {
            extraCls = " finish-wm-host finish-pos-" + fin;
            wmHtml =
              '<span class="finish-wm is-' + fin + '" aria-hidden="true">' +
                '<b class="finish-wm-num">' + fin + "</b>" +
              "</span>";
          } else if (top4 && c.key === "jockey") {
            extraCls = " finish-wm-pair";
          }
          if ((c.key === "jockey" || c.key === "trainer") && !r.scratched && jtBestWin[String(r.no)]) {
            extraCls += " is-jt-best-win";
          }
          return '<div class="cell ' + c.cls + colOn(c.key) + extraCls + '"' + openAttr + ">" +
            wmHtml + cellValue(c, r) + "</div>";
        }).join("");
        return '<div class="hrow' + alt + scratch + markCls + '" data-no="' + esc(r.no) + '">' + lock + cells + "</div>";
      }).join("");

      el.boardMain.innerHTML =
        '<div class="board-horses" id="boardHorses">' +
          '<div class="board-head-pin" id="boardHead">' + head + "</div>" +
          '<div class="board-x" id="boardX">' + body + "</div>" +
        "</div>" +
        renderQinPanelHtml() +
        renderBoardSpeedMapHtml();
      el.boardX = document.getElementById("boardX");
      el.boardHeadX = document.getElementById("boardHeadX");
      headScrollBound = false;
      fitScrollColWidths();
      syncDeskQin();
      document.documentElement.dataset.qinDesk = document.documentElement.classList.contains("is-desk") ? "1" : "0";
      fitQinTableWidths();
      if (el.boardX) el.boardX.scrollLeft = sl;
      syncHeadScrollLeft();
      el.board.scrollTop = st;

      renderCapsuleBodies();
      fillBoardSpeedMap();

      document.querySelectorAll("#board [data-sort]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const key = btn.getAttribute("data-sort");
          if (!key || key === "name" || key === "place" || key === "win" || key === "drawWinPct") return;
          if (sortKey === key) sortDir = -sortDir;
          else { sortKey = key; sortDir = 1; }
          renderBoard();
        });
      });
      bindWaterSheetOpens();
      bindSynthReviewOpens();
      bindSpeedMapOpens();
      bindJtCollabOpens();
      bindHorseSheetOpens();
      bindHorseHeadScroll();
      bindRowFlags();
      bindTipNotes();
      bindQinOverscrollGuard();
      bindQinPairFocus();
      bindQinModeSwitch();
      if (isWaterSheetOpen()) {
        syncWaterSheetTop();
        fillWaterSheet();
      }
      if (typeof isSpeedMapSheetOpen === "function" && isSpeedMapSheetOpen()) {
        syncSpeedMapSheetTop();
      }
    }

    function applyRowMarkClass(row, mark) {
      if (!row) return;
      row.classList.remove("mark-1", "mark-2");
      if (mark === 1) row.classList.add("mark-1");
      else if (mark === 2) row.classList.add("mark-2");
    }
    function bindRowFlags() {
      const root = document.getElementById("boardX");
      if (!root || root.dataset.flagBound === "1") return;
      root.dataset.flagBound = "1";
      root.addEventListener("click", function (ev) {
        const btn = ev.target && ev.target.closest ? ev.target.closest("button.row-flag[data-no]") : null;
        if (!btn || !root.contains(btn)) return;
        ev.preventDefault();
        ev.stopPropagation();
        const no = btn.getAttribute("data-no");
        if (no == null || no === "") return;
        const mark = cycleRowMark(no);
        btn.setAttribute("data-mark", String(mark));
        btn.setAttribute("aria-pressed", mark ? "true" : "false");
        btn.setAttribute(
          "aria-label",
          mark === 1 ? "黃標，再點改綠標" : mark === 2 ? "綠標，再點取消" : "標記此馬"
        );
        const row = btn.closest(".hrow");
        applyRowMarkClass(row, mark);
      });
    }

    applyColFitRule();
    bindCapsuleRail();
    bindTimeScrub();
    renderPills();
    renderMeta();
    renderBoard();
    syncInsightStickyHeight();
    /* 賽事狀態燈隨時間推進刷新（日曆預覽中亦由 renderMeta 分支處理） */
    try {
      window.setInterval(function () {
        if (typeof renderMeta === "function") renderMeta();
      }, 30000);
    } catch (e) {}
    /* 無實時賠率時：?demoOddsTick=1 自動演示刷新呼吸；控制台也可調 window.simulateOddsTickRefresh() */
    try {
      window.simulateOddsTickRefresh = simulateOddsTickRefresh;
      window.resolveRaceStatus = resolveRaceStatus;
      const q = new URLSearchParams(location.search || "");
      if (q.get("demoOddsTick") === "1" || q.get("demoOdds") === "1") {
        window.setTimeout(function () { simulateOddsTickRefresh(); }, 500);
        window.setInterval(function () { simulateOddsTickRefresh(); }, 4200);
      }
    } catch (e) {}
    if (el.sheetClose) {
      el.sheetClose.addEventListener("click", closeHorseSheet);
    }
    if (el.sheetMarks) {
      el.sheetMarks.addEventListener("click", function (ev) {
        const no = el.sheetNo ? el.sheetNo.textContent : "";
        if (!no) return;
        const rNow = function () {
          return currentRunners().find(function (x) { return String(x.no) === String(no); });
        };
        if (ev.target.closest("[data-hs-flag]")) {
          ev.preventDefault();
          const mark = cycleRowMark(no);
          const row = document.querySelector('#boardX .hrow[data-no="' + no + '"]');
          applyRowMarkClass(row, mark);
          const btn = row && row.querySelector("button.row-flag");
          if (btn) {
            btn.setAttribute("data-mark", String(mark));
            btn.setAttribute("aria-pressed", mark ? "true" : "false");
          }
          paintHorseMarks(rNow());
          return;
        }
        if (ev.target.closest("[data-hs-tip]")) {
          ev.preventDefault();
          if (!toggleTipNote(no)) return;
          renderBoard();
          paintHorseMarks(rNow());
        }
      });
    }
    window.addEventListener("beforeunload", function (ev) {
      if (!hsNoteDirty()) return;
      ev.preventDefault();
      ev.returnValue = "";
    });
    if (el.waterSheetClose) {
      el.waterSheetClose.addEventListener("click", closeWaterSheet);
    }
    window.addEventListener("resize", function () {
      if (isWaterSheetOpen()) syncWaterSheetTop();
      if (typeof isSpeedMapSheetOpen === "function" && isSpeedMapSheetOpen()) syncSpeedMapSheetTop();
      if (typeof syncRaceMetaScroll === "function") syncRaceMetaScroll();
      if (typeof syncInsightStickyHeight === "function") syncInsightStickyHeight();
    });
    /* 賽期快照（HKJC Fixture；日後可接 API） */
    const RACE_FIXTURES = [{"date":"2026-09-23","course":"HV","session":"night","time":"18:40","track":"草地","klass":"五班","going":"好地","dist":"1650"},{"date":"2026-10-01","course":"ST","session":"day","time":"13:00","track":"草地","klass":"四班","going":"好地","dist":"1400"},{"date":"2026-10-04","course":"ST","session":"day","time":"12:30","track":"全天候","klass":"五班","going":"封地","dist":"1650"},{"date":"2026-10-07","course":"HV","session":"night","time":"19:15","track":"草地","klass":"四班","going":"好地","dist":"1200"},{"date":"2026-10-11","course":"ST","session":"day","time":"13:00","track":"草地","klass":"三班","going":"好地","dist":"1600"},{"date":"2026-10-14","course":"HV","session":"night","time":"19:15","track":"草地","klass":"五班","going":"好地","dist":"1650"},{"date":"2026-10-19","course":"ST","session":"day","time":"13:15","track":"草地","klass":"四班","going":"好地","dist":"1200"},{"date":"2026-10-21","course":"HV","session":"night","time":"19:15","track":"草地","klass":"四班","going":"好地","dist":"1800"},{"date":"2026-10-25","course":"ST","session":"day","time":"12:45","track":"草地","klass":"三班","going":"好地","dist":"1400"},{"date":"2026-10-28","course":"ST","session":"night","time":"19:15","track":"全天候","klass":"四班","going":"封地","dist":"1200"},{"date":"2026-11-01","course":"HV","session":"day","time":"13:00","track":"草地","klass":"五班","going":"好地","dist":"1000"},{"date":"2026-11-04","course":"HV","session":"night","time":"19:15","track":"草地","klass":"四班","going":"好地","dist":"1650"},{"date":"2026-11-08","course":"ST","session":"day","time":"13:00","track":"草地","klass":"三班","going":"好地","dist":"1600"},{"date":"2026-11-11","course":"HV","session":"night","time":"19:15","track":"草地","klass":"五班","going":"好地","dist":"1200"},{"date":"2026-11-14","course":"ST","session":"day","time":"12:30","track":"全天候","klass":"四班","going":"封地","dist":"1650"},{"date":"2026-11-18","course":"HV","session":"night","time":"19:15","track":"草地","klass":"四班","going":"好地","dist":"1650"},{"date":"2026-11-22","course":"ST","session":"day","time":"13:00","track":"草地","klass":"三班","going":"好地","dist":"1400"},{"date":"2026-11-25","course":"HV","session":"night","time":"19:15","track":"草地","klass":"五班","going":"好地","dist":"1200"},{"date":"2026-11-26","course":"HV","session":"night","time":"18:40","track":"草地","klass":"五班","going":"好地","dist":"1650"},{"date":"2026-11-29","course":"ST","session":"day","time":"13:15","track":"草地","klass":"四班","going":"好地","dist":"1800"},{"date":"2026-12-02","course":"HV","session":"night","time":"19:15","track":"草地","klass":"四班","going":"好地","dist":"1650"},{"date":"2026-12-06","course":"ST","session":"day","time":"13:00","track":"草地","klass":"三班","going":"好地","dist":"1600"},{"date":"2026-12-09","course":"HV","session":"night","time":"19:15","track":"草地","klass":"五班","going":"好地","dist":"1200"},{"date":"2026-12-13","course":"ST","session":"day","time":"12:45","track":"全天候","klass":"四班","going":"封地","dist":"1200"},{"date":"2026-12-16","course":"HV","session":"night","time":"19:15","track":"草地","klass":"四班","going":"好地","dist":"1650"},{"date":"2026-12-20","course":"ST","session":"day","time":"13:00","track":"草地","klass":"三班","going":"好地","dist":"1400"},{"date":"2026-12-23","course":"HV","session":"night","time":"19:15","track":"草地","klass":"五班","going":"好地","dist":"1800"},{"date":"2026-12-26","course":"ST","session":"day","time":"13:00","track":"草地","klass":"四班","going":"好地","dist":"1600"}];
    const OVERSEAS_FIXTURES = [{"date": "2026-09-27", "region": "UK", "venue": "ASC", "venueLabel": "雅士谷", "time": "19:10", "track": "草地", "klass": "Listed", "going": "好地", "dist": "1600"}, {"date": "2026-10-03", "region": "AU", "venue": "RAN", "venueLabel": "蘭域", "time": "12:30", "track": "草地", "klass": "G1", "going": "好地", "dist": "1400"}, {"date": "2026-10-05", "region": "UK", "venue": "NBY", "venueLabel": "紐百利", "time": "20:05", "track": "草地", "klass": "Handicap", "going": "好地", "dist": "1200"}, {"date": "2026-10-11", "region": "FR", "venue": "LON", "venueLabel": "隆尚", "time": "19:45", "track": "草地", "klass": "G2", "going": "好地", "dist": "1600"}, {"date": "2026-10-18", "region": "AU", "venue": "CAU", "venueLabel": "哥爾菲", "time": "13:15", "track": "草地", "klass": "G1", "going": "好地", "dist": "2000"}, {"date": "2026-10-25", "region": "UK", "venue": "ASC", "venueLabel": "雅士谷", "time": "21:00", "track": "草地", "klass": "G1", "going": "好地", "dist": "2400"}, {"date": "2026-11-01", "region": "AE", "venue": "MEY", "venueLabel": "美丹", "time": "19:30", "track": "泥地", "klass": "G2", "going": "快地", "dist": "1600"}, {"date": "2026-11-08", "region": "AU", "venue": "FLEM", "venueLabel": "費明頓", "time": "12:45", "track": "草地", "klass": "G1", "going": "好地", "dist": "3200"}, {"date": "2026-11-15", "region": "FR", "venue": "CHA", "venueLabel": "尚蒂伊", "time": "20:20", "track": "草地", "klass": "G1", "going": "好地", "dist": "2100"}, {"date": "2026-11-22", "region": "UK", "venue": "HAY", "venueLabel": "希斯園", "time": "19:55", "track": "草地", "klass": "G3", "going": "好地", "dist": "1400"}, {"date": "2026-11-29", "region": "AU", "venue": "RAN", "venueLabel": "蘭域", "time": "13:00", "track": "草地", "klass": "G1", "going": "好地", "dist": "1600"}, {"date": "2026-12-06", "region": "AE", "venue": "MEY", "venueLabel": "美丹", "time": "20:10", "track": "泥地", "klass": "G1", "going": "快地", "dist": "1900"}, {"date": "2026-12-13", "region": "UK", "venue": "KEL", "venueLabel": "京士頓", "time": "19:40", "track": "全天候", "klass": "Handicap", "going": "標準", "dist": "1400"}, {"date": "2026-12-20", "region": "FR", "venue": "DEA", "venueLabel": "多維爾", "time": "18:50", "track": "草地", "klass": "Listed", "going": "好地", "dist": "1500"}];
    const COURSE_LABEL = { ST: "沙田", HV: "跑馬地" };
    const COURSE_SHORT = { ST: "田", HV: "谷" };
    const SESSION_LABEL = { day: "日馬", night: "夜馬" };

    function activeFixtureList() {
      return raceCalScope === "os" ? OVERSEAS_FIXTURES : RACE_FIXTURES;
    }
    function fixtureMarkClass(f) {
      if (!f) return "";
      if (f.region) {
        const r = String(f.region).toUpperCase();
        if (r === "UK") return "os-uk";
        if (r === "AU") return "os-au";
        if (r === "FR") return "os-fr";
        if (r === "AE") return "os-ae";
        return "os-uk";
      }
      if (f.course === "ST" && f.session === "night") return "st-night";
      if (f.course === "HV" && f.session === "day") return "hv-day";
      if (f.course === "HV") return "hv-night";
      return "st-day";
    }
    function fixturesOnDate(iso) {
      return activeFixtureList().filter(function (f) { return f.date === iso; });
    }
    function formatMenuDate(iso) {
      const p = String(iso || "").split("-");
      if (p.length !== 3) return "—";
      const y = Number(p[0]);
      const m = Number(p[1]);
      const d = Number(p[2]);
      if (!y || !m || !d) return "—";
      const wd = WEEKDAY_SHORT[new Date(y, m - 1, d).getDay()] || "";
      /* 緊湊單行，方便菜單縮窄 */
      return y + "/" + m + "/" + d + (wd ? (" " + wd) : "");
    }
    function fixtureTagText(list) {
      if (!list || !list.length) return "賽日";
      const f = list[0];
      if (f.venueLabel || f.region) {
        return (f.venueLabel || f.venue || "外地") + (f.region ? ("·" + f.region) : "");
      }
      const sess = SESSION_LABEL[f.session] || "";
      return (COURSE_LABEL[f.course] || f.course) + "·" + sess;
    }
    function defaultFixtureTime(f) {
      if (f && f.time) return f.time;
      if (!f) return "—";
      if (f.region) return "19:30";
      return f.session === "night" ? "19:15" : "13:00";
    }
    function formatFixtureMetaLine(f) {
      if (!f || !f.date) return "該日暫無賽事";
      const p = String(f.date).split("-");
      const md = (p.length === 3)
        ? (String(Number(p[2])) + "/" + String(Number(p[1])))
        : "";
      const wd = (p.length === 3)
        ? (WEEKDAY_SHORT[new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).getDay()] || "")
        : "";
      const time = defaultFixtureTime(f);
      if (f.region || f.venueLabel) {
        return [md, wd, time, f.venueLabel || f.venue || "外地", f.track || "草地", f.klass || "—", (f.dist || "").toString().replace(/米$/, ""), f.going || "—"]
          .filter(function (x) { return x != null && String(x).trim() !== ""; })
          .join(" ");
      }
      const trackRaw = f.track || (f.course === "ST" && f.session === "night" ? "全天候" : "草地");
      let surface = trackRaw;
      if (trackRaw === "草地") {
        surface = (f.course === "HV") ? "谷草" : "田草";
      }
      const klass = f.klass || "";
      const dist = (f.dist || "").toString().replace(/米$/, "");
      const going = f.going || (trackRaw === "全天候" ? "封地" : "好地");
      return [md, wd, time, surface, klass, dist, going]
        .filter(function (x) { return x != null && String(x).trim() !== ""; })
        .join(" ");
    }
    /* 由已載入會議首場整理成 j18 場次信息樣式 */
    function formatMeetingRaceMetaLine(meet, race) {
      return formatRaceInfoLine(meet && meet.date, race, meet);
    }
    function nearestFixtureDate(fromIso) {
      const dates = [];
      const seen = {};
      activeFixtureList().forEach(function (f) {
        if (!seen[f.date]) { seen[f.date] = 1; dates.push(f.date); }
      });
      dates.sort();
      if (!dates.length) return fromIso || null;
      const today = fromIso || new Date().toISOString().slice(0, 10);
      let best = dates[0];
      for (let i = 0; i < dates.length; i++) {
        if (dates[i] <= today) best = dates[i];
        else break;
      }
      return best;
    }
    function ensureMeetingSnapshot() {
      if (!meetingSnapshotHk && MEETING && MEETING.date) {
        try { meetingSnapshotHk = JSON.parse(JSON.stringify(MEETING)); } catch (e) { meetingSnapshotHk = MEETING; }
      }
    }
    function syncCalScopeSwitch() {
      const btn = document.getElementById("raceCalScopeSwitch");
      if (!btn) return;
      btn.setAttribute("data-cal-scope", raceCalScope);
      btn.setAttribute("aria-checked", raceCalScope === "os" ? "true" : "false");
      const legHk = document.getElementById("raceCalLegendHk");
      const legOs = document.getElementById("raceCalLegendOs");
      if (legHk) {
        if (raceCalScope === "hk") legHk.removeAttribute("hidden");
        else legHk.setAttribute("hidden", "");
      }
      if (legOs) {
        if (raceCalScope === "os") legOs.removeAttribute("hidden");
        else legOs.setAttribute("hidden", "");
      }
    }
    function previewSelectedFixtureMeta() {
      if (!raceCalSelected) {
        setRaceMetaText("該日暫無賽事");
        applyRaceStatus(RACE_STATUS.wait);
        return;
      }
      const snap = meetingSnapshotHk || MEETING;
      if (raceCalScope === "hk" && snap && snap.date === raceCalSelected && snap.races && snap.races.length) {
        const race0 = snap.races[0];
        setRaceMetaText(formatRaceInfoLine(snap.date, race0, snap));
        applyRaceStatus(resolveRaceStatus({
          race: race0,
          dateIso: snap.date,
          timeStr: race0 && (race0.time || race0.meta)
        }));
        return;
      }
      const list = fixturesOnDate(raceCalSelected);
      if (!list.length) {
        setRaceMetaText("該日暫無賽事");
        applyRaceStatus(RACE_STATUS.wait);
        return;
      }
      const f = list[0];
      setRaceMetaText(formatFixtureMetaLine(f));
      applyRaceStatus(resolveRaceStatus({
        race: f,
        dateIso: f.date,
        timeStr: f.time || defaultFixtureTime(f)
      }));
    }
    function buildStubMeeting(iso, f) {
      const p = String(iso).split("-");
      const wdFull = WEEKDAY_LABEL[new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).getDay()] || "";
      const isOs = raceCalScope === "os";
      const meta = formatFixtureMetaLine(f || { date: iso });
      return {
        date: iso,
        y: p[0],
        m: p[1],
        d: p[2],
        weekday: wdFull.replace("星期", "周"),
        courseLabel: isOs ? ((f && (f.venueLabel || f.venue)) || "外地") : ((f && COURSE_LABEL[f.course]) || ""),
        scope: raceCalScope,
        source: isOs ? "HKJC overseas fixture stub（日後接外馬排位 API）" : "HKJC local fixture stub（日後接排位 API）",
        races: [{
          num: 1,
          name: isOs ? ((f && f.venueLabel) || "外地賽事") : "賽事資料載入中",
          time: defaultFixtureTime(f),
          meta: meta,
          runners: []
        }]
      };
    }
    function loadMeetingForDate(iso) {
      if (!iso) return;
      ensureMeetingSnapshot();
      raceCalPreviewActive = false;
      if (raceCalScope === "hk" && meetingSnapshotHk && meetingSnapshotHk.date === iso) {
        applyMeeting(JSON.parse(JSON.stringify(meetingSnapshotHk)));
        return;
      }
      const list = fixturesOnDate(iso);
      applyMeeting(buildStubMeeting(iso, list[0] || { date: iso }));
    }


    function syncMenuRaceDate() {
      const iso = raceCalSelected || nearestFixtureDate((MEETING && MEETING.date) || null);
      raceCalSelected = iso;
      const val = document.getElementById("menuRaceDateVal");
      if (val) val.textContent = formatMenuDate(iso);
      if (iso) {
        const p = iso.split("-");
        raceCalViewY = Number(p[0]);
        raceCalViewM = Number(p[1]);
      }
    }

    function renderRaceCalendar() {
      const title = document.getElementById("raceCalTitle");
      const grid = document.getElementById("raceCalGrid");
      if (!grid) return;
      if (title) title.textContent = raceCalViewY + "年" + raceCalViewM + "月";
      syncCalScopeSwitch();
      if (raceCalPreviewActive) previewSelectedFixtureMeta();
      const first = new Date(raceCalViewY, raceCalViewM - 1, 1);
      const startPad = first.getDay(); /* 0=Sun */
      const daysInMonth = new Date(raceCalViewY, raceCalViewM, 0).getDate();
      const prevDays = new Date(raceCalViewY, raceCalViewM - 1, 0).getDate();
      let html = "";
      const total = 42;
      for (let i = 0; i < total; i++) {
        let y = raceCalViewY, m = raceCalViewM, d, mute = false;
        if (i < startPad) {
          d = prevDays - startPad + i + 1;
          m = raceCalViewM - 1;
          if (m < 1) { m = 12; y -= 1; }
          mute = true;
        } else if (i >= startPad + daysInMonth) {
          d = i - (startPad + daysInMonth) + 1;
          m = raceCalViewM + 1;
          if (m > 12) { m = 1; y += 1; }
          mute = true;
        } else {
          d = i - startPad + 1;
        }
        const iso = y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
        const list = mute ? [] : fixturesOnDate(iso);
        const isRace = list.length > 0;
        const sel = iso === raceCalSelected;
        const marks = list.map(function (f) {
          return '<i class="' + fixtureMarkClass(f) + '"></i>';
        }).join("");
        html += '<button type="button" class="cal-cell' +
          (mute ? " mute" : "") +
          (isRace ? " race" : "") +
          (sel ? " is-selected" : "") +
          '" data-iso="' + iso + '"' +
          (isRace ? "" : " disabled") +
          '><span class="d">' + d + '</span><span class="marks">' + marks + "</span></button>";
      }
      grid.innerHTML = html;
      grid.querySelectorAll(".cal-cell.race").forEach(function (btn) {
        btn.addEventListener("click", function () {
          raceCalSelected = btn.getAttribute("data-iso");
          syncMenuRaceDate();
          previewSelectedFixtureMeta();
          renderRaceCalendar();
        });
      });
    }

    function boardOverlayAnchorTop() {
      /* fixed 彈層用視口座標。insight／膠囊不 zoom，以其底邊＝馬匹列表頂；
         勿用 #boardMain.getBoundingClientRect().top（CSS zoom 放大後會偏高遮住膠囊）。 */
      const pin = document.getElementById("insightPin");
      if (pin) return Math.max(0, Math.round(pin.getBoundingClientRect().bottom));
      const main = (el && el.boardMain) || document.getElementById("boardMain");
      if (!main) return 0;
      let y = 0;
      let n = main;
      while (n) {
        y += n.offsetTop;
        n = n.offsetParent;
      }
      return Math.max(0, Math.round(y));
    }
    function syncBoardOverlayTop(overlayId) {
      const overlay = document.getElementById(overlayId);
      if (!overlay) return;
      overlay.style.top = boardOverlayAnchorTop() + "px";
    }
    function syncOpenBoardOverlaysTop() {
      ["raceCalOverlay", "payoutDetailOverlay", "synthReviewOverlay", "colSortOverlay", "jtCollabOverlay"].forEach(function (id) {
        const ov = document.getElementById(id);
        if (ov && !ov.hasAttribute("hidden")) syncBoardOverlayTop(id);
      });
      if (typeof isSpeedMapSheetOpen === "function" && isSpeedMapSheetOpen()) syncSpeedMapSheetTop();
      const tipOv = document.getElementById("tipRecordOverlay");
      if (tipOv && !tipOv.hasAttribute("hidden")) syncTipRecordLayout();
      const famOv = document.getElementById("famousTipsOverlay");
      if (famOv && !famOv.hasAttribute("hidden")) syncFamousTipsLayout();
    }
    function syncRaceCalOverlayTop() {
      syncBoardOverlayTop("raceCalOverlay");
    }
    function syncPayoutDetailOverlayTop() {
      syncBoardOverlayTop("payoutDetailOverlay");
    }
    function fmtPayoutAmt(n) {
      const x = Number(n);
      if (!Number.isFinite(x)) return "—";
      return x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    function pairCombo(a, b, ordered) {
      if (a == null || b == null) return "";
      if (ordered) return String(a) + "," + String(b);
      const xs = [Number(a), Number(b)].sort(function (x, y) { return x - y; });
      return xs[0] + "," + xs[1];
    }
    function trioCombo(a, b, c, ordered) {
      if (a == null || b == null || c == null) return "";
      if (ordered) return [a, b, c].join(",");
      return [Number(a), Number(b), Number(c)].sort(function (x, y) { return x - y; }).join(",");
    }
    function quartetCombo(a, b, c, d, ordered) {
      if (a == null || b == null || c == null || d == null) return "";
      if (ordered) return [a, b, c, d].join(",");
      return [Number(a), Number(b), Number(c), Number(d)].sort(function (x, y) { return x - y; }).join(",");
    }
    /* 派彩表區塊：優先 race.dividends；否則按名次生成演示彩池（對齊馬會常見排列） */
    function buildPayoutDetailSections(race) {
      if (race && Array.isArray(race.dividends) && race.dividends.length) {
        const map = {};
        const order = [];
        race.dividends.forEach(function (d) {
          if (!d || !d.pool) return;
          const key = String(d.pool);
          if (!map[key]) {
            map[key] = { pool: key, rows: [] };
            order.push(key);
          }
          map[key].rows.push({
            combo: d.combo != null ? String(d.combo) : (d.combination != null ? String(d.combination) : "—"),
            pay: d.pay != null ? d.pay : d.dividend
          });
        });
        return order.map(function (k) { return map[k]; }).filter(function (s) { return s.rows.length; });
      }
      const nos = payoutFinishNosForRace(race).map(function (n) { return String(n); });
      if (!nos.length) return [];
      const a = nos[0];
      const b = nos[1];
      const c = nos[2];
      const d = nos[3];
      const sections = [];
      sections.push({ pool: "獨贏", rows: [{ combo: a, pay: 118.5 }] });
      if (b && c) {
        sections.push({
          pool: "位置",
          rows: [
            { combo: a, pay: 28 },
            { combo: b, pay: 15.5 },
            { combo: c, pay: 16 }
          ]
        });
      }
      if (b) {
        sections.push({ pool: "連贏", rows: [{ combo: pairCombo(a, b, false), pay: 205.5 }] });
      }
      if (b && c) {
        sections.push({
          pool: "位置Q",
          rows: [
            { combo: pairCombo(a, b, false), pay: 75 },
            { combo: pairCombo(a, c, false), pay: 63.5 },
            { combo: pairCombo(b, c, false), pay: 31.5 }
          ]
        });
        sections.push({ pool: "二重彩", rows: [{ combo: pairCombo(a, b, true), pay: 539 }] });
        sections.push({ pool: "三重彩", rows: [{ combo: trioCombo(a, b, c, false), pay: 1597 }] });
        sections.push({ pool: "單T", rows: [{ combo: trioCombo(a, b, c, true), pay: 182 }] });
      }
      if (b && c && d) {
        sections.push({ pool: "四連環", rows: [{ combo: quartetCombo(a, b, c, d, false), pay: 601 }] });
        sections.push({ pool: "四重彩", rows: [{ combo: quartetCombo(a, b, c, d, true), pay: 15907 }] });
      }
      return sections;
    }
    function renderPayoutDetailBody() {
      const body = document.getElementById("payoutDetailBody");
      if (!body) return;
      const race = currentMeet();
      const sections = buildPayoutDetailSections(race);
      if (!sections.length) {
        body.innerHTML = '<div class="payout-detail-empty">暫無派彩資料</div>';
        return;
      }
      let rowsHtml = "";
      sections.forEach(function (sec) {
        const n = sec.rows.length;
        sec.rows.forEach(function (row, i) {
          rowsHtml += "<tr>";
          if (i === 0) {
            rowsHtml += '<td class="payout-pool" rowspan="' + n + '">' + esc(sec.pool) + "</td>";
          }
          rowsHtml += '<td class="payout-combo">' + esc(row.combo) + "</td>";
          rowsHtml += '<td class="payout-amt">' + esc(fmtPayoutAmt(row.pay)) + "</td>";
          rowsHtml += "</tr>";
        });
      });
      body.innerHTML =
        '<table class="payout-tbl" aria-label="派彩結果">' +
          "<thead><tr><th>彩池</th><th>勝出組合</th><th>派彩</th></tr></thead>" +
          "<tbody>" + rowsHtml + "</tbody>" +
        "</table>";
      body.scrollTop = 0;
    }
    function openPayoutDetail() {
      const overlay = document.getElementById("payoutDetailOverlay");
      if (!overlay || payoutStatusKind !== "paid") return;
      if (closeAllBoardOverlays("payoutDetailOverlay") === false) return;
      renderPayoutDetailBody();
      syncPayoutDetailOverlayTop();
      overlay.removeAttribute("hidden");
      overlay.setAttribute("aria-hidden", "false");
      requestAnimationFrame(function () {
        syncPayoutDetailOverlayTop();
      });
    }
    function closePayoutDetail() {
      const overlay = document.getElementById("payoutDetailOverlay");
      if (!overlay) return;
      overlay.setAttribute("hidden", "");
      overlay.setAttribute("aria-hidden", "true");
    }
    function bindPayoutDetail() {
      const overlay = document.getElementById("payoutDetailOverlay");
      const sheet = document.getElementById("payoutDetailSheet");
      const closeBtn = document.getElementById("payoutDetailClose");
      if (closeBtn) {
        closeBtn.addEventListener("click", function (ev) {
          ev.preventDefault();
          closePayoutDetail();
        });
      }
      if (overlay) {
        overlay.addEventListener("click", function (ev) {
          if (ev.target === overlay) closePayoutDetail();
        });
      }
      if (sheet) sheet.addEventListener("click", function (ev) { ev.stopPropagation(); });
      document.addEventListener("keydown", function (ev) {
        if (ev.key !== "Escape") return;
        const ov = document.getElementById("payoutDetailOverlay");
        if (ov && !ov.hasAttribute("hidden")) closePayoutDetail();
      });
      window.addEventListener("resize", function () {
        const ov = document.getElementById("payoutDetailOverlay");
        if (ov && !ov.hasAttribute("hidden")) syncPayoutDetailOverlayTop();
      });
      syncPayoutStatusBadge();
    }
    bindPayoutDetail();

    function syncColSortOverlayTop() {
      syncBoardOverlayTop("colSortOverlay");
    }
    function colSortListHtml(keys, side) {
      if (!keys.length) {
        return '<div class="col-sort-item" style="opacity:.45;box-shadow:none;background:transparent;cursor:default" aria-hidden="true">（空）</div>';
      }
      return keys.map(function (k) {
        const c = scrollColDef(k);
        if (!c) return "";
        const on = colSortPick && colSortPick.side === side && colSortPick.key === k ? " is-on" : "";
        return '<button type="button" class="col-sort-item' + on + '" role="option" aria-selected="' +
          (on ? "true" : "false") + '" data-col-side="' + side + '" data-col-key="' + esc(k) + '">' +
          esc(colLabelFlat(c)) + "</button>";
      }).join("");
    }
    function syncColSortArrowState() {
      const up = document.getElementById("colSortUp");
      const down = document.getElementById("colSortDown");
      const left = document.getElementById("colSortLeft");
      const right = document.getElementById("colSortRight");
      const pick = colSortPick;
      const visIdx = pick && pick.side === "vis" ? visibleScrollKeys.indexOf(pick.key) : -1;
      const hidIdx = pick && pick.side === "hid" ? hiddenScrollKeys.indexOf(pick.key) : -1;
      if (up) up.disabled = !(pick && pick.side === "vis" && visIdx > 0);
      if (down) down.disabled = !(pick && pick.side === "vis" && visIdx >= 0 && visIdx < visibleScrollKeys.length - 1);
      if (left) left.disabled = !(pick && pick.side === "vis" && visIdx >= 0);
      if (right) right.disabled = !(pick && pick.side === "hid" && hidIdx >= 0);
    }
    function renderColSortSheet() {
      const hid = document.getElementById("colSortHidden");
      const vis = document.getElementById("colSortVisible");
      if (hid) hid.innerHTML = colSortListHtml(hiddenScrollKeys, "hid");
      if (vis) vis.innerHTML = colSortListHtml(visibleScrollKeys, "vis");
      syncColSortArrowState();
    }
    function applyColLayoutAndRefresh() {
      saveColLayout();
      renderColSortSheet();
      renderBoard();
    }
    function moveColToHidden() {
      if (!colSortPick || colSortPick.side !== "vis") return;
      const key = colSortPick.key;
      const i = visibleScrollKeys.indexOf(key);
      if (i < 0) return;
      visibleScrollKeys.splice(i, 1);
      if (hiddenScrollKeys.indexOf(key) < 0) hiddenScrollKeys.push(key);
      colSortPick = { side: "hid", key: key };
      applyColLayoutAndRefresh();
    }
    function moveColToVisible() {
      if (!colSortPick || colSortPick.side !== "hid") return;
      const key = colSortPick.key;
      const i = hiddenScrollKeys.indexOf(key);
      if (i < 0) return;
      hiddenScrollKeys.splice(i, 1);
      if (visibleScrollKeys.indexOf(key) < 0) visibleScrollKeys.push(key);
      colSortPick = { side: "vis", key: key };
      applyColLayoutAndRefresh();
    }
    function moveColVisible(delta) {
      if (!colSortPick || colSortPick.side !== "vis") return;
      const i = visibleScrollKeys.indexOf(colSortPick.key);
      if (i < 0) return;
      const j = i + delta;
      if (j < 0 || j >= visibleScrollKeys.length) return;
      const tmp = visibleScrollKeys[i];
      visibleScrollKeys[i] = visibleScrollKeys[j];
      visibleScrollKeys[j] = tmp;
      applyColLayoutAndRefresh();
    }
