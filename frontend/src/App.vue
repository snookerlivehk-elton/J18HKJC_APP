<template>
  <TopBar />
  <RaceCalendarSheet />
  <PayoutDetailSheet />
  <SynthReviewSheet />
  <JtCollabSheet />
  <TipRecordSheet />
  <FamousTipsSheet />
  <ColSortSheet />
  <div class="desk-row">
    <BoardShell />
    <DeskPane />
  </div>
</template>

<script setup>
import TopBar from "./components/shell/TopBar.vue";
import RaceCalendarSheet from "./components/sheets/RaceCalendarSheet.vue";
import PayoutDetailSheet from "./components/sheets/PayoutDetailSheet.vue";
import SynthReviewSheet from "./components/sheets/SynthReviewSheet.vue";
import JtCollabSheet from "./components/sheets/JtCollabSheet.vue";
import TipRecordSheet from "./components/sheets/TipRecordSheet.vue";
import FamousTipsSheet from "./components/sheets/FamousTipsSheet.vue";
import ColSortSheet from "./components/sheets/ColSortSheet.vue";
import BoardShell from "./components/board/BoardShell.vue";
import DeskPane from "./components/qin/DeskPane.vue";
</script>
