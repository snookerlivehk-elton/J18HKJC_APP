<template>
<header class="topbar">
    <div class="side l" role="group" aria-label="現場媒體">
      <button type="button" class="nav-media nav-live-tv" id="navLiveTv" data-signal="off" aria-pressed="false" aria-label="現場直播，無訊號" title="現場直播（無訊號）· 點按切換">
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
          <defs>
            <clipPath id="navTvLcdClip">
              <rect x="6.4" y="9.7" width="11.2" height="5.8" rx=".9"/>
            </clipPath>
            <pattern id="navTvSnowPatA" width="2" height="2" patternUnits="userSpaceOnUse">
              <rect width="1" height="1" fill="#d0d5dc"/>
              <rect x="1" y="0" width="1" height="1" fill="#8a929e"/>
              <rect x="0" y="1" width="1" height="1" fill="#9aa3b0"/>
              <rect x="1" y="1" width="1" height="1" fill="#b4bac4"/>
            </pattern>
            <pattern id="navTvSnowPatB" width="2.4" height="2.4" patternUnits="userSpaceOnUse">
              <rect width="1.2" height="1.2" fill="#c2c8d0"/>
              <rect x="1.2" y="0" width="1.2" height="1.2" fill="#7e8794"/>
              <rect x="0" y="1.2" width="1.2" height="1.2" fill="#a7aeb8"/>
              <rect x="1.2" y="1.2" width="1.2" height="1.2" fill="#949ca8"/>
            </pattern>
          </defs>
          <path d="M8.4 3.8 L12 7.1 L15.6 3.8" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>
          <rect x="3.6" y="7.2" width="16.8" height="12" rx="2" stroke="currentColor" stroke-width="1.25"/>
          <g clip-path="url(#navTvLcdClip)">
            <rect class="tv-lcd-base" x="6.4" y="9.7" width="11.2" height="5.8" fill="#8e96a2"/>
            <g class="tv-snow-layer tv-snow-flick">
              <rect class="tv-snow-pat-a" x="4.2" y="8" width="16" height="10" fill="url(#navTvSnowPatA)"/>
              <rect class="tv-snow-pat-b" x="4.2" y="8" width="16" height="10" fill="url(#navTvSnowPatB)" opacity=".55"/>
            </g>
            <rect class="tv-lcd-signal" x="6.4" y="9.7" width="11.2" height="5.8" fill="var(--red)"/>
          </g>
          <circle cx="8.2" cy="17.65" r="0.55" fill="currentColor"/>
          <circle cx="10.2" cy="17.65" r="0.55" fill="currentColor"/>
        </svg>
      </button>
      <button type="button" class="nav-media nav-radio" id="navRadio" data-signal="off" aria-pressed="false" aria-label="收音機，無訊號" title="收音機（無訊號）· 點按切換">
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
          <path d="M5.3 8.2 L16.4 4.3" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
          <rect x="3.6" y="8.1" width="16.8" height="11.2" rx="2" stroke="currentColor" stroke-width="1.25"/>
          <g class="radio-sig-off">
            <circle cx="9" cy="13.6" r="2.55" stroke="#b0b7c2" stroke-width="1.25" fill="none"/>
            <path d="M7.15 11.75 L10.85 15.45" stroke="#b0b7c2" stroke-width="1.25" stroke-linecap="round"/>
          </g>
          <g class="radio-sig-on">
            <circle class="radio-led" cx="9" cy="13.6" r="2.55" fill="var(--green)" fill-opacity=".28" stroke="var(--green)" stroke-width="1.35"/>
          </g>
          <path d="M14.3 11.3 H18.1" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/>
          <path d="M14.3 13.6 H18.1" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/>
          <path d="M14.3 15.9 H17" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"/>
        </svg>
      </button>
      <button type="button" class="nav-back" id="navBack" aria-label="返回">
        <span class="chev" aria-hidden="true">‹</span>
        <span>返回</span>
      </button>
    </div>
    <h1>排位</h1>
    <div class="side r">
      <button type="button" class="nav-famous" id="navFamousBtn" aria-label="名家貼士" aria-haspopup="dialog" aria-controls="famousTipsOverlay">
        <span>名家</span>
      </button>
      <button type="button" class="nav-menu-btn" id="navMenuBtn" aria-haspopup="menu" aria-expanded="false" aria-controls="navMenu">
        <span class="lab">菜單</span>
        <span class="caret" aria-hidden="true">▼</span>
      </button>
      <div class="topbar-menu" id="navMenu" role="menu" aria-label="頁面菜單" hidden>
        <button type="button" role="menuitem" data-nav="raceDate" id="menuRaceDateBtn" class="menu-race-date" aria-label="選擇賽日，查看賽期和歷史數據">
          <span class="menu-date-field">
            <span class="menu-date-val" id="menuRaceDateVal">—</span>
            <span class="menu-date-chev" aria-hidden="true">▼</span>
          </span>
          <span class="menu-date-hint">查看賽期和歷史數據</span>
        </button>
        <button type="button" role="menuitem" data-nav="tipRecord">個人心水和戰績</button>
        <button type="button" role="menuitem" data-nav="colSort">馬匹數據排序</button>
        <button type="button" role="menuitem" data-nav="fav">我的收藏</button>
        <div class="sep" role="separator"></div>
        <button type="button" role="menuitem" data-nav="help">使用說明</button>
        <button type="button" role="menuitem" data-nav="service">聯繫客服<span class="menu-tag">客服</span></button>
        <button type="button" role="menuitem" data-nav="demoOddsTick">演示賠率漲跌<span class="menu-tag">演示</span></button>
        <div class="sep" role="separator"></div>
        <div class="menu-theme" role="group" aria-label="顯示模式">
          <span class="theme-lab" id="themeLabLight">淺色</span>
          <button type="button" class="theme-switch" id="themeSwitch" aria-pressed="false" aria-label="切換深色模式">
            <span class="theme-track" aria-hidden="true"><span class="theme-thumb"></span></span>
          </button>
          <span class="theme-lab" id="themeLabDark">深色</span>
        </div>
        <div class="menu-zoom" role="group" aria-label="列表縮放">
          <button type="button" class="zoom-btn" data-zoom-step="-1" aria-label="縮小">−</button>
          <span class="zoom-lab">字體</span>
          <button type="button" class="zoom-btn" data-zoom-step="1" aria-label="放大">+</button>
          <button type="button" class="zoom-reset" data-zoom-step="0" aria-label="復原為預設大小">復原</button>
        </div>
        <div class="sep" role="separator"></div>
        <button type="button" role="menuitem" data-nav="login" id="menuAuthBtn">登入</button>
      </div>
    </div>
  </header></template>
