<template>
<div class="cal-overlay" id="colSortOverlay" hidden aria-hidden="true">
    <div class="cal-sheet col-sort-sheet" id="colSortSheet" role="dialog" aria-modal="true" aria-labelledby="colSortTitle">
      <div class="sheet-zoom">
      <div class="cal-head">
        <div class="cal-title" id="colSortTitle">馬匹數據排序</div>
        <button type="button" class="cal-close" id="colSortClose" aria-label="關閉">×</button>
      </div>
      <div class="col-sort-body" id="colSortBody" aria-label="字段顯示與排序">
        <div class="col-sort-panes">
          <div class="col-sort-pane" data-col-side="hid">
            <div class="col-sort-pane-lab">未顯示</div>
            <div class="col-sort-list" id="colSortHidden" role="listbox" aria-label="未顯示字段"></div>
          </div>
          <div class="col-sort-ops" role="group" aria-label="字段操作">
            <button type="button" class="col-sort-arrow" id="colSortUp" aria-label="上移" title="上移">▲</button>
            <div class="col-sort-ops-mid">
              <button type="button" class="col-sort-arrow" id="colSortLeft" aria-label="移至未顯示" title="移至未顯示">◀</button>
              <button type="button" class="col-sort-arrow" id="colSortRight" aria-label="移至已顯示" title="移至已顯示">▶</button>
            </div>
            <button type="button" class="col-sort-arrow" id="colSortDown" aria-label="下移" title="下移">▼</button>
          </div>
          <div class="col-sort-pane" data-col-side="vis">
            <div class="col-sort-pane-lab">已顯示</div>
            <div class="col-sort-list" id="colSortVisible" role="listbox" aria-label="已顯示字段"></div>
          </div>
        </div>
        <div class="col-sort-foot">
          <button type="button" class="col-sort-reset" id="colSortReset">復位</button>
        </div>
      </div>
      </div>
    </div>
  </div></template>
