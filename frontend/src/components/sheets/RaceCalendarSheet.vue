<template>
<div class="cal-overlay" id="raceCalOverlay" hidden aria-hidden="true">
    <div class="cal-sheet" id="raceCalSheet" role="dialog" aria-modal="true" aria-labelledby="raceCalTitle">
      <div class="sheet-zoom">
      <div class="cal-head">
        <div class="cal-month-nav" role="group" aria-label="選擇月份">
          <button type="button" class="cal-nav" id="raceCalPrev" aria-label="上一個月">‹</button>
          <div class="cal-title" id="raceCalTitle">賽期</div>
          <button type="button" class="cal-nav" id="raceCalNext" aria-label="下一個月">›</button>
        </div>
        <button type="button" class="cal-scope-switch" id="raceCalScopeSwitch" data-cal-scope="hk" role="switch" aria-checked="false" aria-label="賽期範圍：香港馬或外國馬">
          <span class="qin-sw-track" aria-hidden="true">
            <span class="qin-sw-thumb"></span>
            <span class="qin-sw-lab" data-cal-scope="hk">香港馬</span>
            <span class="qin-sw-lab" data-cal-scope="os">外國馬</span>
          </span>
        </button>
        <button type="button" class="cal-close" id="raceCalClose" aria-label="關閉">×</button>
      </div>
      <div class="cal-wdays" aria-hidden="true">
        <span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span>
      </div>
      <div class="cal-grid" id="raceCalGrid"></div>
      <div class="cal-legend" id="raceCalLegendHk" aria-label="香港馬賽日圖例">
        <div class="cal-legend-col">
          <span class="lg"><i class="dot st-day"></i>沙田·日馬</span>
          <span class="lg"><i class="dot st-night"></i>沙田·夜馬</span>
        </div>
        <div class="cal-legend-col">
          <span class="lg"><i class="dot hv-day"></i>跑馬地·日馬</span>
          <span class="lg"><i class="dot hv-night"></i>跑馬地·夜馬</span>
        </div>
      </div>
      <div class="cal-legend" id="raceCalLegendOs" hidden aria-label="外國馬賽日圖例">
        <div class="cal-legend-col">
          <span class="lg"><i class="dot os-uk"></i>英國</span>
          <span class="lg"><i class="dot os-au"></i>澳洲</span>
        </div>
        <div class="cal-legend-col">
          <span class="lg"><i class="dot os-fr"></i>法國</span>
          <span class="lg"><i class="dot os-ae"></i>阿聯酋</span>
        </div>
      </div>
      </div>
    </div>
  </div></template>
