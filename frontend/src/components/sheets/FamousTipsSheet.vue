<template>
<div class="cal-overlay" id="famousTipsOverlay" hidden aria-hidden="true">
    <div class="cal-sheet famous-tips-sheet" id="famousTipsSheet" role="dialog" aria-modal="true" aria-labelledby="famousTipsTitle">
      <div class="sheet-zoom">
      <div class="cal-head">
        <div class="ft-head-text">
          <div class="cal-title" id="famousTipsTitle">名家貼士</div>
          <div class="ft-head-meta" id="famousTipsMeta" aria-live="polite"></div>
        </div>
        <button type="button" class="cal-close" id="famousTipsClose" aria-label="關閉">×</button>
      </div>
      <div class="famous-tips-sheet-body" id="famousTipsBody" aria-label="名家心水貼士"></div>
      </div>
    </div>
  </div></template>
