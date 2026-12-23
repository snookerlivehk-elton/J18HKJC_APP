
  (function () {
    const SILK_N = 14;
    const SCROLL_COLS = [
      { key: "water", label: "水位", cls: "scroll-col num" },
      { key: "flow", label: "流量", cls: "scroll-col num" },
      { key: "hw", label: "負磅", cls: "scroll-col num" },
      { key: "jockey", label: "騎師", cls: "scroll-col txt" },
      { key: "trainer", label: "練馬師", cls: "scroll-col txt" },
      { key: "tipNote", label: "心水\n標記", cls: "scroll-col tip-note" },
      { key: "age", label: "年齡", cls: "scroll-col num" },
      { key: "runStyle", label: "預計\n跑法", cls: "scroll-col txt" },
      { key: "bestTime", label: "最佳\n時間", cls: "scroll-col num" },
      { key: "form6", label: "近六賽績\n班次升降", cls: "scroll-col form txt" },
      { key: "placeIn", label: "入圍數｜%", cls: "scroll-col num end" },
      { key: "rating", label: "評分", cls: "scroll-col num" },
      { key: "career", label: "歷季\n出賽", cls: "scroll-col num" },
      { key: "sameClass", label: "同班賽", cls: "scroll-col num" },
      { key: "sameCourseDist", label: "同場\n同程", cls: "scroll-col num" },
      { key: "sameDist", label: "同程", cls: "scroll-col num" },
      { key: "layoff", label: "久休\n復出", cls: "scroll-col txt" },
      { key: "lastOdds", label: "上仗\n水位", cls: "scroll-col num" },
      { key: "synthReview", label: "綜合評述", cls: "scroll-col synth-review" },
      { key: "gear", label: "裝備\n變更", cls: "scroll-col txt" },
      { key: "dam", label: "母系", cls: "scroll-col txt" },
      { key: "sire", label: "父系", cls: "scroll-col txt" },
      { key: "damsire", label: "外祖父", cls: "scroll-col txt" },
      { key: "prizePair", label: "今季獎金\n／總獎金", cls: "scroll-col num" },
      { key: "owner", label: "馬主", cls: "scroll-col txt owner-col" }
    ];

    /* 排位右滑列寬規則：列寬 = max(表頭, 該列最長數據)，數據到分隔線固定 2px。
       快照或日後 API 都走 applyMeeting → renderBoard → fitScrollColWidths，禁止寫死 sm/md/wide/xl。
       例外：綜合評述 200px、馬主 100px（過長兩行）。 */
    const COL_FIT = { dataToRulePx: 2, rulePx: 1 };
    const FIXED_SCROLL_COL_W = { synthReview: 200, owner: 100 };

    /* 右滑列顯示／順序（菜單「馬匹數據排序」）；預設＝官方 SCROLL_COLS 全顯 */
    const SCROLL_COL_KEYS_DEFAULT = SCROLL_COLS.map(function (c) { return c.key; });
    const COL_LAYOUT_STORE = "j18-scroll-col-layout-v1";
    const MEMBER_PREFS_KEY = "j18-member-prefs-v1";
    const UI_SCALE_MAX = 2;
    let uiScaleLevel = 0;
    let applyUiScale = function () {};
    let visibleScrollKeys = SCROLL_COL_KEYS_DEFAULT.slice();
    let hiddenScrollKeys = [];
    let colSortPick = null; /* { side: "vis"|"hid", key } */

    function scrollColDef(key) {
      for (let i = 0; i < SCROLL_COLS.length; i++) {
        if (SCROLL_COLS[i].key === key) return SCROLL_COLS[i];
      }
      return null;
    }
    function activeScrollCols() {
      const out = [];
      visibleScrollKeys.forEach(function (k) {
        const c = scrollColDef(k);
        if (c) out.push(c);
      });
      return out;
    }
    /* 內容格可開彈窗的字段：表頭加揭頁角提示。預計跑法暫時不開彈窗，也不加角標。 */
    function scrollColHasPopupHint(key) {
      return key === "water" || key === "flow" ||
        key === "jockey" || key === "trainer" || key === "synthReview";
    }
    function colLabelFlat(c) {
      return String((c && c.label) || "").replace(/\n/g, "");
    }
    function currentMemberId() {
      try {
        const id = localStorage.getItem("j18-auth-user-v1");
        return id ? String(id) : "";
      } catch (e) {
        return "";
      }
    }
    function memberPack() {
      let all = {};
      try {
        const raw = localStorage.getItem(MEMBER_PREFS_KEY);
        if (raw) all = JSON.parse(raw) || {};
      } catch (e) {}
      if (!all || typeof all !== "object" || Array.isArray(all)) all = {};
      const id = currentMemberId() || "guest";
      if (!all[id] || typeof all[id] !== "object" || Array.isArray(all[id])) all[id] = {};
      return { all: all, id: id };
    }
    function writeMemberPack(pack) {
      try { localStorage.setItem(MEMBER_PREFS_KEY, JSON.stringify(pack.all)); } catch (e) {}
    }
    function loadFontLevel(desk) {
      const pack = memberPack();
      const font = pack.all[pack.id].font || {};
      const raw = font[desk ? "desk" : "phone"];
      if (raw == null || raw === "") return desk ? UI_SCALE_MAX : 0;
      const n = Number(raw);
      if (!Number.isFinite(n)) return desk ? UI_SCALE_MAX : 0;
      return Math.max(0, Math.min(UI_SCALE_MAX, Math.round(n)));
    }
    function saveFontLevel(desk, level) {
      const pack = memberPack();
      if (!pack.all[pack.id].font) pack.all[pack.id].font = {};
      pack.all[pack.id].font[desk ? "desk" : "phone"] = level;
      writeMemberPack(pack);
    }
    function applyFontForMode(desk) {
      uiScaleLevel = loadFontLevel(!!desk);
      applyUiScale();
    }
    function saveColLayout() {
      try {
        const pack = memberPack();
        pack.all[pack.id].cols = {
          v: visibleScrollKeys.slice(),
          h: hiddenScrollKeys.slice()
        };
        writeMemberPack(pack);
      } catch (e) {}
    }
    function resetColLayout(skipSave) {
      visibleScrollKeys = SCROLL_COL_KEYS_DEFAULT.slice();
      hiddenScrollKeys = [];
      colSortPick = null;
      if (!skipSave) saveColLayout();
    }
    function loadColLayout() {
      let data = null;
      try { data = memberPack().all[memberPack().id].cols || null; } catch (e) {}
      if (!data) {
        resetColLayout(true);
        return;
      }
      try {
        const known = {};
        SCROLL_COL_KEYS_DEFAULT.forEach(function (k) { known[k] = true; });
        const seen = {};
        visibleScrollKeys = [];
        (Array.isArray(data && data.v) ? data.v : []).forEach(function (k) {
          if (!known[k] || seen[k]) return;
          seen[k] = true;
          visibleScrollKeys.push(k);
        });
        hiddenScrollKeys = [];
        (Array.isArray(data && data.h) ? data.h : []).forEach(function (k) {
          if (!known[k] || seen[k]) return;
          seen[k] = true;
          hiddenScrollKeys.push(k);
        });
        /* 新字段：盡量插在預設前一列之後（如 tipNote → 練馬師後），避免落到最尾 */
        SCROLL_COL_KEYS_DEFAULT.forEach(function (k) {
          if (seen[k]) return;
          seen[k] = true;
          const defIdx = SCROLL_COL_KEYS_DEFAULT.indexOf(k);
          let placed = false;
          if (defIdx > 0) {
            const prev = SCROLL_COL_KEYS_DEFAULT[defIdx - 1];
            const pi = visibleScrollKeys.indexOf(prev);
            if (pi >= 0) {
              visibleScrollKeys.splice(pi + 1, 0, k);
              placed = true;
            }
          }
          if (!placed) visibleScrollKeys.push(k);
        });
      } catch (e) {
        resetColLayout(true);
      }
    }
    loadColLayout();

    let MEETING = {"date":"2026-11-26","y":"2026","m":"11","d":"26","weekday":"周四","courseLabel":"跑馬地","source":"HKJC racecard + WIN/PLA 2026/09/23 HV snapshot","races":[{"num":1,"name":"南風讓賽","time":"18:40","meta":"18:40 南風讓賽　谷草 \"C\" 1650米 第五班 好地","runners":[{"no":1,"name":"堅多福","draw":12,"form6":"10/11/7/1/7/10","jockey":"何澤堯","trainer":"方嘉柏","age":5,"rating":40,"rtgDelta":"-1","hw":135,"bodyWt":1225,"career":"2-0-2-20","recent":"10/11/7/1/7/10","rail":"C","dam":"Promenade","sire":"Tivaci","damsire":"Savabeel","owner":"劉耀棠與劉心暉","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K306.gif","scratched":false,"win":13,"place":4},{"no":2,"name":"一風雲","draw":5,"form6":"11/13/8/10/8/14","jockey":"金誠剛","trainer":"丁冠豪","age":5,"rating":39,"rtgDelta":"-2","hw":134,"bodyWt":1264,"gear":"B/TT","career":"0-0-0-7","recent":"11/13/8/10/8/14","rail":"C","dam":"Panda's Turn","sire":"Toronado","damsire":"Encosta de Lago","owner":"馮天佑","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K336.gif","scratched":false,"win":29,"place":6.3},{"no":3,"name":"神駒馬靈","draw":4,"form6":"5/3/3/2/1/10","jockey":"霍宏聲","trainer":"廖康銘","age":6,"rating":37,"rtgDelta":"-1","hw":132,"bodyWt":1121,"gear":"CP-/B1","career":"2-4-5-35","recent":"5/3/3/2/1/10","rail":"C","dam":"Sorellina","sire":"Tivaci","damsire":"Pins","owner":"容潤笙、鄧嘉年、李小羿博士與鄒耀明","prize":"30,625","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J162.gif","scratched":false,"win":5.5,"place":1.9},{"no":4,"name":"紅磚戰士","draw":1,"form6":"9/5/7/7/4/7","jockey":"周俊樂 (-2)","trainer":"游達榮","age":5,"rating":36,"rtgDelta":"-4","hw":131,"bodyWt":1110,"gear":"SR1","career":"0-0-0-9","recent":"9/5/7/7/4/7","rail":"C","dam":"Airino","sire":"Gold Standard","damsire":"Canford Cliffs","owner":"新世代團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K580.gif","scratched":false,"win":10,"place":3.1},{"no":5,"name":"極速滿貫","draw":10,"form6":"9/9/7/12/9/9","jockey":"奧爾民","trainer":"黎昭昇","age":8,"rating":35,"rtgDelta":"-3","hw":130,"bodyWt":1039,"career":"7-0-4-57","recent":"9/9/7/12/9/9","rail":"C","dam":"Italic","sire":"Darci Brahma","damsire":"Medicean","owner":"陳榮照與蔡逸芬","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/G277.gif","scratched":false,"win":16,"place":4.5},{"no":6,"name":"開心三多","draw":11,"form6":"3/1/6/9/6/3","jockey":"希威森","trainer":"桂福特","age":7,"rating":33,"rtgDelta":"0","hw":128,"bodyWt":1029,"gear":"H/XB","career":"2-1-3-31","recent":"3/1/6/9/6/3","rail":"C","dam":"Ardeola","sire":"New Bay","damsire":"Manduro","owner":"陳俊文","prize":"100,625","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/H293.gif","scratched":false,"win":10,"place":3},{"no":7,"name":"綫路達飛","draw":6,"form6":"14/12/14/4/11/12","jockey":"楊明綸","trainer":"蘇偉賢","age":6,"rating":32,"rtgDelta":"-6","hw":127,"bodyWt":1105,"gear":"V-/PC1","career":"1-1-0-18","recent":"14/12/14/4/11/12","rail":"C","dam":"Daly River","sire":"El Roca","damsire":"General Nediym","owner":"張家成與張祖兒","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J501.gif","scratched":false,"win":37,"place":9},{"no":8,"name":"電訊驕陽","draw":8,"form6":"4/2/5/3/4/10","jockey":"袁幸堯 (-10)","trainer":"徐雨石","age":6,"rating":30,"rtgDelta":"0","hw":125,"bodyWt":1063,"gear":"V","career":"1-6-3-37","recent":"4/2/5/3/4/10","rail":"C","dam":"Dream Genie","sire":"Rubick","damsire":"Rip Van Winkle","owner":"張敬石、張敬山、張敬川與張敬峰","prize":"52,500","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J332.gif","scratched":false,"win":5.3,"place":2},{"no":9,"name":"至高心得","draw":2,"form6":"9/10/11/9/10/4","jockey":"梁家俊","trainer":"韋達","age":5,"rating":28,"rtgDelta":"-7","hw":123,"bodyWt":1019,"gear":"SR/TT","career":"0-0-2-19","recent":"9/10/11/9/10/4","rail":"C","dam":"Purple Sage","sire":"Invincible Spirit","damsire":"Danehill Dancer","owner":"天下競馬團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J395.gif","scratched":false,"win":18,"place":4.8},{"no":10,"name":"威威父子","draw":7,"form6":"5/7/12/2/9/4","jockey":"田泰安","trainer":"巫偉傑","age":7,"rating":25,"rtgDelta":"-4","hw":120,"bodyWt":1012,"gear":"V-","career":"1-3-2-34","recent":"5/7/12/2/9/4","rail":"C","dam":"Max It Out","sire":"Press Statement","damsire":"Northern Meteor","owner":"潘可榮與潘自強","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/H419.gif","scratched":false,"win":14,"place":4.7},{"no":11,"name":"東方魅影","draw":3,"form6":"3/2/2/12/2/8","jockey":"潘頓","trainer":"大衛希斯","age":6,"rating":24,"rtgDelta":"0","hw":119,"bodyWt":1064,"gear":"B/TT","career":"0-5-3-29","recent":"3/2/2/12/2/8","rail":"C","dam":"Palatine Hill","sire":"Mikki Isle","damsire":"Palace Music","owner":"Michael N Smith","prize":"100,625","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K028.gif","scratched":false,"win":3.4,"place":1.5},{"no":12,"name":"幸運同行","draw":9,"form6":"13/4/4/2/8/4","jockey":"艾兆禮","trainer":"蔡約翰","age":7,"rating":23,"rtgDelta":"-2","hw":118,"bodyWt":1012,"gear":"B","career":"1-4-1-36","recent":"13/4/4/2/8/4","rail":"C","dam":"Aonair","sire":"Pierro","damsire":"Fastnet Rock","owner":"鄒紹明先生及夫人","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J331.gif","scratched":false,"win":23,"place":5.9}]},{"num":2,"name":"深水灣讓賽","time":"19:10","meta":"19:10 深水灣讓賽　谷草 \"C\" 1200米 第四班 好地","runners":[{"no":1,"name":"紅愛舍","draw":12,"form6":"8/9/1/6/8/4","jockey":"楊明綸","trainer":"韋達","age":7,"rating":59,"rtgDelta":"0","hw":135,"bodyWt":1175,"gear":"B/TT","career":"4-4-0-47","recent":"8/9/1/6/8/4","rail":"C","dam":"Spring In The Air","sire":"Frankel","damsire":"Spring At Last","owner":"李卓然先生及夫人","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/H110.gif","scratched":false,"win":16,"place":3.7},{"no":2,"name":"銳喜","draw":2,"form6":"14/10/14","jockey":"蔡明紹","trainer":"徐雨石","age":5,"rating":58,"rtgDelta":"-4","hw":134,"bodyWt":1023,"gear":"H","career":"0-0-0-3","recent":"14/10/14","rail":"C","dam":"Zanibar","sire":"Deep Field","damsire":"Invincible Spirit","owner":"銳團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L284.gif","scratched":false,"win":15,"place":5.9},{"no":3,"name":"路路勁","draw":8,"form6":"10/2/5/11/8/5","jockey":"田泰安","trainer":"羅富全","age":5,"rating":56,"rtgDelta":"0","hw":132,"bodyWt":1129,"gear":"H/TT","career":"0-2-1-11","recent":"10/2/5/11/8/5","rail":"C","dam":"Jolie Joy","sire":"Zousain","damsire":"Kendargent","owner":"潮州韓江團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K315.gif","scratched":false,"win":9.6,"place":2.9},{"no":4,"name":"馬馳登","draw":7,"form6":"2/4/5/2/4/6","jockey":"艾兆禮","trainer":"黎昭昇","age":5,"rating":56,"rtgDelta":"0","hw":132,"bodyWt":1183,"gear":"TT","career":"0-2-0-9","recent":"2/4/5/2/4/6","rail":"C","dam":"Dentelle","sire":"Darci Brahma","damsire":"Swiss Ace","owner":"Gregory Raymond Tomlinson","prize":"245,700","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L133.gif","scratched":false,"win":4.7,"place":2.2},{"no":5,"name":"飛輪霸","draw":11,"form6":"10/4/7/3/6/9","jockey":"潘明輝","trainer":"姚本輝","age":5,"rating":54,"rtgDelta":"-3","hw":130,"bodyWt":1134,"gear":"TT","career":"1-3-3-14","recent":"10/4/7/3/6/9","rail":"C","dam":"Parjinka","sire":"Cosmic Force","damsire":"I Am Invincible","owner":"沈墨寧、廖世偉與廖仲乾","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K320.gif","scratched":false,"win":16,"place":4.3},{"no":6,"name":"金珀尖子","draw":6,"form6":"13","jockey":"金誠剛","trainer":"大衛希斯","age":3,"rating":52,"rtgDelta":"0","hw":128,"bodyWt":1096,"career":"0-0-0-1","recent":"13","rail":"C","dam":"Now You See","sire":"Written By","damsire":"Magic Albert","owner":"許漢卿","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L353.gif","scratched":false,"win":39,"place":8.1},{"no":7,"name":"銀刺勇士","draw":1,"form6":"8/12/1/12/2/11","jockey":"黃智弘 (-3)","trainer":"方嘉柏","age":6,"rating":52,"rtgDelta":"0","hw":128,"bodyWt":1095,"gear":"TT","career":"3-2-4-25","recent":"8/12/1/12/2/11","rail":"C","dam":"The Pearler","sire":"Charm Spirit","damsire":"Volksraad","owner":"田啟安與鄭宇","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J043.gif","scratched":false,"win":7.4,"place":2.2},{"no":8,"name":"鄉村威龍","draw":10,"form6":"12/3","jockey":"艾道拿","trainer":"蔡約翰","age":4,"rating":51,"rtgDelta":"-1","hw":127,"bodyWt":1095,"career":"0-0-1-2","recent":"12/3","rail":"C","dam":"Miss Leibert","sire":"Invader","damsire":"Falvelon","owner":"香港鄉村俱樂部團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L325.gif","scratched":false,"win":20,"place":4.6},{"no":9,"name":"開心五月","draw":4,"form6":"3/4/12/10/12/8","jockey":"鍾易禮 (-2)","trainer":"告東尼","age":6,"rating":47,"rtgDelta":"0","hw":123,"bodyWt":1147,"gear":"B/TT","career":"2-2-2-28","recent":"3/4/12/10/12/8","rail":"C","dam":"Isadiva","sire":"Delago Deluxe","damsire":"Casino Prince","owner":"陳璟瓏","prize":"134,550","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K016.gif","scratched":false,"win":4,"place":1.6},{"no":10,"name":"比特星","draw":5,"form6":"11/5/10/5/2/2","jockey":"潘頓","trainer":"賀賢","age":6,"rating":43,"rtgDelta":"-2","hw":119,"bodyWt":1037,"gear":"TT","career":"1-4-2-25","recent":"11/5/10/5/2/2","rail":"C","dam":"Terrifying","sire":"Capitalist","damsire":"Stratum","owner":"譚金榮與趙小娜","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J362.gif","scratched":false,"win":5.7,"place":2.3},{"no":11,"name":"有盈勇士","draw":9,"form6":"9/10/12/6/7/1","jockey":"希威森","trainer":"沈集成","age":5,"rating":42,"rtgDelta":"-2","hw":118,"bodyWt":1133,"gear":"B/TT","career":"2-0-0-19","recent":"9/10/12/6/7/1","rail":"C","dam":"Ma Can Do It","sire":"Deep Field","damsire":"Majesticperfection","owner":"有盈賽馬團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K271.gif","scratched":false,"win":21,"place":6.3},{"no":12,"name":"首駿","draw":3,"form6":"12/11/1/4/5/4","jockey":"班德禮","trainer":"游達榮","age":5,"rating":42,"rtgDelta":"0","hw":118,"bodyWt":1138,"gear":"XB-/TT","career":"2-2-2-23","recent":"12/11/1/4/5/4","rail":"C","dam":"Sukhar","sire":"Unite And Conquer","damsire":"Zabeel","owner":"馬興銓","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K189.gif","scratched":false,"win":26,"place":5.2}]},{"num":3,"name":"黃竹坑讓賽","time":"19:40","meta":"19:40 黃竹坑讓賽　谷草 \"C\" 1650米 第四班 好地","runners":[{"no":1,"name":"星願無限","draw":11,"form6":"5/2/8/11/8/5","jockey":"希威森","trainer":"沈集成","age":4,"rating":59,"rtgDelta":"-1","hw":135,"bodyWt":1018,"gear":"CP/TT","career":"0-1-0-7","recent":"5/2/8/11/8/5","rail":"C","dam":"Pwerfect","sire":"Ardrossan","damsire":"Pentire","owner":"邱偉成","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L267.gif","scratched":false,"win":20,"place":5.3},{"no":2,"name":"贏玥","draw":7,"form6":"6/2/4/5/1/6","jockey":"潘頓","trainer":"巫偉傑","age":5,"rating":56,"rtgDelta":"0","hw":132,"bodyWt":1177,"gear":"B/TT","career":"1-1-0-7","recent":"6/2/4/5/1/6","rail":"C","dam":"Reggie","sire":"Shooting To Win","damsire":"Germano","owner":"精力旺勝賽馬團體","prize":"23,400","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L039.gif","scratched":false,"win":5.5,"place":2.4},{"no":3,"name":"彩虹七色","draw":5,"form6":"8/-/4/2/1/11","jockey":"何澤堯","trainer":"呂健威","age":5,"rating":54,"rtgDelta":"0","hw":130,"bodyWt":1071,"gear":"B/TT","career":"1-2-2-14","recent":"8/-/4/2/1/11","rail":"C","dam":"Starossa","sire":"Per Incanto","damsire":"Testa Rossa","owner":"周熙晟與周毓然","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K145.gif","scratched":false,"win":18,"place":5.7},{"no":4,"name":"睿智多寶","draw":6,"form6":"8/9/8/9/2/1","jockey":"艾道拿","trainer":"黎昭昇","age":4,"rating":53,"rtgDelta":"-2","hw":129,"bodyWt":1255,"gear":"V/TT","career":"1-1-1-10","recent":"8/9/8/9/2/1","rail":"C","dam":"Something Silver","sire":"Deep Field","damsire":"Medaglia d'Oro","owner":"24/25 黎昭昇練馬師賽馬團體 (2)","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L044.gif","scratched":false,"win":18,"place":5.2},{"no":5,"name":"凝妙星","draw":3,"form6":"1/6/6/6/8/3","jockey":"奧爾民","trainer":"大衛希斯","age":5,"rating":52,"rtgDelta":"8","hw":128,"bodyWt":1111,"gear":"V","career":"1-1-2-13","recent":"1/6/6/6/8/3","rail":"C","dam":"Trissie","sire":"Wrote","damsire":"Giant's Causeway","owner":"葉仁晉","prize":"655,200","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K444.gif","scratched":false,"win":4.1,"place":2.3},{"no":6,"name":"領航天子","draw":10,"form6":"6/4/4/6/6/5","jockey":"霍宏聲","trainer":"廖康銘","age":6,"rating":52,"rtgDelta":"-2","hw":128,"bodyWt":970,"career":"1-0-1-16","recent":"6/4/4/6/6/5","rail":"C","dam":"Christmas Lily","sire":"Redwood","damsire":"More Than Ready","owner":"胡樂婷","prize":"23,400","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J494.gif","scratched":false,"win":13,"place":4.7},{"no":7,"name":"有情有義","draw":4,"form6":"5/12/4/1/6/2","jockey":"黃智弘 (-3)","trainer":"方嘉柏","age":5,"rating":51,"rtgDelta":"-1","hw":127,"bodyWt":1173,"gear":"TT","career":"2-1-1-15","recent":"5/12/4/1/6/2","rail":"C","dam":"Chickasaw","sire":"Hellbent","damsire":"Flying Spur","owner":"林定國與羅洪芬","prize":"40,950","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K416.gif","scratched":false,"win":9.3,"place":2.9},{"no":8,"name":"蹺妙","draw":2,"form6":"5/9/6/9/6/9","jockey":"周俊樂 (-2)","trainer":"游達榮","age":5,"rating":48,"rtgDelta":"-4","hw":124,"bodyWt":1097,"gear":"XB1","career":"0-0-0-9","recent":"5/9/6/9/6/9","rail":"C","dam":"Ajaayeb","sire":"Capitalist","damsire":"Snitzel","owner":"港僑團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L031.gif","scratched":false,"win":5.2,"place":1.2},{"no":9,"name":"越駿齊歡","draw":1,"form6":"5/12/9/4/11/9","jockey":"梁家俊","trainer":"羅富全","age":5,"rating":48,"rtgDelta":"-3","hw":124,"bodyWt":1093,"gear":"H/TT","career":"0-0-0-10","recent":"5/12/9/4/11/9","rail":"C","dam":"Shanzam","sire":"Ocean Park","damsire":"High Chaparral","owner":"越駿團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L079.gif","scratched":false,"win":10,"place":3.1},{"no":10,"name":"加州活力","draw":8,"form6":"9/7/7/7/4/10","jockey":"艾兆禮","trainer":"告東尼","age":5,"rating":55,"rtgDelta":"-2","hw":131,"bodyWt":1188,"gear":"B/TT","career":"4-0-3-33","recent":"9/7/7/7/4/10","rail":"C","dam":"Obama Rule","sire":"Mehmas","damsire":"Danehill Dancer","owner":"梁舜茵","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J131.gif","scratched":false,"win":14,"place":4.6},{"no":11,"name":"光明傳承","draw":9,"form6":"10/12/8/11/6/2","jockey":"班德禮","trainer":"葉楚航","age":7,"rating":43,"rtgDelta":"-5","hw":119,"bodyWt":1104,"gear":"B/SR2","career":"2-1-1-28","recent":"10/12/8/11/6/2","rail":"C","dam":"Solar Kitty","sire":"Star Witness","damsire":"Northern Meteor","owner":"23/24 葉楚航練馬師賽馬團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J215.gif","scratched":false,"win":30,"place":7.1},{"no":12,"name":"得意佳作","draw":12,"form6":"10/3/10/3/6/9","jockey":"田泰安","trainer":"姚本輝","age":8,"rating":42,"rtgDelta":"-4","hw":118,"bodyWt":1066,"gear":"TT","career":"4-4-10-53","recent":"10/3/10/3/6/9","rail":"C","dam":"Kayleen","sire":"Tarzino","damsire":"Towkay","owner":"陳耀星、陳湛文、陳詠茵與陳湛偉","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/G125.gif","scratched":false,"win":15,"place":4.4}]},{"num":4,"name":"深水灣讓賽","time":"20:10","meta":"20:10 深水灣讓賽　谷草 \"C\" 1200米 第四班 好地","runners":[{"no":1,"name":"沙井之友","draw":8,"form6":"10/5/4/7/4/4","jockey":"周俊樂 (-2)","trainer":"巫偉傑","age":4,"rating":58,"rtgDelta":"-2","hw":135,"bodyWt":1117,"gear":"TT","career":"0-1-0-10","recent":"10/5/4/7/4/4","rail":"C","dam":"True Potential","sire":"Sergei Prokofiev","damsire":"Kodiac","owner":"沙井之友團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K202.gif","scratched":false,"win":6.9,"place":3},{"no":2,"name":"智勝一籌","draw":10,"form6":"8/12/12/7/11","jockey":"蔡明紹","trainer":"蘇偉賢","age":4,"rating":58,"rtgDelta":"-3","hw":135,"bodyWt":1066,"gear":"TT","career":"0-0-0-5","recent":"8/12/12/7/11","rail":"C","dam":"Fratianne","sire":"Zoustar","damsire":"Lonhro","owner":"天下無雙團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L249.gif","scratched":false,"win":21,"place":7.3},{"no":3,"name":"應龍飛影","draw":6,"form6":"4/4/1/11/3/2","jockey":"袁幸堯 (-10)","trainer":"伍鵬志","age":4,"rating":55,"rtgDelta":"0","hw":132,"bodyWt":1195,"gear":"CP1/TT","career":"1-1-1-9","recent":"4/4/1/11/3/2","rail":"C","dam":"She's A Storm","sire":"D'Argento","damsire":"Artie Schiller","owner":"馬栢鴻","prize":"70,200","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L083.gif","scratched":false,"win":5.8,"place":2},{"no":4,"name":"星辰千帥","draw":7,"form6":"1/2/5/2/11/3","jockey":"艾道拿","trainer":"賀賢","age":5,"rating":54,"rtgDelta":"5","hw":131,"bodyWt":1197,"gear":"V/TT","career":"1-3-2-12","recent":"1/2/5/2/11/3","rail":"C","dam":"Margaux","sire":"Needs Further","damsire":"Exceed And Excel","owner":"韓文傑","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K325.gif","scratched":false,"win":12,"place":1.5},{"no":5,"name":"莊家班","draw":3,"form6":"11/4/7/11/10/10","jockey":"黃智弘 (-3)","trainer":"沈集成","age":4,"rating":53,"rtgDelta":"-4","hw":130,"bodyWt":1056,"gear":"B-/TT","career":"0-0-0-6","recent":"11/4/7/11/10/10","rail":"C","dam":"Tripled","sire":"Doubtland","damsire":"General Nediym","owner":"莊泳濤與莊嘉詠","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L115.gif","scratched":false,"win":25,"place":4.5},{"no":6,"name":"快樂神駒","draw":2,"form6":"4/2/12/4/2/4","jockey":"潘頓","trainer":"廖康銘","age":4,"rating":52,"rtgDelta":"0","hw":129,"bodyWt":1103,"career":"0-2-1-8","recent":"4/2/12/4/2/4","rail":"C","dam":"Lukinha","sire":"Tiger Heart","damsire":"Vettori","owner":"余潤興","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L050.gif","scratched":false,"win":2.3,"place":1.3},{"no":7,"name":"震撼人心","draw":12,"form6":"12/3","jockey":"艾兆禮","trainer":"蔡約翰","age":4,"rating":52,"rtgDelta":"0","hw":129,"bodyWt":1092,"gear":"B1","career":"0-0-1-2","recent":"12/3","rail":"C","dam":"Savanite","sire":"Shocking","damsire":"Savabeel","owner":"盧楚鏘先生及夫人","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L420.gif","scratched":false,"win":28,"place":8.3},{"no":8,"name":"禪勝閃亮","draw":5,"form6":"4/2/5","jockey":"希威森","trainer":"呂健威","age":3,"rating":51,"hw":128,"bodyWt":993,"gear":"CP1/TT1","career":"0-1-0-3","recent":"4/2/5","rail":"C","dam":"Ailish","sire":"Practical Joke","damsire":"Twirling Candy","owner":"禪勝賽馬團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L051.gif","scratched":false,"win":20,"place":4.9},{"no":9,"name":"將傲","draw":4,"form6":"4/4/3/7","jockey":"奧爾民","trainer":"韋達","age":4,"rating":49,"rtgDelta":"-1","hw":126,"bodyWt":1088,"gear":"XB/H1/P1","career":"0-0-1-4","recent":"4/4/3/7","rail":"C","dam":"Jolie Blonde","sire":"Savabeel","damsire":"Testa Rossa","owner":"七俠五義團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L277.gif","scratched":false,"win":11,"place":3.6},{"no":10,"name":"平天雄","draw":9,"form6":"12/10/10/14/14/11","jockey":"潘明輝","trainer":"丁冠豪","age":5,"rating":46,"rtgDelta":"-5","hw":123,"bodyWt":1260,"career":"0-0-0-9","recent":"12/10/10/14/14/11","rail":"C","dam":"Miss Gai Flyer","sire":"Capitalist","damsire":"Flying Spur","owner":"張興來","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K407.gif","scratched":false,"win":28,"place":8},{"no":11,"name":"焦點","draw":1,"form6":"9/2/4/1/1/7","jockey":"田泰安","trainer":"游達榮","age":8,"rating":44,"rtgDelta":"0","hw":121,"bodyWt":1057,"gear":"B/TT","career":"4-3-2-40","recent":"9/2/4/1/1/7","rail":"C","dam":"Apamurra","sire":"Medaglia d'Oro","damsire":"Lonhro","owner":"雷聲傳","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/H173.gif","scratched":false,"win":20,"place":5.5},{"no":12,"name":"三強","draw":11,"form6":"10/8/9/8/3/3","jockey":"楊明綸","trainer":"鄭俊偉","age":6,"rating":43,"rtgDelta":"-3","hw":120,"bodyWt":1131,"career":"1-0-3-19","recent":"10/8/9/8/3/3","rail":"C","dam":"Madeenaty","sire":"Dundeel","damsire":"Exceed And Excel","owner":"方奕聰、何國成與蘇偉強","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K229.gif","scratched":false,"win":25,"place":6.3}]},{"num":5,"name":"香港鄉村俱樂部挑戰盃（讓賽）","time":"20:40","meta":"20:40 香港鄉村俱樂部挑戰盃（讓賽）　谷草 \"C\" 1650米 第四班 好地","runners":[{"no":1,"name":"本領非凡","draw":9,"form6":"6/2/2/9/2/4","jockey":"何澤堯","trainer":"羅富全","age":7,"rating":59,"rtgDelta":"0","hw":135,"bodyWt":1060,"gear":"TT","career":"2-5-1-30","recent":"6/2/2/9/2/4","rail":"C","dam":"La Praline","sire":"Sacred Falls","damsire":"Anabaa","owner":"許玉漢","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J137.gif","scratched":false,"win":12,"place":4.2},{"no":2,"name":"大文豪","draw":5,"form6":"9/9/12/13/13/12","jockey":"奧爾民","trainer":"姚本輝","age":5,"rating":57,"rtgDelta":"-4","hw":133,"bodyWt":1161,"gear":"V/TT","career":"0-0-0-6","recent":"9/9/12/13/13/12","rail":"C","dam":"Opulent","sire":"Embellish","damsire":"Keeper","owner":"李敏兒與何志豪","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L134.gif","scratched":false,"win":15,"place":4.7},{"no":3,"name":"大學生","draw":1,"form6":"10/9/5/5/10/5","jockey":"金誠剛","trainer":"韋達","age":7,"rating":52,"rtgDelta":"-4","hw":128,"bodyWt":1224,"gear":"CP-/SR2/TT","career":"3-1-4-44","recent":"10/9/5/5/10/5","rail":"C","dam":"Timbuktu","sire":"Galileo","damsire":"Fastnet Rock","owner":"庾柱林","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/H116.gif","scratched":false,"win":8.1,"place":2.4},{"no":4,"name":"赤風驪","draw":2,"form6":"11/2/8/10/6/11","jockey":"霍宏聲","trainer":"方嘉柏","age":5,"rating":52,"rtgDelta":"-1","hw":128,"bodyWt":1013,"gear":"TT","career":"0-1-0-9","recent":"11/2/8/10/6/11","rail":"C","dam":"Star Central","sire":"Shamus Award","damsire":"Star Witness","owner":"麒麟得勝團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L093.gif","scratched":false,"win":10,"place":3},{"no":5,"name":"創科群英","draw":3,"form6":"3/3/6/6/8/1","jockey":"周俊樂 (-2)","trainer":"游達榮","age":5,"rating":50,"rtgDelta":"-1","hw":126,"bodyWt":1149,"gear":"SR/TT","career":"1-1-3-14","recent":"3/3/6/6/8/1","rail":"C","dam":"Mary Lou","sire":"Capitalist","damsire":"Fastnet Rock","owner":"吳自豪、莊子雄、梁少康與吳宏豪","prize":"134,550","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K319.gif","scratched":false,"win":5.7,"place":1.8},{"no":6,"name":"越駿聯歡","draw":6,"form6":"3/6/5/6","jockey":"梁家俊","trainer":"黎昭昇","age":4,"rating":48,"rtgDelta":"0","hw":124,"bodyWt":1115,"gear":"CP","career":"0-0-1-4","recent":"3/6/5/6","rail":"C","dam":"Fibbers","sire":"Hellbent","damsire":"Savabeel","owner":"陳東、盧永文、關華與黃廸欣","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L202.gif","scratched":false,"win":6.8,"place":3},{"no":7,"name":"滿洛城","draw":7,"form6":"6/2/1/9/6/6","jockey":"班德禮","trainer":"大衛希斯","age":4,"rating":47,"rtgDelta":"0","hw":123,"bodyWt":1047,"gear":"B","career":"1-1-1-13","recent":"6/2/1/9/6/6","rail":"C","dam":"Stella Street","sire":"Maurice","damsire":"Street Sense","owner":"暗飛聲團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K374.gif","scratched":false,"win":9.7,"place":3},{"no":8,"name":"金駒永騰","draw":12,"form6":"1/5/7/14/11/11","jockey":"黃智弘 (-3)","trainer":"伍鵬志","age":6,"rating":47,"rtgDelta":"7","hw":123,"bodyWt":1203,"gear":"B","career":"1-1-1-22","recent":"1/5/7/14/11/11","rail":"C","dam":"Callana","sire":"Put It Back","damsire":"Dynaformer","owner":"友信念團體","prize":"655,200","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J398.gif","scratched":false,"win":11,"place":2.8},{"no":9,"name":"爆竹","draw":11,"form6":"1/6/3/7/5/4","jockey":"田泰安","trainer":"告東尼","age":5,"rating":46,"rtgDelta":"6","hw":122,"bodyWt":1095,"gear":"TT","career":"1-0-1-10","recent":"1/6/3/7/5/4","rail":"C","dam":"Misasio","sire":"Sooboog","damsire":"Strategic","owner":"何猷亨","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L065.gif","scratched":false,"win":7.1,"place":3.1},{"no":10,"name":"揀馬之皇","draw":8,"form6":"4/12/12/12/11/12","jockey":"潘明輝","trainer":"賀賢","age":5,"rating":44,"rtgDelta":"-4","hw":120,"bodyWt":1049,"career":"0-0-0-8","recent":"4/12/12/12/11/12","rail":"C","dam":"Sharp Proposition","sire":"Puccini","damsire":"Guillotine","owner":"三三捌競馬團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K397.gif","scratched":false,"win":26,"place":6.6},{"no":11,"name":"健康小馬","draw":4,"form6":"11/13/6/11/14","jockey":"楊明綸","trainer":"鄭俊偉","age":5,"rating":42,"rtgDelta":"-4","hw":118,"bodyWt":1020,"gear":"H/P","career":"0-0-0-5","recent":"11/13/6/11/14","rail":"C","dam":"Sebrings Drama","sire":"Proisir","damsire":"Sebring","owner":"曾佐禧","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L046.gif","scratched":false,"win":38,"place":7.6}]},{"num":6,"name":"香島讓賽","time":"21:10","meta":"21:10 香島讓賽　谷草 \"C\" 1000米 第四班 好地","runners":[{"no":1,"name":"福進","draw":6,"form6":"1/1/6/4/7/5","jockey":"何澤堯","trainer":"方嘉柏","age":5,"rating":59,"rtgDelta":"7","hw":135,"bodyWt":1208,"gear":"TT","career":"2-0-0-8","recent":"1/1/6/4/7/5","rail":"C","dam":"Our Secret Sister","sire":"Starspangledbanner","damsire":"Toorak Toff","owner":"陳永光、陳欣琪與陳芳琪","prize":"655,200","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K529.gif","scratched":false,"win":4.2,"place":2},{"no":2,"name":"友駿同心","draw":4,"form6":"11/10/10/11","jockey":"梁家俊","trainer":"蘇偉賢","age":5,"rating":57,"rtgDelta":"-4","hw":133,"bodyWt":1168,"gear":"E/XB/TT","career":"0-0-0-4","recent":"11/10/10/11","rail":"C","dam":"Theatric","sire":"Magna Grecia","damsire":"Casino Prince","owner":"友駿部團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L214.gif","scratched":false,"win":27,"place":7.3},{"no":3,"name":"藍地球","draw":8,"form6":"9/8/9/11/9/9","jockey":"奧爾民","trainer":"伍鵬志","age":5,"rating":55,"rtgDelta":"-2","hw":131,"bodyWt":1159,"gear":"B/TT","career":"1-0-0-12","recent":"9/8/9/11/9/9","rail":"C","dam":"Alucinari","sire":"Blue Point","damsire":"Street Cry","owner":"馬博文","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K468.gif","scratched":false,"win":18,"place":4.9},{"no":4,"name":"巴閉王","draw":3,"form6":"2/6/4/2/2/3","jockey":"周俊樂 (-2)","trainer":"呂健威","age":5,"rating":55,"rtgDelta":"1","hw":131,"bodyWt":1041,"gear":"CP/XB","career":"0-5-1-16","recent":"2/6/4/2/2/3","rail":"C","dam":"Appian Way","sire":"Written Tycoon","damsire":"Exceed And Excel","owner":"麥啟聰","prize":"245,700","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K479.gif","scratched":false,"win":3.2,"place":1.6},{"no":5,"name":"佐治傳奇","draw":12,"form6":"3/7/3/3/3/4","jockey":"艾兆禮","trainer":"告東尼","age":4,"rating":52,"rtgDelta":"0","hw":128,"bodyWt":1092,"gear":"B/TT","career":"0-1-4-7","recent":"3/7/3/3/3/4","rail":"C","dam":"Lyuba","sire":"Shalaa","damsire":"Turffontein","owner":"鄭加文、蔡敬業與李嘉俊","prize":"134,550","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L007.gif","scratched":false,"win":8.9,"place":3.7},{"no":6,"name":"升升雙息","draw":10,"form6":"6/10/8/2","jockey":"潘明輝","trainer":"沈集成","age":4,"rating":50,"rtgDelta":"-2","hw":126,"bodyWt":1057,"gear":"TT","career":"0-1-0-4","recent":"6/10/8/2","rail":"C","dam":"Copiapino","sire":"Darci Brahma","damsire":"Medaglia d'Oro","owner":"馬貝貝","prize":"23,400","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L291.gif","scratched":false,"win":16,"place":2.1},{"no":7,"name":"雙劍合璧","draw":2,"form6":"12/10/2","jockey":"班德禮","trainer":"大衛希斯","age":3,"rating":50,"hw":126,"bodyWt":1011,"gear":"BK-","career":"0-1-0-3","recent":"12/10/2","rail":"C","dam":"Mulhimah","sire":"Capitalist","damsire":"Snitzel","owner":"司徒嘉銘與文宇","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L290.gif","scratched":false,"win":37,"place":8.9},{"no":8,"name":"螢影飛馳","draw":11,"form6":"12/5/12/14/7/11","jockey":"袁幸堯 (-10)","trainer":"徐雨石","age":6,"rating":48,"rtgDelta":"-4","hw":124,"bodyWt":1165,"gear":"B","career":"0-0-0-10","recent":"12/5/12/14/7/11","rail":"C","dam":"Miss Hong Kong","sire":"Cluster","damsire":"Fusaichi Pegasus","owner":"駿競之友團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K228.gif","scratched":false,"win":33,"place":8.2},{"no":9,"name":"天火同人","draw":7,"form6":"4/3/3/6/3/7","jockey":"黃寶妮 (-7)","trainer":"韋達","age":9,"rating":47,"rtgDelta":"-2","hw":123,"bodyWt":1095,"gear":"B/TT","career":"5-7-7-55","recent":"4/3/3/6/3/7","rail":"C","dam":"Ms Mazetti","sire":"Brazen Beau","damsire":"Lonhro","owner":"黃浩明","prize":"70,200","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/E175.gif","scratched":false,"win":10,"place":2.5},{"no":10,"name":"領航多財","draw":5,"form6":"12/13/13","jockey":"巫顯東 (-2)","trainer":"鄭俊偉","age":4,"rating":46,"rtgDelta":"-4","hw":122,"bodyWt":1147,"gear":"TT","career":"0-0-0-3","recent":"12/13/13","rail":"C","dam":"Permesso","sire":"Darci Brahma","damsire":"No Excuse Needed","owner":"胡偉林","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L101.gif","scratched":false,"win":34,"place":6.3},{"no":11,"name":"萬眾開心","draw":9,"form6":"1/7/8/6/5/3","jockey":"蔡明紹","trainer":"黎昭昇","age":7,"rating":44,"rtgDelta":"6","hw":120,"bodyWt":1180,"gear":"TT","career":"4-3-3-37","recent":"1/7/8/6/5/3","rail":"C","dam":"Light Mozart","sire":"Sweynesse","damsire":"Mozart","owner":"萬眾一心團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/H208.gif","scratched":false,"win":9.1,"place":3.2},{"no":12,"name":"馬運高","draw":1,"form6":"5/11/7/6/4","jockey":"田泰安","trainer":"文家良","age":4,"rating":42,"rtgDelta":"-4","hw":118,"bodyWt":1210,"gear":"H","career":"0-0-0-5","recent":"5/11/7/6/4","rail":"C","dam":"Sorcha Rose","sire":"Anders","damsire":"Stravinsky","owner":"莊國明、陳勵儒與伍艷萍","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L175.gif","scratched":false,"win":8.5,"place":2.8}]},{"num":7,"name":"畢拿山讓賽","time":"21:45","meta":"21:45 畢拿山讓賽　谷草 \"C\" 1200米 第三班 好地","runners":[{"no":1,"name":"東來欣賞","draw":4,"form6":"9/2/1/2/5/6","jockey":"周俊樂 (-2)","trainer":"告東尼","age":6,"rating":75,"rtgDelta":"0","hw":134,"bodyWt":1121,"gear":"TT","career":"4-6-1-28","recent":"9/2/1/2/5/6","rail":"C","dam":"O'Sabrina","sire":"Wrote","damsire":"Snitzel","owner":"曾向東與曾向欣","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J290.gif","scratched":false,"win":5.5,"place":2.4},{"no":2,"name":"乘數表","draw":3,"form6":"5/6/8/4/5/1","jockey":"艾道拿","trainer":"羅富全","age":4,"rating":75,"rtgDelta":"0","hw":134,"bodyWt":1113,"career":"1-0-1-14","recent":"5/6/8/4/5/1","rail":"C","dam":"Symbol Of Love","sire":"Kodiac","damsire":"Shamardal","owner":"蕭楊顯婷","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K352.gif","scratched":false,"win":12,"place":3.6},{"no":3,"name":"天星","draw":10,"form6":"6/13/8/10/7/6","jockey":"潘頓","trainer":"大衛希斯","age":5,"rating":74,"rtgDelta":"-1","hw":133,"bodyWt":1102,"gear":"B","career":"3-2-1-21","recent":"6/13/8/10/7/6","rail":"C","dam":"Roses In The Glen","sire":"Alpine Eagle","damsire":"Hussonet","owner":"Prem Fathechand Melwani","prize":"37,200","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K234.gif","scratched":false,"win":8.5,"place":1.8},{"no":4,"name":"競駿皇者","draw":12,"form6":"4/3/6/5/3/3","jockey":"霍宏聲","trainer":"游達榮","age":5,"rating":72,"rtgDelta":"-2","hw":131,"bodyWt":1080,"gear":"B/TT","career":"2-0-3-15","recent":"4/3/6/5/3/3","rail":"C","dam":"Emirate Jewel","sire":"Holy Roman Emperor","damsire":"Pivotal","owner":"競駿會有限公司","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K011.gif","scratched":false,"win":18,"place":4.7},{"no":5,"name":"傲聖","draw":5,"form6":"10/11","jockey":"潘明輝","trainer":"賀賢","age":4,"rating":70,"rtgDelta":"-4","hw":129,"bodyWt":1110,"career":"0-0-0-2","recent":"10/11","rail":"C","dam":"Granny Red Shoes","sire":"Zoustar","damsire":"Not A Single Doubt","owner":"美亞拉團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L384.gif","scratched":false,"win":35,"place":8.2},{"no":6,"name":"電源之駒","draw":7,"form6":"5/4/1/6/6/4","jockey":"梁家俊","trainer":"廖康銘","age":8,"rating":68,"rtgDelta":"0","hw":127,"bodyWt":1101,"gear":"B","career":"7-6-7-64","recent":"5/4/1/6/6/4","rail":"C","dam":"Terse","sire":"Equiano","damsire":"Dansili","owner":"吳家萌先生及夫人","prize":"65,100","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/E301.gif","scratched":false,"win":12,"place":3.7},{"no":7,"name":"加州本事","draw":11,"form6":"5/8/3/2/3/1","jockey":"蔡明紹","trainer":"巫偉傑","age":5,"rating":65,"rtgDelta":"0","hw":124,"bodyWt":1079,"gear":"B/TT","career":"2-4-4-17","recent":"5/8/3/2/3/1","rail":"C","dam":"Lilith","sire":"Capitalist","damsire":"Hinchinbrook","owner":"梁樂皓玲","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J370.gif","scratched":false,"win":12,"place":3.4},{"no":8,"name":"首飾悟空","draw":2,"form6":"2/5/8/12/1/6","jockey":"艾兆禮","trainer":"蔡約翰","age":5,"rating":65,"rtgDelta":"2","hw":124,"bodyWt":1175,"gear":"TT","career":"1-1-0-11","recent":"2/5/8/12/1/6","rail":"C","dam":"Orphea","sire":"Too Darn Hot","damsire":"Fastnet Rock","owner":"董滿輝","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K314.gif","scratched":false,"win":4.9,"place":2.1},{"no":9,"name":"安康萬里","draw":1,"form6":"9/13/8/10/12/5","jockey":"班德禮","trainer":"呂健威","age":6,"rating":64,"rtgDelta":"-2","hw":123,"bodyWt":1118,"gear":"V","career":"5-5-1-31","recent":"9/13/8/10/12/5","rail":"C","dam":"Epitomise","sire":"Exceed And Excel","damsire":"More Than Ready","owner":"嚴美鳳與嚴文熙","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J158.gif","scratched":false,"win":18,"place":4.7},{"no":10,"name":"正極","draw":8,"form6":"7/1/11/11/7/7","jockey":"黃智弘 (-3)","trainer":"沈集成","age":5,"rating":63,"rtgDelta":"0","hw":122,"bodyWt":1166,"gear":"B/TT","career":"1-1-0-16","recent":"7/1/11/11/7/7","rail":"C","dam":"Mysterious Light","sire":"I Am Invincible","damsire":"Fantastic Light","owner":"蕭劍平","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K367.gif","scratched":false,"win":19,"place":6},{"no":11,"name":"盈妍威楓","draw":9,"form6":"1/10/5/6/8/7","jockey":"袁幸堯 (-10)","trainer":"伍鵬志","age":5,"rating":62,"rtgDelta":"6","hw":121,"bodyWt":1113,"gear":"B/TT","career":"2-2-4-24","recent":"1/10/5/6/8/7","rail":"C","dam":"Rely On Me","sire":"Starspangledbanner","damsire":"Kyllachy","owner":"楊挺楓與黃秀娟","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J300.gif","scratched":false,"win":15,"place":4.7},{"no":12,"name":"丞匡掠影","draw":6,"form6":"8/6/13/8/8/8","jockey":"鍾易禮 (-2)","trainer":"徐雨石","age":5,"rating":61,"rtgDelta":"-4","hw":120,"bodyWt":1247,"gear":"B","career":"0-0-0-9","recent":"8/6/13/8/8/8","rail":"C","dam":"Pleiades","sire":"Frosted","damsire":"Redoute's Choice","owner":"不爭善勝團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L168.gif","scratched":false,"win":4.5,"place":2.2}]},{"num":8,"name":"畢拿山讓賽","time":"22:15","meta":"22:15 畢拿山讓賽　谷草 \"C\" 1200米 第三班 好地","runners":[{"no":1,"name":"人和家興","draw":2,"form6":"6/1/8/2/10/10","jockey":"霍宏聲","trainer":"大衛希斯","age":10,"rating":76,"rtgDelta":"0","hw":135,"bodyWt":1214,"gear":"B/TT","career":"11-10-9-81","recent":"6/1/8/2/10/10","rail":"C","dam":"Fly To Win","sire":"Magnus","damsire":"Danewin","owner":"張明敏、張英豪、李宗德與鄭景超","prize":"37,200","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/E061.gif","scratched":false,"win":8.5,"place":3},{"no":2,"name":"團結勇士","draw":8,"form6":"7/1/7/1/9/2","jockey":"梁家俊","trainer":"鄭俊偉","age":5,"rating":76,"rtgDelta":"0","hw":135,"bodyWt":1162,"gear":"H/TT","career":"4-3-2-18","recent":"7/1/7/1/9/2","rail":"C","dam":"Witless","sire":"Hellbent","damsire":"Stratum","owner":"陳添成與彭慧克","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K340.gif","scratched":false,"win":14,"place":3.7},{"no":3,"name":"富心星","draw":4,"form6":"1/10/5/3/1/1","jockey":"何澤堯","trainer":"方嘉柏","age":5,"rating":70,"rtgDelta":"6","hw":129,"bodyWt":1181,"gear":"TT","career":"4-0-3-22","recent":"1/10/5/3/1/1","rail":"C","dam":"Miss Amajardan","sire":"Capitalist","damsire":"Hinchinbrook","owner":"關睿文","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K125.gif","scratched":false,"win":13,"place":4.7},{"no":4,"name":"久久為昇","draw":1,"form6":"12/3/10/4/4/2","jockey":"奧爾民","trainer":"賀賢","age":5,"rating":70,"rtgDelta":"-1","hw":129,"bodyWt":1021,"gear":"XB","career":"0-1-1-6","recent":"12/3/10/4/4/2","rail":"C","dam":"Love Days","sire":"Puissance de Lune","damsire":"Bel Esprit","owner":"何駿杰","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K516.gif","scratched":false,"win":7.6,"place":2.7},{"no":5,"name":"飛馬座","draw":11,"form6":"2/7/8/6/4/7","jockey":"周俊樂 (-2)","trainer":"徐雨石","age":5,"rating":68,"rtgDelta":"2","hw":127,"bodyWt":1138,"gear":"TT","career":"1-1-0-10","recent":"2/7/8/6/4/7","rail":"C","dam":"Lobola","sire":"Encryption","damsire":"Anabaa","owner":"獎金獵人團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L075.gif","scratched":false,"win":19,"place":6.6},{"no":6,"name":"富國兄弟","draw":7,"form6":"1/12/6/2/2/5","jockey":"田泰安","trainer":"葉楚航","age":5,"rating":67,"rtgDelta":"6","hw":126,"bodyWt":1116,"gear":"TT","career":"3-2-4-26","recent":"1/12/6/2/2/5","rail":"C","dam":"Blossom Deary","sire":"U S Navy Flag","damsire":"Duke Of Marmalade","owner":"楊駿宏、楊浩宏與楊中宏","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J396.gif","scratched":false,"win":16,"place":3.8},{"no":7,"name":"勇霸龍","draw":6,"form6":"8/13/4/3/1/3","jockey":"艾道拿","trainer":"黎昭昇","age":6,"rating":64,"rtgDelta":"-2","hw":123,"bodyWt":1253,"gear":"B-/TT-","career":"4-6-6-38","recent":"8/13/4/3/1/3","rail":"C","dam":"Sessantesimo","sire":"Star Turn","damsire":"Flying Spur","owner":"九龍塘會團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J237.gif","scratched":false,"win":20,"place":6.4},{"no":8,"name":"繼往開來","draw":5,"form6":"2/1/5/11/10/9","jockey":"艾兆禮","trainer":"文家良","age":5,"rating":63,"rtgDelta":"2","hw":122,"bodyWt":1098,"gear":"B","career":"1-1-0-8","recent":"2/1/5/11/10/9","rail":"C","dam":"Snowfall","sire":"Swiss Ace","damsire":"Postponed","owner":"張寶倫","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L096.gif","scratched":false,"win":2.7,"place":1.2},{"no":9,"name":"蓮冠皇","draw":9,"form6":"7/5/9/7/11/11","jockey":"希威森","trainer":"廖康銘","age":5,"rating":63,"rtgDelta":"-3","hw":122,"bodyWt":1026,"gear":"CP","career":"2-2-1-14","recent":"7/5/9/7/11/11","rail":"C","dam":"L'Etoile","sire":"Royal Meeting","damsire":"Pierro","owner":"顏景蓮","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K186.gif","scratched":false,"win":12,"place":3.3},{"no":10,"name":"喵喵怪","draw":12,"form6":"1/2/6/4/3/3","jockey":"袁幸堯 (-10)","trainer":"巫偉傑","age":6,"rating":63,"rtgDelta":"7","hw":122,"bodyWt":1094,"gear":"V/TT","career":"3-5-2-21","recent":"1/2/6/4/3/3","rail":"C","dam":"Avanti Rose","sire":"Showtime","damsire":"Ambidexter","owner":"廖舜康","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J487.gif","scratched":false,"win":15,"place":3.1},{"no":11,"name":"驕陽雄心","draw":3,"form6":"1/3/1/4/4/9","jockey":"黃智弘 (-3)","trainer":"沈集成","age":4,"rating":62,"rtgDelta":"6","hw":121,"bodyWt":1029,"gear":"CP/TT","career":"2-0-2-8","recent":"1/3/1/4/4/9","rail":"C","dam":"Sarawak","sire":"D'Argento","damsire":"Hussonet","owner":"馬栢鴻與文沛堃","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K553.gif","scratched":false,"win":10,"place":3.7},{"no":12,"name":"亞機拉","draw":10,"form6":"13/10/11/6/6/1","jockey":"鍾易禮 (-2)","trainer":"告東尼","age":7,"rating":61,"rtgDelta":"-3","hw":120,"bodyWt":1062,"gear":"TT","career":"4-4-0-41","recent":"13/10/11/6/6/1","rail":"C","dam":"Penny Drops","sire":"Outstrip","damsire":"Invincible Spirit","owner":"蕭劍新","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/H113.gif","scratched":false,"win":18,"place":6.1}]},{"num":9,"name":"大坑讓賽","time":"22:50","meta":"22:50 大坑讓賽　谷草 \"C\" 1800米 第三班 好地","runners":[{"no":1,"name":"嘉應傳承","draw":1,"form6":"5/7/2/3/7/7","jockey":"艾兆禮","trainer":"伍鵬志","age":6,"rating":80,"rtgDelta":"-3","hw":135,"bodyWt":1192,"gear":"CP/TT","career":"1-2-3-20","recent":"5/7/2/3/7/7","rail":"C","dam":"War Goddess","sire":"Churchill","damsire":"Champs Elysees","owner":"開心嘉應團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J075.gif","scratched":false,"win":5.3,"place":4.7},{"no":2,"name":"紫荊傳令","draw":5,"form6":"4/7/5/12/2/11","jockey":"潘頓","trainer":"游達榮","age":4,"rating":80,"rtgDelta":"-2","hw":135,"bodyWt":1064,"gear":"XB-/TT","career":"0-1-0-6","recent":"4/7/5/12/2/11","rail":"C","dam":"Archangel Gabriel","sire":"Saxon Warrior","damsire":"Arch","owner":"陳國泰與陳李妮","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L108.gif","scratched":false,"win":5.5,"place":2.6},{"no":3,"name":"凌登","draw":7,"form6":"1/2/1/4/2/4","jockey":"奧爾民","trainer":"沈集成","age":5,"rating":80,"rtgDelta":"6","hw":135,"bodyWt":1140,"gear":"B1/TT","career":"2-3-0-7","recent":"1/2/1/4/2/4","rail":"C","dam":"Command More","sire":"Brutal","damsire":"More Than Ready","owner":"王靜嫻","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L151.gif","scratched":false,"win":15,"place":3.4},{"no":4,"name":"平凡騎士","draw":3,"form6":"8/13/7/8/8/8","jockey":"霍宏聲","trainer":"方嘉柏","age":5,"rating":77,"rtgDelta":"-3","hw":132,"bodyWt":1067,"gear":"B-/XB-/H2","career":"1-1-0-16","recent":"8/13/7/8/8/8","rail":"C","dam":"Sharliyna","sire":"Harzand","damsire":"Pivotal","owner":"24/25 方嘉柏練馬師賽馬團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K161.gif","scratched":false,"win":14,"place":4},{"no":5,"name":"好實力","draw":12,"form6":"3/3/2/5/1/4","jockey":"周俊樂 (-2)","trainer":"呂健威","age":4,"rating":76,"rtgDelta":"1","hw":131,"bodyWt":1086,"gear":"TT","career":"2-1-2-12","recent":"3/3/2/5/1/4","rail":"C","dam":"Naive","sire":"Time Test","damsire":"Nayef","owner":"好食團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K381.gif","scratched":false,"win":13,"place":3.5},{"no":6,"name":"將義","draw":8,"form6":"1/10/2/4/4/10","jockey":"何澤堯","trainer":"巫偉傑","age":6,"rating":71,"rtgDelta":"6","hw":126,"bodyWt":1141,"gear":"TT","career":"3-2-3-28","recent":"1/10/2/4/4/10","rail":"C","dam":"Pinstripe","sire":"U S Navy Flag","damsire":"Pins","owner":"七俠五義團體","prize":"1,148,000","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/J446.gif","scratched":false,"win":15,"place":3.8},{"no":7,"name":"浪漫鬥士","draw":2,"form6":"9/2/1/2/6/9","jockey":"黃智弘 (-3)","trainer":"沈集成","age":3,"rating":71,"rtgDelta":"0","hw":126,"bodyWt":1003,"gear":"CP1/TT","career":"1-2-0-7","recent":"9/2/1/2/6/9","rail":"C","dam":"Facade","sire":"Ten Sovereigns","damsire":"Galileo","owner":"劉栢輝","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L240.gif","scratched":false,"win":17,"place":4.7},{"no":8,"name":"豐辰","draw":9,"form6":"4/2/1/6/9/5","jockey":"田泰安","trainer":"徐雨石","age":5,"rating":71,"rtgDelta":"0","hw":126,"bodyWt":1129,"gear":"H","career":"5-2-6-28","recent":"4/2/1/6/9/5","rail":"C","dam":"Holly Holy","sire":"Almanzor","damsire":"Dylan Thomas","owner":"無極限團體","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K004.gif","scratched":false,"win":11,"place":3.4},{"no":9,"name":"中國心","draw":11,"form6":"3/5/3/2/1/1","jockey":"楊明綸","trainer":"大衛希斯","age":5,"rating":70,"rtgDelta":"0","hw":125,"bodyWt":1109,"gear":"TT1","career":"2-3-2-12","recent":"3/5/3/2/1/1","rail":"C","dam":"Miracle Miss","sire":"Super Seth","damsire":"O'Reilly","owner":"24/25 大衛希斯練馬師賽馬團體","prize":"235,750","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/K395.gif","scratched":false,"win":6.8,"place":2.1},{"no":10,"name":"風將","draw":10,"form6":"2/9/13/7/10/7","jockey":"蔡明紹","trainer":"告東尼","age":4,"rating":67,"rtgDelta":"1","hw":122,"bodyWt":1104,"gear":"CP/TT","career":"0-1-0-10","recent":"2/9/13/7/10/7","rail":"C","dam":"Goldika","sire":"Dubawi","damsire":"Intello","owner":"陳綺蓮","prize":"430,500","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L184.gif","scratched":false,"win":6.1,"place":1.9},{"no":11,"name":"瑪瑙","draw":4,"form6":"8/8/11/8/5/4","jockey":"潘明輝","trainer":"羅富全","age":8,"rating":64,"rtgDelta":"-2","hw":119,"bodyWt":1149,"gear":"B","career":"5-4-3-51","recent":"8/8/11/8/5/4","rail":"C","dam":"Urban Rocker","sire":"All Too Hard","damsire":"Fastnet Rock","owner":"Chong Min Onn","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/G306.gif","scratched":false,"win":16,"place":4.1},{"no":12,"name":"財富非凡","draw":6,"form6":"1/4/3/12/6/10","jockey":"班德禮","trainer":"巫偉傑","age":5,"rating":62,"rtgDelta":"6","hw":117,"bodyWt":1107,"gear":"TT","career":"1-0-1-8","recent":"1/4/3/12/6/10","rail":"C","dam":"Perfect Beat","sire":"Sweynesse","damsire":"Magnus","owner":"袁志堅與陳玉英","prize":"0","silk":"https://racing.hkjc.com/racing/content/Images/RaceColor/L057.gif","scratched":false,"win":18,"place":4.8}]}]};

    /* 演示：第 1 場已完賽並已派彩（歷史場次），按名次排序＋冠亞季殿水印 */
    function ensureRace1HistoryPaidDemo() {
      if (!MEETING || !Array.isArray(MEETING.races)) return;
      const race = MEETING.races.find(function (r) { return Number(r.num) === 1; });
      if (!race || !Array.isArray(race.runners)) return;
      race.paid = true;
      race.history = true;
      const active = race.runners.filter(function (r) { return r && !r.scratched; });
      const already = active.length && active.every(function (r) {
        return numOrNull(r.finish) != null || numOrNull(r.position) != null || numOrNull(r.rank) != null;
      });
      if (already) return;
      active.slice().sort(function (a, b) {
        const aw = numOrNull(a.win);
        const bw = numOrNull(b.win);
        if (aw == null && bw == null) return Number(a.no) - Number(b.no);
        if (aw == null) return 1;
        if (bw == null) return -1;
        if (aw !== bw) return aw - bw;
        return Number(a.no) - Number(b.no);
      }).forEach(function (r, i) {
        r.finish = i + 1;
      });
    }
    ensureRace1HistoryPaidDemo();

    /* 演示：若干馬裝備有變更 → 上仗 gearPrev／本期 gear */
    function ensureGearChangeDemo() {
      if (!MEETING || !Array.isArray(MEETING.races)) return;
      const specs = [
        { num: 1, no: 3, gearPrev: "TT", gear: "CP-/SR2/TT" },
        { num: 1, no: 7, gearPrev: "V", gear: "V-/PC1" },
        { num: 1, no: 11, gearPrev: "B", gear: "B/TT" },
        { num: 2, no: 1, gearPrev: "TT", gear: "B/TT" },
        { num: 2, no: 9, gearPrev: "B", gear: "B/TT" },
        { num: 5, no: 5, gearPrev: "SR", gear: "SR/TT" },
        { num: 5, no: 8, gearPrev: "H", gear: "B" }
      ];
      specs.forEach(function (sp) {
        const race = MEETING.races.find(function (r) { return Number(r.num) === sp.num; });
        if (!race || !Array.isArray(race.runners)) return;
        const row = race.runners.find(function (r) { return r && Number(r.no) === sp.no; });
        if (!row || row.scratched) return;
        row.gearPrev = sp.gearPrev;
        row.gear = sp.gear;
      });
    }
    ensureGearChangeDemo();

    /* 演示：末場標記已派彩，狀態燈可顯示「已派彩」 */
    try {
      if (MEETING && MEETING.races && MEETING.races.length) {
        MEETING.races[MEETING.races.length - 1].paid = true;
      }
    } catch (e) {}

    /* 賽期表狀態須早於首次 renderMeta，避免 let TDZ */
    let raceCalScope = "hk"; /* hk | os */
    let raceCalPreviewActive = false;
    let meetingSnapshotHk = null;
    let raceCalSelected = null;
    let raceCalViewY = 2026;
    let raceCalViewM = 10; /* 1-12 */
    /* 星期標籤須早於 formatRaceInfoLine / 首次 renderMeta */
    const WEEKDAY_LABEL = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
    const WEEKDAY_SHORT = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

    const el = {
      pills: document.getElementById("racePills"),
      board: document.getElementById("board"),
      boardMain: document.getElementById("boardMain"),
      boardShell: document.querySelector(".board-shell"),
      boardX: null,
      boardHeadX: null,
      sheet: document.getElementById("horseSheet"),
      sheetSilk: document.getElementById("horseSheetSilk"),
      sheetNo: document.getElementById("horseSheetNo"),
      sheetName: document.getElementById("horseSheetName"),
      sheetMarks: document.getElementById("horseSheetMarks"),
      sheetBody: document.getElementById("horseSheetBody"),
      sheetClose: document.getElementById("horseSheetClose"),
      waterSheet: document.getElementById("waterSheet"),
      waterSheetBody: document.getElementById("waterSheetBody"),
      waterSheetClose: document.getElementById("waterSheetClose"),
    };
    let currentRace = 5; /* 暫開第五場（11 匹）方便驗顯示 */
    let sortKey = "no";
    let sortDir = 1;
    let capsuleActive = "index"; /* index | payout；默認展開綜合指數 */
    let capsuleDropOpen = false;
    let payoutStatusKind = "paid"; /* unpaid＝未派彩｜paid＝已派彩；演示先假設已派彩 */
    let indexStrategyPinned = "composite"; /* 綜合指數下展置頂策略 */
    /* 16×16 stroke 圖標；capsule 用白線，下展用 currentColor */
    function strategyIconSvg(id, stroke) {
      const c = stroke || "currentColor";
      const common = 'viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"';
      if (id === "energy") {
        /* 能量蓄勢：閃電 */
        return '<svg ' + common + '>' +
          '<path d="M9.2 1.6 L4.2 8.4 H7.6 L6.4 14.4 L12.2 6.8 H8.6 Z" stroke="' + c + '" stroke-width="1.35" stroke-linejoin="round" stroke-linecap="round"/>' +
          "</svg>";
      }
      if (id === "expert") {
        /* 名家權重：心水 tips＝對話泡＋心 */
        return '<svg ' + common + '>' +
          '<path d="M2.4 3.2 H13.6 V10.2 H8.4 L5.2 13 V10.2 H2.4 Z" stroke="' + c + '" stroke-width="1.35" stroke-linejoin="round"/>' +
          '<path d="M8 5.1 C8 5.1 6.5 4 5.6 4.9 C4.7 5.8 5.1 7.1 8 9 C10.9 7.1 11.3 5.8 10.4 4.9 C9.5 4 8 5.1 8 5.1 Z" fill="' + c + '"/>' +
          "</svg>";
      }
      if (id === "water") {
        /* 水位排名：％（水位＝折扣率） */
        return '<svg ' + common + '>' +
          '<circle cx="4.9" cy="4.7" r="1.85" stroke="' + c + '" stroke-width="1.35"/>' +
          '<circle cx="11.1" cy="11.3" r="1.85" stroke="' + c + '" stroke-width="1.35"/>' +
          '<path d="M4.1 12.5 L11.9 3.5" stroke="' + c + '" stroke-width="1.45" stroke-linecap="round"/>' +
          "</svg>";
      }
      if (id === "flow") {
        /* 流量排名：三道流動箭 */
        return '<svg ' + common + '>' +
          '<path d="M2.4 4.2 H11.2 L9.4 2.5" stroke="' + c + '" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>' +
          '<path d="M2.4 8 H13 L11.1 6.2" stroke="' + c + '" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>' +
          '<path d="M2.4 11.8 H10 L8.2 13.5" stroke="' + c + '" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>' +
          "</svg>";
      }
      /* 綜合指數：走勢圖 */
      return '<svg ' + common + '>' +
        '<rect x="1.5" y="1.5" width="13" height="13" rx="2" stroke="' + c + '" stroke-width="1.4"/>' +
        '<path d="M3.5 11 L6.2 7.8 L8.4 9.6 L12.5 4.5" stroke="' + c + '" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<circle cx="12.5" cy="4.5" r="1.1" fill="' + c + '"/>' +
        "</svg>";
    }
    const INDEX_STRATEGIES = [
      { id: "composite", label: "綜合指數", lines: ["綜合", "指數"] },
      { id: "energy", label: "能量蓄勢", lines: ["能量", "蓄勢"] },
      { id: "expert", label: "名家權重", lines: ["名家", "權重"] },
      { id: "water", label: "水位排名", lines: ["水位", "排名"] },
      { id: "flow", label: "流量排名", lines: ["流量", "排名"] }
    ];
    function indexStrategyById(id) {
      for (let i = 0; i < INDEX_STRATEGIES.length; i++) {
        if (INDEX_STRATEGIES[i].id === id) return INDEX_STRATEGIES[i];
      }
      return INDEX_STRATEGIES[0];
    }
    function syncIndexCapsuleHead() {
      const strat = indexStrategyById(indexStrategyPinned);
      const ico = document.querySelector('#capsuleIndex .capsule-ico');
      const stack = document.querySelector('#capsuleIndex .capsule-title-stack');
      const chev = document.querySelector('#capsuleIndex .capsule-chev');
      if (ico) ico.innerHTML = strategyIconSvg(strat.id, "#fff");
      if (stack) {
        stack.innerHTML = "<span>" + esc(strat.lines[0]) + "</span><span>" + esc(strat.lines[1]) + "</span>";
      }
      if (chev) {
        chev.setAttribute("aria-label", strat.label + "選項");
        chev.setAttribute("title", strat.label + "選項");
      }
    }
    let scrubPointIdx = -1; /* 時間軸選中點；-1 表示跟最新 */
    let scrubPoints = []; /* { minsBefore, label, clock, picks }[] */
    let scrubDragging = false;
    const QIN_FIT_N = 14;
    const QIN_BASE_N = 12; /* 少於 12 匹仍畫滿 1–12 號，空號不顯示賠率 */
    const QIN_MAX_N = 20;
    /* 小旗整行標記：0 無／1 藍／2 橙；鍵＝場次:馬號 */
    let rowMarks = {};
    function rowMarkKey(no) {
      return currentRace + ":" + String(no);
    }
    function getRowMark(no) {
      const v = rowMarks[rowMarkKey(no)];
      return v === 1 || v === 2 ? v : 0;
    }

    /* 心水標記：每場最多勾 6 匹；序號＝勾選順序；開跑中凍結 */
    const TIP_NOTE_MAX = 6;
    const TIP_NOTE_STORE = "j18-tip-note-picks-v1";
    let tipNotePicks = {}; /* { raceNum: [no, ...] } */
    function tipNoteRaceKey(raceNum) {
      return String(raceNum != null ? raceNum : currentRace);
    }
    function loadTipNotePicks() {
      let raw = null;
      try { raw = localStorage.getItem(TIP_NOTE_STORE); } catch (e) {}
      if (!raw) { tipNotePicks = {}; return; }
      try {
        const data = JSON.parse(raw);
        tipNotePicks = data && typeof data === "object" ? data : {};
      } catch (e) {
        tipNotePicks = {};
      }
    }
    function saveTipNotePicks() {
      try { localStorage.setItem(TIP_NOTE_STORE, JSON.stringify(tipNotePicks)); } catch (e) {}
    }
    loadTipNotePicks();
    function tipNoteList(raceNum) {
      const k = tipNoteRaceKey(raceNum);
      const arr = tipNotePicks[k];
      return Array.isArray(arr) ? arr.map(String) : [];
    }
    function getTipNoteOrder(no, raceNum) {
      const i = tipNoteList(raceNum).indexOf(String(no));
      return i < 0 ? null : i + 1;
    }
    function isTipNoteFrozen(race) {
      const meet = race || currentMeet();
      const st = resolveRaceStatus({
        race: meet,
        dateIso: MEETING && MEETING.date,
        timeStr: meet && (meet.time || meet.meta)
      });
      return !!(st && st.key === "running");
    }
    function cellTipNote(r) {
      if (!r || r.scratched) {
        return '<span class="tip-note-cell is-na"><span class="v">—</span></span>';
      }
      const ord = getTipNoteOrder(r.no);
      const on = ord != null;
      const frozen = isTipNoteFrozen();
      const full = !on && tipNoteList().length >= TIP_NOTE_MAX;
      const disabled = frozen || full;
      return '<span class="tip-note-cell' + (on ? " is-on" : "") + (frozen ? " is-frozen" : "") + '">' +
        '<button type="button" class="tip-check' + (on ? " is-on" : "") + '" data-tip-no="' + esc(r.no) + '"' +
        ' aria-pressed="' + (on ? "true" : "false") + '"' +
        (disabled ? " disabled" : "") +
        ' aria-label="' + (on ? ("取消心水標記第" + ord) : "勾選心水標記") + '">' +
        (on ? '<span class="tip-ord">' + ord + "</span>" : "") +
        '<span class="tip-box" aria-hidden="true">' +
          (on ? '<span class="tip-tick">✓</span>' : "") +
        "</span></button>" +
        "</span>";
    }
    function toggleTipNote(no) {
      if (isTipNoteFrozen()) return false;
      const s = String(no);
      if (!s) return false;
      const runners = currentRunners();
      const row = runners.find(function (r) { return r && String(r.no) === s; });
      if (!row || row.scratched) return false;
      const k = tipNoteRaceKey();
      const arr = tipNoteList().slice();
      const idx = arr.indexOf(s);
      if (idx >= 0) {
        arr.splice(idx, 1);
      } else {
        if (arr.length >= TIP_NOTE_MAX) return false;
        arr.push(s);
      }
      tipNotePicks[k] = arr;
      saveTipNotePicks();
      return true;
    }
    function bindTipNotes() {
      const root = document.getElementById("boardX");
      if (!root || root.dataset.tipBound === "1") return;
      root.dataset.tipBound = "1";
      root.addEventListener("click", function (ev) {
        const check = ev.target && ev.target.closest ? ev.target.closest("button.tip-check[data-tip-no]") : null;
        if (!check || !root.contains(check)) return;
        ev.preventDefault();
        ev.stopPropagation();
        if (check.disabled) return;
        const no = check.getAttribute("data-tip-no");
        if (toggleTipNote(no)) renderBoard();
      });
    }

    /* 心水戰績：今日場次心水匯總＋統計／獎金／名家榜（演示） */
    let tipRecordScope = "day"; /* day | season：個人戰績統計 */
    let tipRecordLbScope = "day"; /* day | season：心水名家榜 */
    let tipRecordHelpOpen = false;
    let tipRecordLbOpenIds = {}; /* id -> true，支援多開對比 */
    const TIP_RECORD_STAKE = 10;
    const TIP_STAT_DEFS = [
      { key: "win", name: "獨贏", helpName: "獨贏显示W", range: "前2個號碼", help: "心水序號第1–2名内有冠軍" },
      { key: "qin", name: "連贏", helpName: "連贏显示Q", range: "前3個號碼", help: "心水序號第1–3名内有亞軍" },
      { key: "top3", name: "前三", helpName: "季軍显示P", range: "前4個號碼", help: "心水序號第1–4名内有季軍" },
      { key: "fourth", name: "第四名", helpName: "殿軍显示四", range: "全部號碼", help: "心水全部號碼内有第四名" },
      { key: "tierce", name: "單T", range: "全部號碼", help: "心水全部號碼同時包含冠、亞、季軍" },
      { key: "qpl", name: "孖寶", range: "全部號碼", help: "心水全部號碼同時包含冠亞、冠季或亞季任一對" },
      { key: "quartet", name: "四連環", range: "全部號碼", help: "心水全部號碼同時包含前四名" }
    ];
    /* 名家榜本人列：演示暱稱；接帳號後替換 name */
    const TIP_RECORD_SELF_ID = "self";
    const TIP_RECORD_SELF_NAME = "心水玩家";
    function tipStatTriple(pair) {
      const wins = Number(pair && pair[0]) || 0;
      const plays = Number(pair && pair[1]) || 0;
      const prize = pair && pair[2] != null
        ? Math.round(Number(pair[2]) || 0)
        : Math.round(wins * 180 + plays * 4);
      return { wins: wins, plays: plays, prize: prize };
    }
    function tipRecordOverlayAnchorTop() {
      /* 頂邊與公告欄頂端齊平；公告滾出視口時至少不遮頂欄 */
      const topbar = document.querySelector(".topbar");
      const anno = document.querySelector(".anno");
      const topbarBottom = topbar ? Math.round(topbar.getBoundingClientRect().bottom) : 0;
      if (anno) {
        const top = Math.round(anno.getBoundingClientRect().top);
        if (top >= topbarBottom - 1) return Math.max(0, top);
      }
      return Math.max(0, topbarBottom);
    }
    function syncAnnoSheetOverlayTop(overlayId) {
      const overlay = document.getElementById(overlayId);
      if (!overlay) return;
      overlay.style.top = tipRecordOverlayAnchorTop() + "px";
    }
    function clearFillSheetHeight(sheetId, bodyId) {
      const sheet = document.getElementById(sheetId);
      const body = document.getElementById(bodyId);
      if (sheet) {
        sheet.classList.remove("is-fill");
        sheet.style.height = "";
        sheet.style.maxHeight = "";
      }
      if (body) {
        body.style.maxHeight = "";
        body.style.overflow = "";
        body.style.flex = "";
        body.style.minHeight = "";
      }
    }
    /* 內容 ≥ 可視區：貼螢幕底並內滾；內容短：按數據高度。
       量高時必須先解除 max-height，否則深色／WebKit 下 scrollHeight 會被夾成可視高，誤走短內容分支導致無法滑動。 */
    function syncFillSheetHeight(overlayId, sheetId, bodyId) {
      const overlay = document.getElementById(overlayId);
      const sheet = document.getElementById(sheetId);
      const body = document.getElementById(bodyId);
      if (!overlay || !sheet || !body || overlay.hasAttribute("hidden")) return;
      /* 電腦：外壳已貼滿右欄，名單在 .sheet-zoom 裡滾，不再按 clientHeight 寫死高度 */
      if (document.documentElement.classList.contains("is-desk")) {
        clearFillSheetHeight(sheetId, bodyId);
        return;
      }
      const avail = Math.max(0, Math.floor(overlay.clientHeight));
      if (!avail) return;

      sheet.classList.remove("is-fill");
      sheet.style.height = "auto";
      sheet.style.maxHeight = "none";
      body.style.flex = "0 0 auto";
      body.style.minHeight = "0";
      body.style.maxHeight = "none";
      body.style.overflow = "visible";
      void sheet.offsetHeight;

      const head = sheet.querySelector(".cal-head");
      const scs = getComputedStyle(sheet);
      const padY = (parseFloat(scs.paddingTop) || 0) + (parseFloat(scs.paddingBottom) || 0);
      const headH = head ? head.offsetHeight : 0;
      const headMb = head ? (parseFloat(getComputedStyle(head).marginBottom) || 0) : 0;
      const natural = Math.max(
        sheet.scrollHeight,
        Math.ceil(padY + headH + headMb + body.scrollHeight)
      );

      if (natural >= avail) {
        sheet.classList.add("is-fill");
        sheet.style.height = avail + "px";
        sheet.style.maxHeight = avail + "px";
        body.style.flex = "1 1 auto";
        body.style.minHeight = "0";
        body.style.maxHeight = Math.max(80, Math.floor(avail - padY - headH - headMb)) + "px";
        body.style.overflow = "auto";
      } else {
        sheet.style.height = "auto";
        sheet.style.maxHeight = avail + "px";
        body.style.flex = "0 0 auto";
        body.style.maxHeight = "none";
        body.style.overflow = "visible";
      }
    }
    function syncTipRecordOverlayTop() {
      syncAnnoSheetOverlayTop("tipRecordOverlay");
    }
    function clearTipRecordSheetHeight() {
      clearFillSheetHeight("tipRecordSheet", "tipRecordBody");
    }
    function syncTipRecordSheetHeight() {
      syncFillSheetHeight("tipRecordOverlay", "tipRecordSheet", "tipRecordBody");
    }
    function syncTipRecordLayout() {
      syncTipRecordOverlayTop();
      syncTipRecordSheetHeight();
    }
    function closeTipRecordSheet() {
      const overlay = document.getElementById("tipRecordOverlay");
      if (!overlay) return;
      overlay.setAttribute("hidden", "");
      overlay.setAttribute("aria-hidden", "true");
      tipRecordHelpOpen = false;
      tipRecordLbOpenIds = {};
      clearTipRecordSheetHeight();
    }
    function ensureTipNoteDemoForMeeting() {
      if (!MEETING || !Array.isArray(MEETING.races)) return;
      let changed = false;
      MEETING.races.forEach(function (race) {
        if (!race || tipNoteList(race.num).length) return;
        const runners = (race.runners || []).filter(function (r) { return r && !r.scratched && numOrNull(r.win) != null; });
        runners.sort(function (a, b) {
          const aw = numOrNull(a.win);
          const bw = numOrNull(b.win);
          if (aw !== bw) return aw - bw;
          return Number(a.no) - Number(b.no);
        });
        const picks = runners.slice(0, Math.min(TIP_NOTE_MAX, runners.length)).map(function (r) { return String(r.no); });
        if (!picks.length) return;
        tipNotePicks[tipNoteRaceKey(race.num)] = picks;
        changed = true;
      });
      if (changed) saveTipNotePicks();
    }
    /* 演示開關：接真賽果後改 false，避免未派彩場次誤顯示冠亞季殿色 */
    const TIP_SETTLED_TREAT_BEFORE_CURRENT_AS_PAID = true;
    function tipRaceSettled(race) {
      if (!race) return false;
      if (raceHasPayout(race) || race.paid === true) return true;
      if (!TIP_SETTLED_TREAT_BEFORE_CURRENT_AS_PAID) return false;
      /* 演示：當前場次之前視為已派彩 */
      return Number(race.num) < Number(currentRace);
    }
    function tipFinishKindByNo(race, no, tipIdx) {
      /* tipIdx：心水序號（0-based）；W 僅前2、Q 僅前3、P 僅前4、四看全部 */
      if (!tipRaceSettled(race)) return "";
      const finish = payoutFinishNosForRace(race);
      const s = String(no);
      const idx = tipIdx == null ? null : Number(tipIdx);
      const inWin = idx == null || idx < 2;
      const inQin = idx == null || idx < 3;
      const inTop3 = idx == null || idx < 4;
      if (inWin && finish[0] != null && String(finish[0]) === s) return "w";
      if (inQin && finish[1] != null && String(finish[1]) === s) return "q";
      if (inTop3 && finish[2] != null && String(finish[2]) === s) return "p";
      if (finish[3] != null && String(finish[3]) === s) return "4";
      return "";
    }
    function tipRunnerWinOdds(race, no) {
      const runners = (race && race.runners) || [];
      const row = runners.find(function (r) { return r && String(r.no) === String(no); });
      return numOrNull(row && row.win);
    }
    function tipEvalRace(race) {
      const picks = tipNoteList(race.num).slice(0, TIP_NOTE_MAX);
      const empty = {
        picks: picks,
        settled: false,
        win: false, qin: false, top3: false, fourth: false, tierce: false, qpl: false, quartet: false,
        prizes: { win: 0, qin: 0, top3: 0, fourth: 0, tierce: 0, qpl: 0, quartet: 0 }
      };
      if (!picks.length || !tipRaceSettled(race)) return empty;
      const finish = payoutFinishNosForRace(race).map(String);
      const f1 = finish[0] || "";
      const f2 = finish[1] || "";
      const f3 = finish[2] || "";
      const f4 = finish[3] || "";
      const setAll = {};
      picks.forEach(function (n) { setAll[n] = 1; });
      const set2 = {};
      picks.slice(0, 2).forEach(function (n) { set2[n] = 1; });
      const set3 = {};
      picks.slice(0, 3).forEach(function (n) { set3[n] = 1; });
      const set4 = {};
      picks.slice(0, 4).forEach(function (n) { set4[n] = 1; });
      /* 與規則說明一致：W＝前2有冠、Q＝前3有亞、P＝前4有季、四＝全部有第四 */
      const winHit = !!(f1 && set2[f1]);
      const qinHit = !!(f2 && set3[f2]);
      const top3Hit = !!(f3 && set4[f3]);
      const fourthHit = !!(f4 && setAll[f4]);
      const tierceHit = !!(f1 && f2 && f3 && setAll[f1] && setAll[f2] && setAll[f3]);
      const qplHit = !!(
        (f1 && f2 && setAll[f1] && setAll[f2]) ||
        (f1 && f3 && setAll[f1] && setAll[f3]) ||
        (f2 && f3 && setAll[f2] && setAll[f3])
      );
      const quartetHit = !!(f1 && f2 && f3 && f4 && setAll[f1] && setAll[f2] && setAll[f3] && setAll[f4]);
      const winOdds = tipRunnerWinOdds(race, f1) || 8;
      const prizes = {
        win: winHit ? Math.round(winOdds * TIP_RECORD_STAKE) : 0,
        qin: qinHit ? Math.round((winOdds * 0.55 + 12) * TIP_RECORD_STAKE) : 0,
        top3: top3Hit ? Math.round((winOdds * 0.35 + 18) * TIP_RECORD_STAKE) : 0,
        fourth: fourthHit ? Math.round(14 * TIP_RECORD_STAKE) : 0,
        tierce: tierceHit ? Math.round((winOdds * 1.8 + 40) * TIP_RECORD_STAKE) : 0,
        qpl: qplHit ? Math.round((winOdds * 0.4 + 10) * TIP_RECORD_STAKE) : 0,
        quartet: quartetHit ? Math.round((winOdds * 2.4 + 60) * TIP_RECORD_STAKE) : 0
      };
      return {
        picks: picks,
        settled: true,
        win: winHit, qin: qinHit, top3: top3Hit, fourth: fourthHit,
        tierce: tierceHit, qpl: qplHit, quartet: quartetHit,
        prizes: prizes
      };
    }
    function tipAggregateStats(scope) {
      const races = (MEETING && MEETING.races) || [];
      const out = {};
      TIP_STAT_DEFS.forEach(function (d) {
        out[d.key] = { wins: 0, plays: 0, prize: 0 };
      });
      races.forEach(function (race) {
        const ev = tipEvalRace(race);
        if (!ev.picks.length) return;
        if (!ev.settled && scope === "day") return;
        if (!ev.settled) return;
        TIP_STAT_DEFS.forEach(function (d) {
          out[d.key].plays += 1;
          if (ev[d.key]) out[d.key].wins += 1;
          out[d.key].prize += ev.prizes[d.key] || 0;
        });
      });
      if (scope === "season") {
        /* 演示：本賽季在本日基礎上放大參與與獎金 */
        TIP_STAT_DEFS.forEach(function (d) {
          const s = out[d.key];
          s.plays = Math.max(s.plays, 1) * 6 + (d.key.length % 3);
          s.wins = Math.min(s.plays, s.wins * 5 + (d.key.charCodeAt(0) % 2));
          s.prize = Math.round(s.prize * 5.2 + 120);
        });
      }
      return out;
    }
    function tipMeetingDayLabel() {
      const meet = MEETING || {};
      if (meet.d != null && meet.m != null && String(meet.d).trim() !== "" && String(meet.m).trim() !== "") {
        return String(Number(meet.d)) + "/" + String(Number(meet.m));
      }
      const p = String(meet.date || "").split("-");
      if (p.length === 3) return String(Number(p[2])) + "/" + String(Number(p[1]));
      return "";
    }
    function tipFmtPrize(n) {
      const x = Math.round(Number(n) || 0);
      return "$" + x.toLocaleString("en-US");
    }
    function tipFmtRate(wins, plays) {
      if (!plays) return "—";
      return ((wins / plays) * 100).toFixed(1) + "%";
    }
    function renderTipRecordDayHtml() {
      const races = (MEETING && MEETING.races) || [];
      if (!races.length) return '<div class="tr-day-empty">暫無場次</div>';
      return '<div class="tr-day-list">' + races.map(function (race) {
        const picks = tipNoteList(race.num).slice(0, TIP_NOTE_MAX);
        const nos = picks.length
          ? picks.map(function (no, tipIdx) {
              const kind = tipFinishKindByNo(race, no, tipIdx);
              const title = kind === "w" ? "冠軍 W" : kind === "q" ? "亞軍 Q" : kind === "p" ? "季軍 P" : kind === "4" ? "第四名" : "";
              return renderCapNoHtml(no, kind, title);
            }).join("")
          : '<span class="tr-day-empty">未標記</span>';
        return '<div class="tr-day-row">' +
          '<div class="tr-day-lab">第' + esc(race.num) + "場</div>" +
          '<div class="tr-day-nos">' + nos + "</div>" +
        "</div>";
      }).join("") + "</div>";
    }
    function renderTipRecordHelpHtml() {
      return TIP_STAT_DEFS.map(function (d) {
        const title = d.helpName || d.name;
        return "<div><b>" + esc(title) + "</b>（" + esc(d.range) + "）：" + esc(d.help) + "</div>";
      }).join("") +
        "<div style=\"margin-top:4px\">投注基礎按每注 " + TIP_RECORD_STAKE + " 元估算累積獎金；準確率同時顯示勝場／參與場，避免單場中獎即 100%。</div>";
    }
    function renderTipRecordStatsHtml(scope) {
      const agg = tipAggregateStats(scope);
      let totalPrize = 0;
      TIP_STAT_DEFS.forEach(function (d) { totalPrize += agg[d.key].prize || 0; });
      const rows = TIP_STAT_DEFS.map(function (d) {
        const s = agg[d.key];
        return '<div class="tr-stat-row">' +
          '<div class="tr-stat-name">' + esc(d.name) + "</div>" +
          '<div class="tr-stat-rate">' + esc(tipFmtRate(s.wins, s.plays)) + "</div>" +
          '<div class="tr-stat-meta">' + esc(s.wins + "/" + s.plays + "場") + "</div>" +
          '<div class="tr-stat-prize">' + esc(tipFmtPrize(s.prize)) + "</div>" +
        "</div>";
      }).join("");
      return '<div class="tr-prize-total">估算累積獎金 ' + esc(tipFmtPrize(totalPrize)) +
        '　<span>（每注' + TIP_RECORD_STAKE + "元）</span></div>" +
        '<div class="tr-stat-list">' + rows + "</div>";
    }
    function tipRecordLbIsOpen(id) {
      return !!(tipRecordLbOpenIds && tipRecordLbOpenIds[String(id)]);
    }
    function tipRecordLbToggle(id) {
      const key = String(id);
      if (tipRecordLbOpenIds[key]) delete tipRecordLbOpenIds[key];
      else tipRecordLbOpenIds[key] = true;
    }
    function tipLbPlays(u) {
      if (u && u.plays != null) return Math.max(0, Math.round(Number(u.plays) || 0));
      let m = 0;
      TIP_STAT_DEFS.forEach(function (d) {
        const t = tipStatTriple(u && u.stats && u.stats[d.key]);
        if (t.plays > m) m = t.plays;
      });
      return m;
    }
    /* 名家榜名單＝名家貼士（不含指數策略行）；細項獎金與個人戰績同口徑便於對比 */
    function tipFamousLeaderboardBase() {
      return FAMOUS_TIPSTERS_DEMO.filter(function (t) {
        return t && !t.indexStrategy;
      }).map(function (t, i) {
        const plays = Math.max(1, Number(t.plays) || 0);
        const wins = Math.min(plays, Math.max(0, Number(t.wins) || 0));
        const seed = Number(t.seed) || (i + 1);
        const stats = {};
        let prize = 0;
        TIP_STAT_DEFS.forEach(function (d, di) {
          const p = Math.max(1, plays - (di % 3));
          const w = Math.min(p, Math.max(0, Math.round(wins * (0.95 - di * 0.09) + (seed % 2))));
          const pr = Math.round(w * (160 + di * 12) + p * 3 + seed * 40);
          stats[d.key] = [w, p, pr];
          prize += pr;
        });
        return { id: t.id, name: t.name, prize: prize, stats: stats, plays: plays, isSelf: false };
      });
    }
    function tipSelfLeaderboardEntry(scope) {
      const agg = tipAggregateStats(scope === "season" ? "season" : "day");
      const stats = {};
      let prize = 0;
      let plays = 0;
      TIP_STAT_DEFS.forEach(function (d) {
        const s = agg[d.key] || { wins: 0, plays: 0, prize: 0 };
        const pr = Math.round(Number(s.prize) || 0);
        stats[d.key] = [Number(s.wins) || 0, Number(s.plays) || 0, pr];
        prize += pr;
        plays = Math.max(plays, Number(s.plays) || 0);
      });
      return {
        id: TIP_RECORD_SELF_ID,
        name: TIP_RECORD_SELF_NAME,
        prize: prize,
        stats: stats,
        plays: plays,
        isSelf: true
      };
    }
    function tipLeaderboardForScope(scope) {
      /* 名家貼士名單＋個人戰績同榜按獎金 Top 10；本日縮放名家演示量，個人用真實彙總 */
      const sc = scope === "season" ? "season" : "day";
      let list = tipFamousLeaderboardBase();
      if (sc === "day") {
        list = list.map(function (u, i) {
          const factor = 0.08 + ((i * 11) % 7) * 0.015;
          const stats = {};
          let prize = 0;
          TIP_STAT_DEFS.forEach(function (d) {
            const s = (u.stats && u.stats[d.key]) || [0, 0, 0];
            const plays = Math.max(1, Math.round((Number(s[1]) || 0) * 0.14));
            const wins = Math.min(plays, Math.round((Number(s[0]) || 0) * factor * 1.5));
            const pr = Math.round((Number(s[2]) || 0) * factor);
            stats[d.key] = [wins, plays, pr];
            prize += pr;
          });
          return {
            id: u.id,
            name: u.name,
            prize: Math.max(80, prize),
            stats: stats,
            plays: tipLbPlays({ stats: stats }),
            isSelf: false
          };
        });
      }
      list = list.concat([tipSelfLeaderboardEntry(sc)]);
      list.sort(function (a, b) {
        if (b.prize !== a.prize) return b.prize - a.prize;
        if (!!a.isSelf !== !!b.isSelf) return a.isSelf ? -1 : 1;
        return String(a.id).localeCompare(String(b.id));
      });
      return list.slice(0, 10);
    }
    function renderTipRecordLbScopeSwitch(scope) {
      const sc = scope === "season" ? "season" : "day";
      return (
        '<div class="tr-scope" data-tr-scope-for="lb" data-scope="' + sc +
          '" role="tablist" aria-label="名家榜時間範圍">' +
          '<div class="tr-scope-slider" aria-hidden="true"></div>' +
          '<button type="button" class="tr-scope-btn' + (sc === "day" ? " is-on" : "") +
            '" data-tr-lb-scope="day" role="tab" aria-selected="' + (sc === "day" ? "true" : "false") + '">本日</button>' +
          '<button type="button" class="tr-scope-btn' + (sc === "season" ? " is-on" : "") +
            '" data-tr-lb-scope="season" role="tab" aria-selected="' + (sc === "season" ? "true" : "false") + '">本賽季</button>' +
        "</div>"
      );
    }
    function renderTipRecordLeaderboardHtml(scope) {
      const list = tipLeaderboardForScope(scope === "season" ? "season" : "day");
      return '<div class="tr-lb-list">' + list.map(function (u, idx) {
        const open = tipRecordLbIsOpen(u.id);
        const plays = tipLbPlays(u);
        const meTag = u.isSelf
          ? '<span class="tr-lb-me" title="我的戰績" aria-label="我">me</span>'
          : "";
        const detail = TIP_STAT_DEFS.map(function (d) {
          const t = tipStatTriple((u.stats && u.stats[d.key]) || [0, 0, 0]);
          return '<div class="tr-lb-detail-row">' +
            '<span class="tr-lb-d-name">' + esc(d.name) + "</span>" +
            '<span class="tr-lb-d-rate">' + esc(tipFmtRate(t.wins, t.plays)) + "</span>" +
            '<span class="tr-lb-d-meta">' + esc(t.wins + "/" + t.plays + "場") + "</span>" +
            '<span class="tr-lb-d-prize">' + esc(tipFmtPrize(t.prize)) + "</span>" +
          "</div>";
        }).join("");
        return '<div class="tr-lb-row' + (open ? " is-open" : "") + (u.isSelf ? " is-me" : "") +
          '" data-tr-user="' + esc(u.id) + '">' +
          '<button type="button" class="tr-lb-sum" data-tr-user="' + esc(u.id) + '" aria-expanded="' + (open ? "true" : "false") + '">' +
            '<span class="tr-lb-rank">' + (idx + 1) + "</span>" +
            '<span class="tr-lb-name-wrap">' +
              '<span class="tr-lb-name">' + esc(u.name) + "</span>" +
              meTag +
            "</span>" +
            '<span class="tr-lb-plays">' + esc(plays + "場") + "</span>" +
            '<span class="tr-lb-prize">' + esc(tipFmtPrize(u.prize)) + "</span>" +
          "</button>" +
          '<div class="tr-lb-detail"' + (open ? "" : " hidden") + ">" + detail + "</div>" +
        "</div>";
      }).join("") + "</div>";
    }
    function fillTipRecordSheet() {
      const body = document.getElementById("tipRecordBody");
      const title = document.getElementById("tipRecordTitle");
      if (title) {
        const day = tipMeetingDayLabel();
        title.textContent = day ? ("心水戰績 · " + day) : "心水戰績";
      }
      if (!body) return;
      const scope = tipRecordScope === "season" ? "season" : "day";
      const lbScope = tipRecordLbScope === "season" ? "season" : "day";
      body.innerHTML =
        '<section class="tr-sec tr-day">' +
          '<div class="tr-sec-title">個人心水</div>' +
          renderTipRecordDayHtml() +
        "</section>" +
        '<section class="tr-sec tr-stats">' +
          '<div class="tr-sec-head">' +
            '<div class="tr-sec-title">個人戰績統計</div>' +
            '<button type="button" class="tr-help-btn" data-tr-act="help" aria-expanded="' +
              (tipRecordHelpOpen ? "true" : "false") + '">規則</button>' +
            '<div class="tr-scope" data-tr-scope-for="stats" data-scope="' + scope + '" role="tablist" aria-label="統計時間範圍">' +
              '<div class="tr-scope-slider" aria-hidden="true"></div>' +
              '<button type="button" class="tr-scope-btn' + (scope === "day" ? " is-on" : "") +
                '" data-tr-scope="day" role="tab" aria-selected="' + (scope === "day" ? "true" : "false") + '">本日</button>' +
              '<button type="button" class="tr-scope-btn' + (scope === "season" ? " is-on" : "") +
                '" data-tr-scope="season" role="tab" aria-selected="' + (scope === "season" ? "true" : "false") + '">本賽季</button>' +
            "</div>" +
          "</div>" +
          '<div class="tr-help" id="tipRecordHelp"' + (tipRecordHelpOpen ? "" : " hidden") + ">" +
            renderTipRecordHelpHtml() +
          "</div>" +
          '<div id="tipRecordStatsPanel">' + renderTipRecordStatsHtml(scope) + "</div>" +
        "</section>" +
        '<section class="tr-sec tr-board">' +
          '<div class="tr-sec-head">' +
            '<div class="tr-sec-title">心水名家榜 · 獎金 Top 10</div>' +
            renderTipRecordLbScopeSwitch(lbScope) +
          "</div>" +
          '<div id="tipRecordLbPanel">' + renderTipRecordLeaderboardHtml(lbScope) + "</div>" +
        "</section>";
    }
    /* 彈層互斥：打開某一層前關閉其餘。賽期表僅在「原本已打開」時才套用選日（見 closeRaceDateCalendar）。 */
    function closeAllBoardOverlays(exceptId) {
      const ex = exceptId || "";
      if (ex !== "raceCalOverlay") closeRaceDateCalendar();
      if (ex !== "payoutDetailOverlay") closePayoutDetail();
      if (ex !== "colSortOverlay") closeColSortSheet();
      if (ex !== "synthReviewOverlay") closeSynthReviewSheet();
      if (ex !== "speedMapSheet") closeSpeedMapSheet();
      if (ex !== "jtCollabOverlay") closeJtCollabSheet();
      if (ex !== "tipRecordOverlay") closeTipRecordSheet();
      if (ex !== "famousTipsOverlay") closeFamousTipsSheet();
      if (ex !== "horseSheet" && closeHorseSheet() === false) return false;
      if (ex !== "waterSheet") closeWaterSheet();
      if (typeof closeCapsuleDrop === "function") closeCapsuleDrop();
      return true;
    }
    function openTipRecordSheet() {
      const overlay = document.getElementById("tipRecordOverlay");
      if (!overlay) return;
      if (closeAllBoardOverlays("tipRecordOverlay") === false) return;
      ensureTipNoteDemoForMeeting();
      tipRecordHelpOpen = false;
      tipRecordLbOpenIds = {};
      fillTipRecordSheet();
      syncTipRecordOverlayTop();
      overlay.removeAttribute("hidden");
      overlay.setAttribute("aria-hidden", "false");
      requestAnimationFrame(function () {
        syncTipRecordLayout();
        requestAnimationFrame(syncTipRecordSheetHeight);
      });
    }
    function bindTipRecordSheet() {
      const overlay = document.getElementById("tipRecordOverlay");
      const sheet = document.getElementById("tipRecordSheet");
      const body = document.getElementById("tipRecordBody");
      const closeBtn = document.getElementById("tipRecordClose");
      if (closeBtn) {
        closeBtn.addEventListener("click", function (ev) {
          ev.preventDefault();
          closeTipRecordSheet();
        });
      }
      if (overlay) {
        overlay.addEventListener("click", function (ev) {
          if (ev.target === overlay) closeTipRecordSheet();
        });
      }
      if (sheet) sheet.addEventListener("click", function (ev) { ev.stopPropagation(); });
      if (body && body.dataset.trBound !== "1") {
        body.dataset.trBound = "1";
        body.addEventListener("click", function (ev) {
          const helpBtn = ev.target && ev.target.closest ? ev.target.closest("[data-tr-act=\"help\"]") : null;
          if (helpBtn && body.contains(helpBtn)) {
            ev.preventDefault();
            tipRecordHelpOpen = !tipRecordHelpOpen;
            const help = document.getElementById("tipRecordHelp");
            if (help) {
              if (tipRecordHelpOpen) help.removeAttribute("hidden");
              else help.setAttribute("hidden", "");
            }
            helpBtn.setAttribute("aria-expanded", tipRecordHelpOpen ? "true" : "false");
            requestAnimationFrame(syncTipRecordSheetHeight);
            return;
          }
          const scopeBtn = ev.target && ev.target.closest ? ev.target.closest("[data-tr-scope]") : null;
          if (scopeBtn && body.contains(scopeBtn)) {
            ev.preventDefault();
            const next = scopeBtn.getAttribute("data-tr-scope") === "season" ? "season" : "day";
            if (tipRecordScope === next) return;
            tipRecordScope = next;
            const scopeEl = body.querySelector('.tr-scope[data-tr-scope-for="stats"]');
            if (scopeEl) scopeEl.setAttribute("data-scope", next);
            body.querySelectorAll("[data-tr-scope]").forEach(function (btn) {
              const on = btn.getAttribute("data-tr-scope") === next;
              btn.classList.toggle("is-on", on);
              btn.setAttribute("aria-selected", on ? "true" : "false");
            });
            const panel = document.getElementById("tipRecordStatsPanel");
            if (panel) panel.innerHTML = renderTipRecordStatsHtml(next);
            requestAnimationFrame(syncTipRecordSheetHeight);
            return;
          }
          const lbScopeBtn = ev.target && ev.target.closest ? ev.target.closest("[data-tr-lb-scope]") : null;
          if (lbScopeBtn && body.contains(lbScopeBtn)) {
            ev.preventDefault();
            const next = lbScopeBtn.getAttribute("data-tr-lb-scope") === "season" ? "season" : "day";
            if (tipRecordLbScope === next) return;
            tipRecordLbScope = next;
            const scopeEl = body.querySelector('.tr-scope[data-tr-scope-for="lb"]');
            if (scopeEl) scopeEl.setAttribute("data-scope", next);
            body.querySelectorAll("[data-tr-lb-scope]").forEach(function (btn) {
              const on = btn.getAttribute("data-tr-lb-scope") === next;
              btn.classList.toggle("is-on", on);
              btn.setAttribute("aria-selected", on ? "true" : "false");
            });
            const panel = document.getElementById("tipRecordLbPanel");
            if (panel) panel.innerHTML = renderTipRecordLeaderboardHtml(next);
            requestAnimationFrame(syncTipRecordSheetHeight);
            return;
          }
          const userBtn = ev.target && ev.target.closest ? ev.target.closest("button.tr-lb-sum[data-tr-user]") : null;
          if (userBtn && body.contains(userBtn)) {
            ev.preventDefault();
            const id = userBtn.getAttribute("data-tr-user");
            tipRecordLbToggle(id);
            const panel = document.getElementById("tipRecordLbPanel");
            if (panel) {
              panel.innerHTML = renderTipRecordLeaderboardHtml(tipRecordLbScope);
            } else {
              fillTipRecordSheet();
            }
            requestAnimationFrame(syncTipRecordSheetHeight);
          }
        });
      }
      document.addEventListener("keydown", function (ev) {
        if (ev.key !== "Escape") return;
        const ov = document.getElementById("tipRecordOverlay");
        if (ov && !ov.hasAttribute("hidden")) closeTipRecordSheet();
      });
      function syncTipLayoutIfOpen() {
        const ov = document.getElementById("tipRecordOverlay");
        if (ov && !ov.hasAttribute("hidden")) syncTipRecordLayout();
      }
      window.addEventListener("resize", syncTipLayoutIfOpen);
      const boardWrap = document.getElementById("board");
      if (boardWrap) boardWrap.addEventListener("scroll", syncTipLayoutIfOpen, { passive: true });
    }
    bindTipRecordSheet();

    /* 名家貼士：場次膠囊＋綜合權重心水＋臨場／早餐／馬房分區；日期跟全局賽期 */
    let famousTipsRace = null;
    const FAMOUS_GROUP_DEFS = [
      { key: "live", name: "臨場", hint: "開跑前臨場提供", earlyBonus: 0 },
      { key: "breakfast", name: "早餐", hint: "", earlyBonus: 20 },
      { key: "stable", name: "馬房貼士", hint: "", earlyBonus: 10 }
    ];
    const FAMOUS_TIPSTERS_DEMO = [
      /* 臨場區：對接綜合指數膠囊三行（綜合指數／水位排名／流量排名），不計入上方名家綜合心水；勝率演示數字與其他名家同格式 */
      { id: "ix_composite", name: "綜合指數", group: "live", indexStrategy: "composite", count: 6, inAggregate: false, wins: 22, plays: 58 },
      { id: "ix_water", name: "水位排名", group: "live", indexStrategy: "water", count: 6, inAggregate: false, wins: 17, plays: 58 },
      { id: "ix_flow", name: "流量排名", group: "live", indexStrategy: "flow", count: 6, inAggregate: false, wins: 14, plays: 58 },
      { id: "fl1", name: "臨場神算", group: "live", wins: 28, plays: 62, seed: 1, count: 4 },
      { id: "fl2", name: "即場追擊", group: "live", wins: 21, plays: 58, seed: 2, count: 4 },
      { id: "fl3", name: "夜場快訊", group: "live", wins: 19, plays: 54, seed: 3, count: 6 },
      { id: "fb1", name: "晨報心水", group: "breakfast", wins: 24, plays: 70, seed: 4, count: 4 },
      { id: "fb2", name: "早盤精選", group: "breakfast", wins: 18, plays: 66, seed: 5, count: 4 },
      { id: "fb3", name: "開賽早餐", group: "breakfast", wins: 16, plays: 60, seed: 6, count: 5 },
      { id: "fs1", name: "馬房情報", group: "stable", wins: 26, plays: 55, seed: 7, count: 4 },
      { id: "fs2", name: "練馬師消息", group: "stable", wins: 20, plays: 52, seed: 8, count: 4 },
      { id: "fs3", name: "馬房貼士王", group: "stable", wins: 15, plays: 48, seed: 9, count: 4 }
    ];
    function famousTipsRaceNum() {
      const races = (MEETING && MEETING.races) || [];
      const n = Number(famousTipsRace);
      if (Number.isFinite(n) && races.some(function (r) { return r && Number(r.num) === n; })) return n;
      const cur = Number(currentRace);
      if (Number.isFinite(cur) && races.some(function (r) { return r && Number(r.num) === cur; })) return cur;
      return races[0] ? Number(races[0].num) : 1;
    }
    function famousTipsRaceObj() {
      const n = famousTipsRaceNum();
      const races = (MEETING && MEETING.races) || [];
      return races.find(function (r) { return r && Number(r.num) === n; }) || null;
    }
    function famousTipsForTipster(tipster, race) {
      if (!tipster || !race) return [];
      /* 指數名家：號碼與綜合指數膠囊對應策略行一致 */
      if (tipster.indexStrategy) {
        const lim = Math.min(6, Math.max(1, Number(tipster.count) || 6));
        return indexPicksForStrategy(tipster.indexStrategy, lim, race).map(String);
      }
      const runners = (race.runners || []).filter(function (r) {
        return r && !r.scratched && numOrNull(r.win) != null;
      }).slice();
      if (!runners.length) return [];
      runners.sort(function (a, b) {
        const aw = numOrNull(a.win);
        const bw = numOrNull(b.win);
        if (aw !== bw) return aw - bw;
        return Number(a.no) - Number(b.no);
      });
      const max = Math.min(6, Math.max(1, Number(tipster.count) || 4), runners.length);
      const start = (Number(tipster.seed) || 0) % Math.max(1, runners.length);
      const out = [];
      const seen = {};
      for (let i = 0; i < runners.length && out.length < max; i++) {
        const row = runners[(start + i * 2) % runners.length];
        const no = String(row.no);
        if (seen[no]) continue;
        seen[no] = 1;
        out.push(no);
      }
      /* 不足時按賠率序補齊 */
      for (let j = 0; j < runners.length && out.length < max; j++) {
        const no = String(runners[j].no);
        if (seen[no]) continue;
        seen[no] = 1;
        out.push(no);
      }
      return out;
    }
    function famousGroupEarlyBonus(groupKey) {
      const g = FAMOUS_GROUP_DEFS.find(function (d) { return d.key === groupKey; });
      return g ? (Number(g.earlyBonus) || 0) : 0;
    }
    function famousAggregateTips(race) {
      const tally = {};
      FAMOUS_TIPSTERS_DEMO.forEach(function (t) {
        if (t && t.inAggregate === false) return;
        const tips = famousTipsForTipster(t, race);
        const earlyG = famousGroupEarlyBonus(t.group);
        tips.forEach(function (no, idx) {
          if (!tally[no]) tally[no] = { no: no, votes: 0, early: 0 };
          tally[no].votes += 1;
          tally[no].early += (10 - idx) + earlyG;
        });
      });
      return Object.keys(tally).map(function (k) { return tally[k]; }).sort(function (a, b) {
        if (b.votes !== a.votes) return b.votes - a.votes;
        if (b.early !== a.early) return b.early - a.early;
        return Number(a.no) - Number(b.no);
      }).slice(0, 6).map(function (x) { return x.no; });
    }
    /* 名家號圈結算：與心水戰績相同，tipRaceSettled 後按賽果標 W／Q／P／四 */
    function famousCapNosHtml(race, nos) {
      if (!nos || !nos.length) return '<span class="ft-finish-empty">暫無貼士</span>';
      return nos.map(function (no, tipIdx) {
        const kind = tipFinishKindByNo(race, no, tipIdx);
        const title = kind === "w" ? "冠軍 W" : kind === "q" ? "亞軍 Q" : kind === "p" ? "季軍 P" : kind === "4" ? "第四名" : "";
        return renderCapNoHtml(no, kind, title);
      }).join("");
    }
    function syncFamousTipsOverlayTop() {
      syncAnnoSheetOverlayTop("famousTipsOverlay");
    }
    function clearFamousTipsSheetHeight() {
      clearFillSheetHeight("famousTipsSheet", "famousTipsBody");
    }
    function syncFamousTipsSheetHeight() {
      syncFillSheetHeight("famousTipsOverlay", "famousTipsSheet", "famousTipsBody");
    }
    function syncFamousTipsLayout() {
      syncFamousTipsOverlayTop();
      syncFamousTipsSheetHeight();
    }
    function closeFamousTipsSheet() {
      const overlay = document.getElementById("famousTipsOverlay");
      if (!overlay) return;
      overlay.setAttribute("hidden", "");
      overlay.setAttribute("aria-hidden", "true");
      clearFamousTipsSheetHeight();
    }
    function renderFamousTipsRacePillsHtml() {
      const races = (MEETING && MEETING.races) || [];
      const on = famousTipsRaceNum();
      if (!races.length) return '<div class="ft-empty">暫無場次</div>';
      return '<div class="ft-race-pills" role="tablist" aria-label="名家貼士場次">' +
        races.map(function (race) {
          const n = Number(race.num);
          const active = n === on;
          return '<button type="button" role="tab" data-ft-race="' + esc(n) +
            '" class="' + (active ? "is-on" : "") +
            '" aria-selected="' + (active ? "true" : "false") + '">' +
            esc(n) + "</button>";
        }).join("") +
      "</div>";
    }
    function renderFamousTipsFinishHtml(race) {
      if (!race || !tipRaceSettled(race)) {
        return '<div class="ft-finish">' +
          '<span class="ft-finish-lab">賽果</span>' +
          '<span class="ft-finish-empty">尚未派彩</span>' +
        "</div>";
      }
      /* 全場有跑馬按名次列出；前四標 W／Q／P／四，超出可橫滑 */
      const finish = payoutFinishNosForRace(race);
      const nos = finish.map(function (no, i) {
        if (no == null || no === "") return "";
        let kind = "";
        let title = "第" + (i + 1) + "名";
        if (i === 0) { kind = "w"; title = "冠軍 W · " + title; }
        else if (i === 1) { kind = "q"; title = "亞軍 Q · " + title; }
        else if (i === 2) { kind = "p"; title = "季軍 P · " + title; }
        else if (i === 3) { kind = "4"; title = "第四名 · " + title; }
        return renderCapNoHtml(no, kind, title);
      }).filter(Boolean).join("");
      return '<div class="ft-finish">' +
        '<span class="ft-finish-lab">賽果</span>' +
        '<div class="ft-finish-nos">' + (nos || '<span class="ft-finish-empty">暫無名次</span>') + "</div>" +
      "</div>";
    }
    let famousAggHelpOpen = false;
    function renderFamousAggHelpHtml() {
      /* 與戰績統計前四項口徑一致：W／Q／P／四 */
      const defs = TIP_STAT_DEFS.filter(function (d) {
        return d.key === "win" || d.key === "qin" || d.key === "top3" || d.key === "fourth";
      });
      return defs.map(function (d) {
        const title = d.helpName || d.name;
        return "<div><b>" + esc(title) + "</b>（" + esc(d.range) + "）：" + esc(d.help) + "</div>";
      }).join("");
    }
    function renderFamousTipsAggHtml(race) {
      const agg = famousAggregateTips(race);
      return '<section class="ft-sec ft-agg">' +
        '<div class="ft-sec-head">' +
          '<div class="ft-sec-title">名家綜合心水</div>' +
          '<div class="ft-sec-hint">權重按順序左強右弱。</div>' +
          '<button type="button" class="ft-help-btn" data-ft-act="help" aria-expanded="' +
            (famousAggHelpOpen ? "true" : "false") + '" aria-controls="famousAggHelp">規則</button>' +
        "</div>" +
        '<div class="ft-agg-nos">' + famousCapNosHtml(race, agg) + "</div>" +
        '<div class="ft-help" id="famousAggHelp"' + (famousAggHelpOpen ? "" : " hidden") + ">" +
          renderFamousAggHelpHtml() +
        "</div>" +
      "</section>";
    }
    function famousTipsterWinRate(t) {
      const plays = Number(t && t.plays) || 0;
      const wins = Number(t && t.wins) || 0;
      return plays > 0 ? (wins / plays) : -1;
    }
    /* 早餐／馬房名家收藏（紅心置頂）；臨場不加心 */
    const FAMOUS_FAV_STORE = "j18-famous-tipster-favs-v1";
    let famousTipsterFavIds = [];
    function loadFamousTipsterFavs() {
      let raw = null;
      try { raw = localStorage.getItem(FAMOUS_FAV_STORE); } catch (e) {}
      if (!raw) { famousTipsterFavIds = []; return; }
      try {
        const data = JSON.parse(raw);
        famousTipsterFavIds = Array.isArray(data) ? data.map(String) : [];
      } catch (e) {
        famousTipsterFavIds = [];
      }
    }
    function saveFamousTipsterFavs() {
      try { localStorage.setItem(FAMOUS_FAV_STORE, JSON.stringify(famousTipsterFavIds)); } catch (e) {}
    }
    loadFamousTipsterFavs();
    function isFamousTipsterFav(id) {
      return famousTipsterFavIds.indexOf(String(id)) >= 0;
    }
    function toggleFamousTipsterFav(id) {
      const s = String(id || "");
      if (!s) return;
      const i = famousTipsterFavIds.indexOf(s);
      if (i >= 0) famousTipsterFavIds.splice(i, 1);
      else famousTipsterFavIds.push(s);
      saveFamousTipsterFavs();
    }
    function famousFavHeartSvg() {
      return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
        '<path fill="currentColor" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>' +
      "</svg>";
    }
    function compareFamousTipsterByRate(a, b) {
      const ra = famousTipsterWinRate(a);
      const rb = famousTipsterWinRate(b);
      if (rb !== ra) return rb - ra;
      const wa = Number(a.wins) || 0;
      const wb = Number(b.wins) || 0;
      if (wb !== wa) return wb - wa;
      return String(a.name || "").localeCompare(String(b.name || ""), "zh-HK");
    }
    function renderFamousTipsGroupHtml(groupDef, race) {
      let list = FAMOUS_TIPSTERS_DEMO.filter(function (t) { return t.group === groupDef.key; });
      /* 早餐／馬房：紅心置頂，其餘按勝率排序；序號永遠跟勝率排名，不因置頂改號；臨場不加號／心 */
      const rankByRate = groupDef.key === "breakfast" || groupDef.key === "stable";
      const rateRankById = {};
      if (rankByRate) {
        const byRate = list.slice().sort(compareFamousTipsterByRate);
        byRate.forEach(function (t, i) {
          rateRankById[String(t.id)] = i + 1;
        });
        const favs = [];
        const rest = [];
        list.forEach(function (t) {
          if (isFamousTipsterFav(t.id)) favs.push(t);
          else rest.push(t);
        });
        favs.sort(function (a, b) {
          return famousTipsterFavIds.indexOf(String(a.id)) - famousTipsterFavIds.indexOf(String(b.id));
        });
        rest.sort(compareFamousTipsterByRate);
        list = favs.concat(rest);
      }
      const rows = list.length
        ? '<div class="ft-list">' + list.map(function (t) {
            const tips = famousTipsForTipster(t, race);
            const rate = tipFmtRate(t.wins, t.plays);
            const rateRank = rateRankById[String(t.id)];
            const nameLab = rankByRate ? (rateRank + "." + t.name) : t.name;
            const favOn = rankByRate && isFamousTipsterFav(t.id);
            const favBtn = rankByRate
              ? ('<button type="button" class="ft-fav' + (favOn ? " is-on" : "") +
                  '" data-ft-fav="' + esc(t.id) +
                  '" aria-label="' + esc((favOn ? "取消收藏 " : "收藏 ") + t.name) +
                  '" aria-pressed="' + (favOn ? "true" : "false") + '">' +
                  famousFavHeartSvg() +
                "</button>")
              : "";
            return '<div class="ft-row' + (favOn ? " is-fav" : "") + '">' +
              '<div class="ft-row-top">' +
                '<span class="ft-name">' + esc(nameLab) + "</span>" +
                favBtn +
                '<span class="ft-rate">' + esc(rate) +
                  '<span class="ft-rate-meta">（' + esc(t.wins + "/" + t.plays + "場") + "）</span>" +
                "</span>" +
              "</div>" +
              '<div class="ft-tip-nos">' + famousCapNosHtml(race, tips) + "</div>" +
            "</div>";
          }).join("") + "</div>"
        : '<div class="ft-empty">此區暫無名家</div>';
      const hint = String(groupDef.hint || "").trim();
      return '<section class="ft-sec ft-' + esc(groupDef.key) + '">' +
        '<div class="ft-sec-head">' +
          '<div class="ft-sec-title">' + esc(groupDef.name) + "</div>" +
          (hint ? ('<div class="ft-sec-hint">' + esc(hint) + "</div>") : "") +
        "</div>" +
        rows +
      "</section>";
    }
    function fillFamousTipsSheet() {
      const body = document.getElementById("famousTipsBody");
      const title = document.getElementById("famousTipsTitle");
      const meta = document.getElementById("famousTipsMeta");
      const race = famousTipsRaceObj();
      if (title) title.textContent = "名家貼士";
      if (meta) {
        /* 與粗體標題同一行：場次元信息（同排位頁 raceMeta），非粗體；過長再換行 */
        meta.textContent = formatRaceInfoLine(MEETING && MEETING.date, race, MEETING);
      }
      if (!body) return;
      /* 賽果欄：未派彩不吸頂；已派彩才與場次膠囊一起 sticky */
      const settled = !!(race && tipRaceSettled(race));
      const finishHtml = renderFamousTipsFinishHtml(race);
      body.innerHTML =
        '<div class="ft-sticky">' +
          renderFamousTipsRacePillsHtml() +
          (settled ? finishHtml : "") +
        "</div>" +
        (settled ? "" : finishHtml) +
        renderFamousTipsAggHtml(race) +
        FAMOUS_GROUP_DEFS.map(function (g) { return renderFamousTipsGroupHtml(g, race); }).join("");
    }
