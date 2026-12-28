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
        "&current=temperature_2m,weather_code,is_day,wind_speed_10m&timezone=auto";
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

  fetchRealWeather(24.9936, 121.3010, "桃園");
  navigator.geolocation?.getCurrentPosition(p => fetchRealWeather(p.coords.latitude, p.coords.longitude, "目前位置"), () => {});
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
