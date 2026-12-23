<template>
<div class="horse-sheet" id="horseSheet" hidden aria-hidden="true" role="dialog" aria-modal="true" aria-labelledby="horseSheetName">
      <div class="sheet-zoom">
      <div class="horse-sheet-bar">
        <div class="horse-sheet-silk" id="horseSheetSilk" aria-hidden="true"></div>
        <span class="horse-sheet-id" id="horseSheetNo"></span>
        <div class="horse-sheet-title">
          <div class="horse-sheet-name-row">
            <span class="nm" id="horseSheetName"></span>
            <span class="hs-marks" id="horseSheetMarks"></span>
          </div>
        </div>
        <button type="button" class="horse-sheet-close" id="horseSheetClose" aria-label="關閉">×</button>
      </div>
      <div class="horse-sheet-body" id="horseSheetBody"></div>
      </div>
    </div></template>
