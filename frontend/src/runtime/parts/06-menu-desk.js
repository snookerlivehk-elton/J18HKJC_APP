    function openColSortSheet() {
      const overlay = document.getElementById("colSortOverlay");
      if (!overlay) return;
      if (closeAllBoardOverlays("colSortOverlay") === false) return;
      renderColSortSheet();
      syncColSortOverlayTop();
      overlay.removeAttribute("hidden");
      overlay.setAttribute("aria-hidden", "false");
      requestAnimationFrame(function () {
        syncColSortOverlayTop();
      });
    }
    function closeColSortSheet() {
      const overlay = document.getElementById("colSortOverlay");
      if (!overlay) return;
      overlay.setAttribute("hidden", "");
      overlay.setAttribute("aria-hidden", "true");
    }
    function bindColSortSheet() {
      const overlay = document.getElementById("colSortOverlay");
      const sheet = document.getElementById("colSortSheet");
      const closeBtn = document.getElementById("colSortClose");
      const resetBtn = document.getElementById("colSortReset");
      const up = document.getElementById("colSortUp");
      const down = document.getElementById("colSortDown");
      const left = document.getElementById("colSortLeft");
      const right = document.getElementById("colSortRight");
      if (closeBtn) {
        closeBtn.addEventListener("click", function (ev) {
          ev.preventDefault();
          closeColSortSheet();
        });
      }
      if (overlay) {
        overlay.addEventListener("click", function (ev) {
          if (ev.target === overlay) closeColSortSheet();
        });
      }
      if (sheet) {
        sheet.addEventListener("click", function (ev) {
          ev.stopPropagation();
          const item = ev.target && ev.target.closest ? ev.target.closest("[data-col-key]") : null;
          if (!item || !sheet.contains(item)) return;
          const key = item.getAttribute("data-col-key");
          const side = item.getAttribute("data-col-side");
          if (!key || (side !== "vis" && side !== "hid")) return;
          if (colSortPick && colSortPick.key === key && colSortPick.side === side) colSortPick = null;
          else colSortPick = { side: side, key: key };
          renderColSortSheet();
        });
      }
      if (up) up.addEventListener("click", function (ev) { ev.preventDefault(); moveColVisible(-1); });
      if (down) down.addEventListener("click", function (ev) { ev.preventDefault(); moveColVisible(1); });
      if (left) left.addEventListener("click", function (ev) { ev.preventDefault(); moveColToHidden(); });
      if (right) right.addEventListener("click", function (ev) { ev.preventDefault(); moveColToVisible(); });
      if (resetBtn) {
        resetBtn.addEventListener("click", function (ev) {
          ev.preventDefault();
          resetColLayout();
          applyColLayoutAndRefresh();
        });
      }
      document.addEventListener("keydown", function (ev) {
        if (ev.key !== "Escape") return;
        const ov = document.getElementById("colSortOverlay");
        if (ov && !ov.hasAttribute("hidden")) closeColSortSheet();
      });
      window.addEventListener("resize", function () {
        const ov = document.getElementById("colSortOverlay");
        if (ov && !ov.hasAttribute("hidden")) syncColSortOverlayTop();
      });
    }
    bindColSortSheet();
    bindSynthReviewSheet();

    function openRaceDateCalendar() {
      const overlay = document.getElementById("raceCalOverlay");
      if (!overlay) return;
      if (closeAllBoardOverlays("raceCalOverlay") === false) return;
      ensureMeetingSnapshot();
      if (!raceCalSelected) syncMenuRaceDate();
      else {
        const p = String(raceCalSelected).split("-");
        if (p.length === 3) {
          raceCalViewY = Number(p[0]);
          raceCalViewM = Number(p[1]);
        }
      }
      raceCalPreviewActive = true;
      renderRaceCalendar();
      previewSelectedFixtureMeta();
      syncRaceCalOverlayTop();
      overlay.removeAttribute("hidden");
      overlay.setAttribute("aria-hidden", "false");
      requestAnimationFrame(function () {
        syncRaceCalOverlayTop();
      });
    }
    function isRaceDateCalendarOpen() {
      const overlay = document.getElementById("raceCalOverlay");
      return !!(overlay && !overlay.hasAttribute("hidden"));
    }
    function closeRaceDateCalendar() {
      const overlay = document.getElementById("raceCalOverlay");
      if (!overlay) return;
      /* 未打開時直接返回，避免其它 open 或 Escape 誤觸發 loadMeetingForDate 重渲整表 */
      if (overlay.hasAttribute("hidden")) return;
      overlay.setAttribute("hidden", "");
      overlay.setAttribute("aria-hidden", "true");
      const iso = raceCalSelected;
      raceCalPreviewActive = false;
      if (iso) loadMeetingForDate(iso);
      else renderMeta();
    }

    function bindRaceDateCalendar() {
      syncMenuRaceDate();
      const overlay = document.getElementById("raceCalOverlay");
      const sheet = document.getElementById("raceCalSheet");
      const prev = document.getElementById("raceCalPrev");
      const next = document.getElementById("raceCalNext");
      const closeBtn = document.getElementById("raceCalClose");
      if (prev) prev.addEventListener("click", function (ev) {
        ev.preventDefault();
        raceCalViewM -= 1;
        if (raceCalViewM < 1) { raceCalViewM = 12; raceCalViewY -= 1; }
        renderRaceCalendar();
      });
      if (next) next.addEventListener("click", function (ev) {
        ev.preventDefault();
        raceCalViewM += 1;
        if (raceCalViewM > 12) { raceCalViewM = 1; raceCalViewY += 1; }
        renderRaceCalendar();
      });
      if (closeBtn) closeBtn.addEventListener("click", function (ev) {
        ev.preventDefault();
        closeRaceDateCalendar();
      });
      const scopeBtn = document.getElementById("raceCalScopeSwitch");
      if (scopeBtn) {
        scopeBtn.addEventListener("click", function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          raceCalScope = raceCalScope === "hk" ? "os" : "hk";
          /* 切換範圍後，選日對齊該範圍最近有賽事之日 */
          const keep = raceCalSelected;
          if (!fixturesOnDate(keep).length) {
            raceCalSelected = nearestFixtureDate(keep || (MEETING && MEETING.date) || null);
          }
          syncMenuRaceDate();
          renderRaceCalendar();
          if (raceCalPreviewActive) previewSelectedFixtureMeta();
        });
      }
      if (overlay) {
        overlay.addEventListener("click", function (ev) {
          if (ev.target === overlay) closeRaceDateCalendar();
        });
      }
      if (sheet) sheet.addEventListener("click", function (ev) { ev.stopPropagation(); });
      /* Escape 統一由頂欄菜單處理鏈接管，避免未打開時誤 close＋重載會議 */
      window.addEventListener("resize", function () {
        const ov = document.getElementById("raceCalOverlay");
        if (ov && !ov.hasAttribute("hidden")) syncRaceCalOverlayTop();
      });
    }
    bindRaceDateCalendar();

    (function bindTopbarMenu() {
      const btn = document.getElementById("navMenuBtn");
      const menu = document.getElementById("navMenu");
      const back = document.getElementById("navBack");
      if (!btn || !menu) return;
      const themeSwitch = document.getElementById("themeSwitch");
      const themeLabLight = document.getElementById("themeLabLight");
      const themeLabDark = document.getElementById("themeLabDark");
      const THEME_KEY = "j18-racecard-theme";
      function currentTheme() {
        return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
      }
      function syncThemeSwitch() {
        const dark = currentTheme() === "dark";
        if (themeSwitch) {
          themeSwitch.setAttribute("aria-pressed", dark ? "true" : "false");
          themeSwitch.setAttribute("aria-label", dark ? "切換淺色模式" : "切換深色模式");
        }
        if (themeLabLight) themeLabLight.classList.toggle("is-on", !dark);
        if (themeLabDark) themeLabDark.classList.toggle("is-on", dark);
      }
      function setTheme(mode) {
        const dark = mode === "dark";
        if (dark) document.documentElement.setAttribute("data-theme", "dark");
        else document.documentElement.removeAttribute("data-theme");
        try { localStorage.setItem(THEME_KEY, dark ? "dark" : "light"); } catch (e) {}
        syncThemeSwitch();
      }
      function toggleTheme() {
        setTheme(currentTheme() === "dark" ? "light" : "dark");
      }
      syncThemeSwitch();
      if (themeSwitch) {
        themeSwitch.addEventListener("click", function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          toggleTheme();
        });
      }
      /* 列表縮放：每級 +10%，最多 2 級。手機預設 0，電腦預設最大；按會員分開記 */
      const LIST_ZOOM_MAX = UI_SCALE_MAX;
      const LIST_ZOOM_STEP_PX = 10;
      function listZoomFactor(level) {
        return 1 + (Number(level) || 0) * (LIST_ZOOM_STEP_PX / 100);
      }
      function syncZoomButtons() {
        menu.querySelectorAll("[data-zoom-step]").forEach(function (b) {
          const step = Number(b.getAttribute("data-zoom-step"));
          if (step === 0) b.disabled = uiScaleLevel === 0;
          else if (step < 0) b.disabled = uiScaleLevel <= 0;
          else b.disabled = uiScaleLevel >= LIST_ZOOM_MAX;
        });
      }
      function applyListZoom() {
        const z = listZoomFactor(uiScaleLevel);
        document.documentElement.style.setProperty("--ui-scale", String(z));
        document.documentElement.style.setProperty("--list-zoom", String(z));
        syncZoomButtons();
        fitScrollColWidths();
        fitQinTableWidths();
        syncHeadScrollLeft();
        /* zoom 改變後立刻重算表頭 sticky top（÷ zoom） */
        if (typeof syncInsightStickyHeight === "function") {
          syncInsightStickyHeight();
          requestAnimationFrame(function () {
            syncInsightStickyHeight();
          });
        }
        /* 殼／fixed 彈層不 zoom；放大後按 insight 底邊重鎖（避開 boardMain zoom 量測偏差） */
        function resyncZoomAnchors() {
          if (isWaterSheetOpen()) syncWaterSheetTop();
          if (typeof isSpeedMapSheetOpen === "function" && isSpeedMapSheetOpen()) syncSpeedMapSheetTop();
          syncOpenBoardOverlaysTop();
        }
        resyncZoomAnchors();
        requestAnimationFrame(function () {
          resyncZoomAnchors();
          requestAnimationFrame(resyncZoomAnchors);
        });
      }
      function setListZoomLevel(next) {
        const n = Math.max(0, Math.min(LIST_ZOOM_MAX, Number(next) || 0));
        if (n === uiScaleLevel) {
          syncZoomButtons();
          return;
        }
        uiScaleLevel = n;
        saveFontLevel(window.matchMedia("(min-width: 768px)").matches, n);
        applyListZoom();
      }
      function setOpen(on) {
        if (on) {
          menu.removeAttribute("hidden");
          btn.setAttribute("aria-expanded", "true");
          syncZoomButtons();
          syncThemeSwitch();
        } else {
          menu.setAttribute("hidden", "");
          btn.setAttribute("aria-expanded", "false");
        }
      }
      function isOpen() {
        return btn.getAttribute("aria-expanded") === "true";
      }
      function paintMenuAuth() {
        const item = document.getElementById("menuAuthBtn");
        if (!item) return;
        let user = "";
        try { user = localStorage.getItem("j18-auth-user-v1") || ""; } catch (e) {}
        if (user) {
          item.textContent = "個人信息";
          item.setAttribute("data-nav", "profile");
        } else {
          item.textContent = "登入";
          item.setAttribute("data-nav", "login");
        }
      }
      paintMenuAuth();
      btn.addEventListener("click", function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        setOpen(!isOpen());
      });
      menu.addEventListener("click", function (ev) {
        const zoomBtn = ev.target && ev.target.closest ? ev.target.closest("[data-zoom-step]") : null;
        if (zoomBtn && menu.contains(zoomBtn)) {
          ev.preventDefault();
          ev.stopPropagation();
          const step = Number(zoomBtn.getAttribute("data-zoom-step"));
          if (step === 0) setListZoomLevel(0);
          else setListZoomLevel(uiScaleLevel + step);
          return;
        }
        const item = ev.target && ev.target.closest ? ev.target.closest("button[data-nav]") : null;
        if (!item || !menu.contains(item)) return;
        ev.preventDefault();
        setOpen(false);
        /* 示意：先關閉菜單；日後可接路由／彈層 */
        const act = item.getAttribute("data-nav");
        if (act === "raceDate") {
          openRaceDateCalendar();
        } else if (act === "tipRecord") {
          openTipRecordSheet();
        } else if (act === "colSort") {
          openColSortSheet();
        } else if (act === "help") {
          /* 獨立使用說明頁（含功能更新日誌文檔） */
          window.location.href = "help.html";
        } else if (act === "login") {
          window.location.href = "auth.html";
        } else if (act === "profile") {
          window.location.href = "profile.html";
        } else if (act === "service") {
          const anno = document.querySelector(".anno");
          if (anno && typeof anno.scrollIntoView === "function") {
            anno.scrollIntoView({ block: "nearest", behavior: "smooth" });
          }
        } else if (act === "demoOddsTick") {
          simulateOddsTickRefresh();
        }
      });
      /* 點擊菜單外任意位置（含水位彈窗）立即收回；capture 以免被 stopPropagation 擋住 */
      function closeMenuIfOutside(ev) {
        if (!isOpen()) return;
        const t = ev.target;
        if (btn.contains(t) || menu.contains(t)) return;
        setOpen(false);
      }
      document.addEventListener("pointerdown", closeMenuIfOutside, true);
      document.addEventListener("click", closeMenuIfOutside, true);
      if (back) {
        back.addEventListener("click", function () {
          setOpen(false);
          if (window.history.length > 1) window.history.back();
        });
      }
      /* 現場直播／收音機：入口預留；電視圖標暫以點按切換有／無訊號示意 */
      const liveTv = document.getElementById("navLiveTv");
      const radio = document.getElementById("navRadio");
      if (liveTv) {
        liveTv.addEventListener("click", function (ev) {
          ev.preventDefault();
          setOpen(false);
          const on = liveTv.getAttribute("data-signal") === "on";
          const next = on ? "off" : "on";
          liveTv.setAttribute("data-signal", next);
          liveTv.setAttribute("aria-pressed", next === "on" ? "true" : "false");
          const label = next === "on" ? "現場直播，有訊號" : "現場直播，無訊號";
          liveTv.setAttribute("aria-label", label);
          liveTv.title = (next === "on" ? "現場直播（有訊號）" : "現場直播（無訊號）") + "· 點按切換";
        });
      }
      if (radio) {
        radio.addEventListener("click", function (ev) {
          ev.preventDefault();
          setOpen(false);
          const on = radio.getAttribute("data-signal") === "on";
          const next = on ? "off" : "on";
          radio.setAttribute("data-signal", next);
          radio.setAttribute("aria-pressed", next === "on" ? "true" : "false");
          radio.setAttribute("aria-label", next === "on" ? "收音機，有訊號" : "收音機，無訊號");
          radio.title = (next === "on" ? "收音機（有訊號）" : "收音機（無訊號）") + "· 點按切換";
        });
      }
      document.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape") {
          if (isOpen()) {
            setOpen(false);
            btn.focus();
            return;
          }
          if (typeof isRaceDateCalendarOpen === "function" && isRaceDateCalendarOpen()) {
            closeRaceDateCalendar();
            return;
          }
          const payOv = document.getElementById("payoutDetailOverlay");
          if (payOv && !payOv.hasAttribute("hidden")) {
            closePayoutDetail();
            return;
          }
          if (isWaterSheetOpen()) {
            closeWaterSheet();
            return;
          }
          const colOv = document.getElementById("colSortOverlay");
          if (colOv && !colOv.hasAttribute("hidden")) {
            closeColSortSheet();
            return;
          }
          const revOv = document.getElementById("synthReviewOverlay");
          if (revOv && !revOv.hasAttribute("hidden")) {
            closeSynthReviewSheet();
            return;
          }
          if (typeof isSpeedMapSheetOpen === "function" && isSpeedMapSheetOpen()) {
            closeSpeedMapSheet();
            return;
          }
          const jtOv = document.getElementById("jtCollabOverlay");
          if (jtOv && !jtOv.hasAttribute("hidden")) {
            closeJtCollabSheet();
            return;
          }
          const tipOv = document.getElementById("tipRecordOverlay");
          if (tipOv && !tipOv.hasAttribute("hidden")) {
            closeTipRecordSheet();
            return;
          }
          const famOv = document.getElementById("famousTipsOverlay");
          if (famOv && !famOv.hasAttribute("hidden")) {
            closeFamousTipsSheet();
            return;
          }
          closeHorseSheet();
        }
      });
      syncZoomButtons();
      /* renderBoard 重繪後重算欄寬（縮放仍掛在 #boardMain） */
      const main = document.getElementById("boardMain");
      if (main) {
        const mo = new MutationObserver(function () {
          if (uiScaleLevel > 0) {
            fitScrollColWidths();
            fitQinTableWidths();
            syncHeadScrollLeft();
            if (typeof syncInsightStickyHeight === "function") syncInsightStickyHeight();
          }
        });
        mo.observe(main, { childList: true });
      }
      applyUiScale = applyListZoom;
      applyFontForMode(window.matchMedia("(min-width: 768px)").matches);
    })();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { renderBoard(); });
    }
    window.addEventListener("resize", function () {
      fitQinTableWidths();
      syncHeadScrollLeft();
    });
    /* 電腦打開右側彈層時左欄變窄。連贏表是按當時寬度寫死的像素，
       時間條是 100% 會跟著縮；這裡在左欄變寬變窄時重算格寬。 */
    if (window.ResizeObserver && el.board) {
      var qinBoardFitRaf = 0;
      var qinBoardFitObserver = new ResizeObserver(function () {
        if (qinBoardFitRaf) cancelAnimationFrame(qinBoardFitRaf);
        qinBoardFitRaf = requestAnimationFrame(function () {
          qinBoardFitRaf = 0;
          fitQinTableWidths();
        });
      });
      qinBoardFitObserver.observe(el.board);
    }
    var deskModeOn = null;
    var deskMq = window.matchMedia("(min-width: 768px)");
    function applyDeskLayout() {
      var desk = !!(deskMq && deskMq.matches);
      document.documentElement.classList.toggle("is-desk", desk);
      if (desk === deskModeOn) return;
      deskModeOn = desk;
      applyFontForMode(desk);
      if (typeof setCapsuleActive === "function") setCapsuleActive(capsuleActive);
      var pane = document.getElementById("deskPane");
      var shell = document.querySelector(".board-shell");
      var row = document.querySelector(".desk-row");
      if (!pane || !shell || !row) return;
      var sheetIds = ["waterSheet", "speedMapSheet", "horseSheet"];
      if (desk) {
        sheetIds.forEach(function (id) {
          var node = document.getElementById(id);
          if (node) pane.appendChild(node);
        });
        document.querySelectorAll(".cal-overlay").forEach(function (node) {
          pane.appendChild(node);
        });
      } else {
        sheetIds.forEach(function (id) {
          var node = document.getElementById(id);
          if (node) shell.appendChild(node);
        });
        document.querySelectorAll(".cal-overlay").forEach(function (node) {
          /* .desk-row 在 Vue 的 #app 里，不是 body 的直接子节点。插到它的父节点上，手机切回来才搬得出右栏。 */
          if (row.parentNode) row.parentNode.insertBefore(node, row);
        });
      }
      requestAnimationFrame(function () {
        if (typeof syncWaterSheetTop === "function") syncWaterSheetTop();
        if (typeof syncSpeedMapSheetTop === "function") syncSpeedMapSheetTop();
        if (typeof syncOpenBoardOverlaysTop === "function") syncOpenBoardOverlaysTop();
        syncDeskPaneIdle();
      });
      syncDeskPaneIdle();
      var rendered = document.documentElement.dataset.qinDesk || "";
      if (el.boardMain && rendered !== (desk ? "1" : "0")) renderBoard();
    }
    var deskPaneSyncing = false;
    function syncDeskPaneIdle() {
      if (deskPaneSyncing) return;
      deskPaneSyncing = true;
      try {
        var pane = document.getElementById("deskPane");
        if (!pane) return;
        var desk = document.documentElement.classList.contains("is-desk");
        var open = false;
        for (var i = 0; i < pane.children.length; i++) {
          var child = pane.children[i];
          if (child.id === "deskQin") continue;
          if (!child.hasAttribute("hidden")) { open = true; break; }
        }
        /* 連贏的 hidden 只在進出電腦版時改一次。這裡再改會讓觀察器來回觸發，窄屏主線程不再回來。 */
        pane.classList.toggle("is-idle", !(desk || open));
        pane.classList.toggle("is-sheet", !!(desk && open));
      } finally {
        deskPaneSyncing = false;
      }
    }
    var deskPaneEl = document.getElementById("deskPane");
    if (deskPaneEl && window.MutationObserver) {
      new MutationObserver(function (records) {
        var relevant = false;
        for (var i = 0; i < records.length; i++) {
          var node = records[i].target;
          if (!node) continue;
          if (node.id === "deskQin" || (node.closest && node.closest("#deskQin"))) continue;
          relevant = true;
        }
        if (relevant) syncDeskPaneIdle();
      }).observe(deskPaneEl, {
        attributes: true,
        subtree: true,
        attributeFilter: ["hidden"],
        childList: true
      });
    }
    if (deskMq.addEventListener) deskMq.addEventListener("change", applyDeskLayout);
    else if (deskMq.addListener) deskMq.addListener(applyDeskLayout);
    applyDeskLayout();
  })();
  