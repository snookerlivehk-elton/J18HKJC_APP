<template>
<div class="insight-pin" id="insightPin">
        <div class="time-scrub" id="timeScrub" role="slider" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0" aria-label="賽前時間軸" tabindex="0">
          <div class="time-scrub-track-wrap" id="timeScrubTrackWrap">
            <div class="time-scrub-labels" id="timeScrubLabels"></div>
            <div class="time-scrub-track">
              <div class="time-scrub-fill" id="timeScrubFill"></div>
              <div class="time-scrub-marks" id="timeScrubMarks"></div>
              <div class="time-scrub-thumb" id="timeScrubThumb"></div>
            </div>
          </div>
        </div>
        <div class="capsule-rail" id="capsuleRail" aria-label="指數與賽果派彩">
          <div class="capsule is-open" data-capsule="index" id="capsuleIndex">
            <div class="capsule-head-wrap">
              <button type="button" class="capsule-head" data-cap-open="index" aria-expanded="true" aria-controls="capsuleIndexBody">
                <span class="capsule-ico" aria-hidden="true">
                  <svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <rect x="1.5" y="1.5" width="13" height="13" rx="2" stroke="#fff" stroke-width="1.4"/>
                    <path d="M3.5 11 L6.2 7.8 L8.4 9.6 L12.5 4.5" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                    <circle cx="12.5" cy="4.5" r="1.1" fill="#fff"/>
                  </svg>
                </span>
                <span class="capsule-title-stack"><span>綜合</span><span>指數</span></span>
              </button>
              <button type="button" class="capsule-chev" data-cap-menu="index" aria-label="綜合指數選項" title="綜合指數選項">▼</button>
            </div>
            <div class="capsule-body" id="capsuleIndexBody" aria-live="polite"></div>
          </div>
          <div class="capsule" data-capsule="payout" id="capsulePayout">
            <div class="capsule-head-wrap">
              <button type="button" class="capsule-head" data-cap-open="payout" aria-expanded="false" aria-controls="capsulePayoutBody">
                <span class="capsule-ico" aria-hidden="true">
                  <svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <!-- 賽果派彩：獎金獎盃 -->
                    <path d="M4.4 2.4 H11.6 V5.6 C11.6 7.7 10 9.3 8 9.3 C6 9.3 4.4 7.7 4.4 5.6 Z" stroke="#fff" stroke-width="1.35" stroke-linejoin="round"/>
                    <path d="M4.4 3.6 H2.8 C2.8 5.4 3.7 6.5 4.8 6.9" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>
                    <path d="M11.6 3.6 H13.2 C13.2 5.4 12.3 6.5 11.2 6.9" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>
                    <path d="M8 9.3 V11.2" stroke="#fff" stroke-width="1.35" stroke-linecap="round"/>
                    <path d="M5.4 13.5 H10.6" stroke="#fff" stroke-width="1.35" stroke-linecap="round"/>
                    <path d="M6.2 11.2 H9.8 V12.4 C9.8 13 9.3 13.5 8.7 13.5 H7.3 C6.7 13.5 6.2 13 6.2 12.4 Z" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>
                  </svg>
                </span>
                <span class="capsule-title-stack"><span>賽果</span><span>派彩</span></span>
              </button>
              <button type="button" class="capsule-chev" data-cap-menu="payout" aria-label="賽果派彩選項" title="賽果派彩選項">▼</button>
            </div>
            <div class="capsule-body" id="capsulePayoutBody" aria-live="polite"></div>
            <button type="button" class="capsule-status is-paid" id="capsulePayoutStatus" aria-label="查看派彩詳情">已派彩</button>
          </div>
        </div>
        <div class="capsule-drop" id="capsuleDrop" hidden aria-hidden="true"></div>
      </div></template>
