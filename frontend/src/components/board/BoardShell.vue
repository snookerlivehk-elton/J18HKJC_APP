<template>
  <div class="board-shell">
    <div class="board-wrap" id="board">
      <AnnouncementBar />
      <RaceSubhead />
      <InsightPin />
      <BoardMain />
    </div>
    <WaterSheet />
    <SpeedMapSheet />
    <HorseSheet />
  </div>
</template>

<script setup>
import AnnouncementBar from "../shell/AnnouncementBar.vue";
import RaceSubhead from "../shell/RaceSubhead.vue";
import InsightPin from "../insight/InsightPin.vue";
import BoardMain from "./BoardMain.vue";
import WaterSheet from "../sheets/WaterSheet.vue";
import SpeedMapSheet from "../sheets/SpeedMapSheet.vue";
import HorseSheet from "../sheets/HorseSheet.vue";
</script>
