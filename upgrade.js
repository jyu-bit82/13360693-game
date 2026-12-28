/* JY 鍋燒麵店升級包：放在原本 </script> 之後載入 */
(() => {
  const $ = id => document.getElementById(id);
  const win = $("customerWindow");
  const fx = { night: false, fog: false, snow: false, hot: false, windy: false };
  let combo = 0, tips = 0, timer = null, left = 0, place = null;

  const css = document.createElement("style");
  css.textContent = `
    .customer-window.night{background:linear-gradient(180deg,#1f2a48,#46506e 70%,#8a7868)!important}
    .customer-window.hot:not(.night){background:linear-gradient(180deg,#8fd0f5,#ffe3ae 72%,#f3cf9c)!important}
    .customer-window.fog:not(.night){background:linear-gradient(180deg,#d5d9da,#e9e8e4 70%,#d8d0c6)!important}
    .float{position:fixed;left:50%;top:40%;z-index:9998;pointer-events:none;font-weight:900;font-size:1.6rem;
      color:#a4502a;text-shadow:0 2px 0 #fff;white-space:nowrap;animation:up 1.1s ease-out forwards}
    @keyframes up{from{transform:translate(-50%,0)}to{transform:translate(-50%,-80px);opacity:0}}
    #chal{display:none}`;
  document.head.appendChild(css);

  /* ---------- 現實天氣 ---------- */
  const baseApply = applyWeatherUI;
  applyWeatherUI = (kind, temp, desc, icon) => {
    const real = weatherState.realData;
    // 舊版請求失敗時，不蓋掉已經抓到的真實天氣
    if (desc.startsWith("離線") && real) return;
    const live = WEATHER_MODES[weatherModeIdx] === "auto" && real;
    if (live && fx.night && kind === "sunny") icon = "🌙";
    baseApply(kind, temp, desc, icon);
    for (const k in fx) win.classList.toggle(k, !!live && fx[k]);
  };

  fetchRealWeather = async (lat, lon, label) => {
    place = [lat, lon, label];
    try {
      const url = "https://api.open-meteo.com/v1/forecast?latitude=" + lat + "&longitude=" + lon +
        "¤t=temperature_2m,weather_code,is_day,wind_speed_10m&timezone=auto";
      const c = (await (await fetch(url)).json()).current;
      const code = c.weather_code, temp = Math.round(c.temperature_2m);
      let m = mapWmoCode(code);
      fx.night = c.is_day === 0;
      fx.fog = code === 45 || code === 48;
      fx.snow = (code >= 71 && code <= 77) || code === 85 || code === 86;
      fx.hot = temp >= 30 && m.kind === "sunny";
      fx.windy = c.wind_speed_10m >= 25;
      if (fx.fog) m = { kind: "cloudy", desc: "起霧", icon: "🌫️" };
      if (fx.snow) m = { kind: "cloudy", desc: "下雪", icon: "❄️" };
      weatherState.realData = { kind: m.kind, temp, icon: m.icon,
        desc: label + "·" + (fx.night && m.kind === "sunny" ? "晴朗夜晚" : m.desc) };
      if (WEATHER_MODES[weatherModeIdx] === "auto") {
        const r = weatherState.realData;
        applyWeatherUI(r.kind, r.temp, r.desc, r.icon);
      }
    } catch (e) {
      if (!weatherState.realData) applyWeatherUI("cloudy", "--", "離線·多雲", "⛅");
    }
  };

  const baseCycle = cycleWeatherMode;
  cycleWeatherMode = () => {
    baseCycle();
    if (WEATHER_MODES[weatherModeIdx] !== "auto") win.classList.remove(...Object.keys(fx));
  };
  $("weatherWidget").title = "點擊可預覽其他天氣";

  const baseDraw = drawWeatherFrame;
  drawWeatherFrame = ts => {
    baseDraw(ts);
    if (WEATHER_MODES[weatherModeIdx] !== "auto") return;
    const w = wCanvas.width, h = wCanvas.height, c = wCtx;
    const dot = (x, y, r, color) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
    if (fx.night) {
      if (weatherState.kind === "sunny") {
        c.clearRect(w - 165, 0, 150, 125);
        for (let i = 0; i < 40; i++)
          dot((i * 137) % w, (i * 61) % (h * 0.6), 1 + (i % 3) * 0.4, `rgba(255,255,230,${0.5 + 0.4 * Math.sin(ts / 500 + i)})`);
        dot(w - 90, 48, 22, "#fff3c4");
        dot(w - 80, 41, 19, "#283353");
      }
      dot(30, h - 70, 9, "#ffcf6a"); dot(w - 30, h - 70, 9, "#ffcf6a"); // 店口燈籠
    }
    if (fx.snow) for (let i = 0; i < 60; i++)
      dot((i * 97 + Math.sin(ts / 700 + i) * 20) % w, (i * 43 + ts * 0.03) % h, 2.5, "#fff");
    if (fx.fog) for (let i = 0; i < 4; i++) {
      c.fillStyle = "rgba(255,255,255,0.28)";
      c.fillRect(Math.sin(ts / 2500 + i * 2) * 80 - 90, 25 + i * 48, w + 180, 26);
    }
    if (fx.windy) {
      c.font = "18px sans-serif";
      for (let i = 0; i < 6; i++)
        c.fillText("🍃", (ts * 0.18 + i * 190) % (w + 40) - 20, 40 + i * 28 + Math.sin(ts / 250 + i) * 14);
    }
  };

  setInterval(() => place && fetchRealWeather(...place), 600000);

  /* ---------- 音效與飄字 ---------- */
  let audio;
  function beep(...notes) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      notes.forEach((f, i) => {
        const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.09;
        o.frequency.value = f;
        g.gain.setValueAtTime(0.12, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        o.connect(g).connect(audio.destination);
        o.start(t); o.stop(t + 0.16);
      });
    } catch (e) {}
  }
  function float(text) {
    const d = document.createElement("div");
    d.className = "float"; d.textContent = text;
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 1100);
  }

  /* ---------- 點一下就下鍋（手機更順） ---------- */
  let down = null;
  document.addEventListener("pointerdown", e => {
    const el = e.target.closest(".drag-item");
    down = el ? { el, x: e.clientX, y: e.clientY } : null;
  });
  window.addEventListener("pointerup", e => {
    if (down && state.running && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10 && !isInsidePot(e.clientX, e.clientY)) {
      dropIntoPot({ type: down.el.dataset.type, id: down.el.dataset.id });
      beep(330);
    }
    down = null;
  });

  /* ---------- 連擊與小費 ---------- */
  const baseMsg = showMsg;
  showMsg = t => { if (t.includes("離開了")) { combo = 0; beep(180, 130); } baseMsg(t); };

  const baseServe = serveOrder;
  serveOrder = () => {
    const order = state.orders.find(o => o.id === state.selectedOrderId);
    const speed = order ? order.remainingSec / order.maxWaitSec : 0;
    const before = state.totalRevenue;
    baseServe();
    if (state.totalRevenue === before) { combo = 0; beep(160); return; }
    combo++;
    const cold = ["rainy", "storm"].includes(weatherState.kind);
    const tip = Math.round((speed * 30 + Math.min(combo - 1, 5) * 8) * (cold ? 1.5 : 1));
    tips += tip; state.money += tip; state.totalRevenue += tip;
    updateHUD();
    float(`${combo > 1 ? combo + " 連擊！" : "好吃！"} 小費 +$${tip}${cold ? " ☔" : ""}`);
    beep(523, 659, 784);
  };

  /* ---------- 90 秒挑戰 ---------- */
  const badge = document.createElement("div");
  badge.id = "chal"; badge.className = "mode-pill";
  document.querySelector(".hud").prepend(badge);
  function stop() { clearInterval(timer); timer = null; badge.style.display = "none"; }

  const baseStart = startGame;
  startGame = () => { stop(); combo = tips = 0; baseStart(); };

  window.startChallenge = () => {
    startGame();
    left = 90; badge.style.display = "block"; badge.textContent = "⏱ 90 秒";
    timer = setInterval(() => {
      badge.textContent = `⏱ ${--left} 秒`;
      if (left <= 0) finish();
    }, 1000);
  };

  function addButton() {
    $("modalActions").insertAdjacentHTML("beforeend",
      `<button class="btn-action" onclick="startChallenge()">⚡ 90 秒挑戰（比誰賺最多）</button>`);
  }

  function finish() {
    stop(); state.running = false; clearInterval(state.tickTimer);
    const score = state.totalRevenue;
    const title = score >= 1200 ? "鍋燒之神 🏆" : score >= 800 ? "金牌大廚 🥇" : score >= 400 ? "熟練店員 🍜" : "實習小幫手 🥢";
    const text = `我在 JY 鍋燒麵店 90 秒賺了 $${score}，獲得「${title}」！你能贏我嗎？\nhttps://jyu-bit82.github.io/13360693-game/`;
    $("modalTitle").textContent = "時間到！";
    $("modalBody").innerHTML = `<div class="stage-list" style="text-align:center">營業額 <b style="font-size:2rem">$${score}</b><br>
      完成 ${state.ordersDone} 單・小費 $${tips}<br><b>${title}</b></div>`;
    $("modalActions").innerHTML =
      `<button class="btn-action" onclick="window.open('https://www.threads.net/intent/post?text=${encodeURIComponent(text).replace(/'/g, "%27")}')">分享到脆</button>`;
    addButton();
    $("overlay").classList.remove("hidden");
  }

  const baseBroke = checkBankruptcy;
  checkBankruptcy = () => {
    const was = state.running;
    baseBroke();
    if (was && !state.running) { stop(); addButton(); }
  };

  addButton();
})();

/* ===== 全台縣市氣溫＋麵店佈置 ===== */
(() => {
  const $ = id => document.getElementById(id);
  const CITIES = [
    ["基隆市",25.128,121.742],["台北市",25.038,121.564],["新北市",25.012,121.465],["桃園市",24.994,121.301],
    ["新竹市",24.814,120.969],["新竹縣",24.839,121.013],["苗栗縣",24.560,120.821],["台中市",24.148,120.674],
    ["彰化縣",24.076,120.545],["南投縣",23.910,120.685],["雲林縣",23.709,120.543],["嘉義市",23.480,120.449],
    ["嘉義縣",23.459,120.333],["台南市",22.999,120.227],["高雄市",22.627,120.301],["屏東縣",22.669,120.488],
    ["宜蘭縣",24.757,121.753],["花蓮縣",23.987,121.601],["台東縣",22.755,121.150],["澎湖縣",23.571,119.579],
    ["金門縣",24.436,118.317],["連江縣",26.160,119.951]];
  let chosen = null;
  try { chosen = localStorage.getItem("jyCity"); } catch (e) {}
  if (!CITIES.some(c => c[0] === chosen)) chosen = null;

  const baseFetch = fetchRealWeather;
  fetchRealWeather = (lat, lon, label) => {
    if (chosen && label !== chosen) return; // 玩家選了縣市，就不讓定位蓋掉
    return baseFetch(lat, lon, label);
  };

  function pick(name) {
    const c = CITIES.find(x => x[0] === name);
    chosen = name;
    try { localStorage.setItem("jyCity", name); } catch (e) {}
    weatherModeIdx = 0; // 回到現實天氣
    fetchRealWeather(c[1], c[2], name);
    if (state.running) scheduleNextCustomer(true);
  }

  if (chosen) pick(chosen);
  else {
    fetchRealWeather(24.994, 121.301, "桃園市");
    navigator.geolocation?.getCurrentPosition(p => fetchRealWeather(p.coords.latitude, p.coords.longitude, "目前位置"), () => {});
  }

  const btn = document.createElement("button");
  btn.className = "city-btn"; btn.textContent = "📍 全台氣溫";
  document.querySelector(".header-right").appendChild(btn);

  const board = document.createElement("div");
  board.className = "overlay hidden"; board.style.zIndex = 10001;
  board.innerHTML = `<div class="modal board"><h2>今日全台氣溫</h2><p id="cityNote"></p>
    <div id="cityGrid"></div><button class="btn-action">回到店裡</button></div>`;
  document.body.appendChild(board);
  board.querySelector(".btn-action").onclick = () => board.classList.add("hidden");

  function draw(data) {
    $("cityGrid").innerHTML = "";
    CITIES.forEach((c, i) => {
      const now = data?.[i]?.current;
      const b = document.createElement("button");
      b.className = "wood" + (c[0] === chosen ? " on" : "");
      b.innerHTML = `${c[0]}<b>${now ? mapWmoCode(now.weather_code).icon + " " + Math.round(now.temperature_2m) + "°" : "--"}</b>`;
      b.onclick = () => { pick(c[0]); board.classList.add("hidden"); };
      $("cityGrid").appendChild(b);
    });
  }

  btn.onclick = async () => {
    board.classList.remove("hidden");
    draw();
    $("cityNote").textContent = "讀取中…";
    try {
      const url = "https://api.open-meteo.com/v1/forecast?latitude=" + CITIES.map(c => c[1]) +
        "&longitude=" + CITIES.map(c => c[2]) + "¤t=temperature_2m,weather_code&timezone=auto";
      const res = await fetch(url);
      if (!res.ok) throw 0;
      draw(await res.json());
      $("cityNote").textContent = "點一個縣市，把店開到那裡（資料：Open-Meteo）";
    } catch (e) {
      $("cityNote").textContent = "暫時抓不到氣溫，仍可點選縣市";
    }
  };

  /* 店面佈置：紅招牌、暖簾、燈籠、木吧台、磁磚牆、熱氣 */
  const wood = "repeating-linear-gradient(90deg,#9a6335 0 46px,#8a552c 46px 48px,#a56c3b 48px 92px,#7d4b26 92px 94px)";
  const css = document.createElement("style");
  css.textContent = `
    .shop-header{background:${wood};border-bottom:5px solid #5a3317}
    .signboard{background:#a8261c;border:3px solid #f3d68a;border-radius:6px}
    .brand-main{color:#fff6dc;font-size:1.4rem;font-family:"DFKai-SB","BiauKai","Kaiti TC",serif}
    .brand-sub{color:#f3d68a}
    .city-btn{border:2px solid #f3d68a;background:#a8261c;color:#fff6dc;border-radius:10px;padding:8px 12px;font-weight:800;cursor:pointer}
    .customer-window{border-bottom:22px solid;border-image:${wood} 22;padding-top:62px;min-height:270px}
    .noren{position:absolute;top:0;left:0;right:0;display:flex;z-index:2;pointer-events:none;border-top:6px solid #5a3317}
    .noren span{flex:1;margin:0 1px;height:46px;background:#1f3a5f;color:#fff;text-align:center;font:900 1.4rem/42px "Kaiti TC","DFKai-SB",serif;border-radius:0 0 8px 8px}
    .lantern{position:absolute;top:52px;width:30px;height:40px;border-radius:50%;z-index:2;pointer-events:none;
      background:repeating-linear-gradient(#d8362a 0 6px,#b8251b 6px 8px);border-top:5px solid #e8b84a;border-bottom:5px solid #e8b84a;box-shadow:0 0 18px #ff8a4c}
    .kitchen-bench{background-color:#eef0e8;background-image:linear-gradient(#cfd5cc 2px,transparent 2px),linear-gradient(90deg,#cfd5cc 2px,transparent 2px);background-size:44px 44px}
    .stove-card{background:linear-gradient(135deg,#eef1f3,#b9c0c6 55%,#e3e7ea);border-color:#8d969d}
    .burner{background:#3a3a3a;border-color:#222}
    .prep-station{background:#b9854f;border:4px solid #7d4b26}
    .tray-label{color:#fff6dc}
    .steam{position:absolute;top:30px;width:26px;height:60px;border-radius:50%;background:#fff;filter:blur(10px);opacity:0;pointer-events:none;animation:steam 2.4s infinite}
    .fire-on .steam{animation-name:rise}
    .steam{animation-name:none}
    @keyframes rise{30%{opacity:.7}to{opacity:0;transform:translateY(-70px) scale(1.5)}}
    .board{max-height:90vh;overflow:auto}
    #cityGrid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
    .wood{background:#e9c68d;border:2px solid #8a552c;border-radius:6px;padding:6px 2px;color:#4a2b12;font-weight:700;cursor:pointer}
    .wood b{display:block;font-size:1rem}
    .wood.on{background:#a8261c;color:#fff}
    @media (prefers-reduced-motion:reduce){.steam{display:none}}`;
  document.head.appendChild(css);

  const win = $("customerWindow");
  win.insertAdjacentHTML("beforeend",
    `<div class="noren">${[..."鍋燒意麵"].map(t => `<span>${t}</span>`).join("")}</div>
     <i class="lantern" style="left:8px"></i><i class="lantern" style="right:8px"></i>`);
  [70, 100, 130].forEach((x, i) => $("burnerRing").insertAdjacentHTML("beforeend",
    `<i class="steam" style="left:${x}px;animation-delay:${i * 0.8}s"></i>`));
  resizeWeatherCanvas();
})();

/* ===== 早上／下午／晚上背景（用自己的照片） ===== */
(() => {
  const win = document.getElementById("customerWindow");
  const TIMES = { morning: "早上", afternoon: "下午", night: "晚上" };
  const IMG = { morning: "afternoon.jpg", afternoon: "morning.jpg", night: "night.jpg" };
  const MODES = ["auto", "morning", "afternoon", "night"];
  let mode = 0;
  const current = () => {
    if (mode) return MODES[mode];
    const h = new Date().getHours();
    return h >= 5 && h < 12 ? "morning" : h >= 12 && h < 18 ? "afternoon" : "night";
  };

  const css = document.createElement("style");
  css.textContent = Object.keys(TIMES).map(k =>
    `#customerWindow.tod-${k}{background:url("${IMG[k]}") center/cover no-repeat!important}`).join("");
  document.head.appendChild(css);

  const baseApply = applyWeatherUI;
  applyWeatherUI = (kind, temp, desc, icon) => {
    baseApply(kind, temp, desc, icon);
    const t = current();
    Object.keys(TIMES).forEach(k => win.classList.toggle("tod-" + k, k === t));
    document.getElementById("weatherDesc").innerText = TIMES[t] + "·" + desc.replace("晴朗夜晚", "晴天");
    if (kind === "sunny") document.getElementById("weatherIcon").innerText = t === "night" ? "🌙" : "☀️";
  };

  function refresh() {
    const r = weatherState.realData || { kind: weatherState.kind, temp: "--", desc: "天氣讀取中", icon: "⛅" };
    applyWeatherUI(r.kind, r.temp, r.desc, r.icon);
  }
  cycleWeatherMode = () => { mode = (mode + 1) % MODES.length; refresh(); };
  document.getElementById("weatherWidget").title = "點擊切換早上／下午／晚上";
  refresh();
  setInterval(refresh, 60000);

  // 照片本身就是天空，只疊上現實中的雨、雷、霧、雪
  drawWeatherFrame = ts => {
    const w = wCanvas.width, h = wCanvas.height, c = wCtx, kind = weatherState.kind;
    c.clearRect(0, 0, w, h);
    if (kind === "rainy" || kind === "storm") {
      c.strokeStyle = "rgba(225,240,255,0.7)"; c.lineWidth = 1.6; c.beginPath();
      raindrops.forEach(r => {
        r.y += r.speed; r.x -= 2.2;
        if (r.y > h) { r.y = -20; r.x = Math.random() * (w + 120); }
        c.moveTo(r.x, r.y); c.lineTo(r.x - 4, r.y + r.len);
      });
      c.stroke();
    }
    if (kind === "storm" && Math.random() < 0.008) flashAlpha = 0.55;
    if (flashAlpha > 0.01) {
      c.fillStyle = `rgba(255,255,240,${flashAlpha})`; c.fillRect(0, 0, w, h); flashAlpha *= 0.85;
    }
    if (win.classList.contains("fog")) { c.fillStyle = "rgba(255,255,255,0.3)"; c.fillRect(0, 0, w, h); }
    if (win.classList.contains("snow")) {
      c.fillStyle = "#fff";
      for (let i = 0; i < 60; i++) c.fillRect((i * 97) % w, (i * 43 + ts * 0.03) % h, 3, 3);
    }
    requestAnimationFrame(drawWeatherFrame);
  };

})();
