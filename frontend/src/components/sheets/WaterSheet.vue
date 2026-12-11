<template>
<div class="water-sheet" id="waterSheet" hidden aria-hidden="true" role="dialog" aria-modal="false" aria-labelledby="waterSheetTitle">
      <div id="waterSheetZoom">
        <div class="water-sheet-bar">
          <div class="water-sheet-title">
            <span class="nm" id="waterSheetTitle">水位彈窗</span>
          </div>
          <button type="button" class="water-sheet-close" id="waterSheetClose" aria-label="關閉水位">×</button>
        </div>
        <div class="water-hint">每格：<b>水位</b>（折扣）＋<b>流量</b>　上獨贏／中位置／下 WP　時段由近到遠　點格高亮後見水位升降</div>
        <div class="water-sheet-body" id="waterSheetBody"></div>
      </div>
    </div></template>
