import columnsTips from "./parts/01-columns-tips.js?raw";
import famousTips from "./parts/02-famous-tips.js?raw";
import meetingFit from "./parts/03-meeting-fit.js?raw";
import horseWater from "./parts/04-horse-water.js?raw";
import qinBoard from "./parts/05-qin-board.js?raw";
import menuDesk from "./parts/06-menu-desk.js?raw";

const SOURCE = columnsTips + famousTips + meetingFit + horseWater + qinBoard + menuDesk;

/** 原脚本是传统脚本（非严格模块）。Vue 画出壳之后再按原文执行。 */
export function startBoard() {
  const script = document.createElement("script");
  script.textContent = SOURCE;
  document.body.appendChild(script);
}
