import { createApp, nextTick } from "vue";
import App from "./App.vue";
import "./styles/racecard.css";
import "./styles/app-shell.css";
import { startBoard } from "./runtime/start.js";

createApp(App).mount("#app");
nextTick(() => {
  startBoard();
});
