window.TELETEXT_COLORS = {
  black: "#000000", red: "#ff0000", green: "#00ff00", yellow: "#ffff00",
  blue: "#0000ff", magenta: "#ff00ff", cyan: "#00ffff", white: "#ffffff",
};
const teletextCanvas = document.querySelector("#teletext-canvas");
const effectsCanvas = document.querySelector("#effects-canvas");
const renderer = new TeletextRenderer(teletextCanvas);
renderer.font = "bedstead";
const crtEffects = new CRTEffects(teletextCanvas, effectsCanvas);
const pageButtons = [...document.querySelectorAll("[data-page]")];
const effectsRoot = document.querySelector("#effects");
const linkState = document.querySelector("#link-state");
const dataTime = document.querySelector("#data-time");
const clock = document.querySelector("#clock");
const staleAfterMs = 30_000;
const pages = [100, 101, 102, 900];
const state = {page: 100, natsConnected: false, dataSource: "demo", telemetry: {}, phosphor: "teletext"};
let staleTimer;

const effectSettings = [
  {id: "scanlines", label: "Scanlines", min: 0, max: 0.6, step: 0.02, initial: 0.2},
  {id: "glow", label: "Glow", min: 0, max: 0.6, step: 0.02, initial: 0.15},
  {id: "curvature", label: "Barrel curve", min: 0, max: 0.3, step: 0.01, initial: 0.08},
  {id: "vignette", label: "Vignette", min: 0, max: 0.7, step: 0.02, initial: 0.25},
  {id: "noise", label: "Noise", min: 0, max: 0.25, step: 0.01, initial: 0.04},
  {id: "bleed", label: "Colour bleed", min: 0, max: 0.4, step: 0.02, initial: 0.06},
  {id: "flicker", label: "Flicker", min: 0, max: 0.08, step: 0.005, initial: 0.015},
];

function makeRow(...parts) {
  const cells = [];
  for (const [text, colour = "white"] of parts) {
    for (const character of String(text)) cells.push({character, colour});
  }
  while (cells.length < 40) cells.push({character: " ", colour: parts.at(-1)?.[1] || "white"});
  return cells.slice(0, 40);
}

function blankRows(rows, count) {
  while (rows.length < count) rows.push(makeRow(""));
  return rows.slice(0, count);
}

function colourBar() {
  return makeRow(
    ["█████", "black"], ["█████", "red"], ["█████", "green"], ["█████", "yellow"],
    ["█████", "blue"], ["█████", "magenta"], ["█████", "cyan"], ["█████", "white"],
  );
}

function topRow(title, number) {
  const suffix = String(number).padStart(3, " ");
  return makeRow([title.slice(0, 37).padEnd(37, " "), "yellow"], [suffix, "white"]);
}

function field(name) {
  const item = state.telemetry[name];
  if (!item || item.value == null || item.value === "") return {value: "UNAVAILABLE", fresh: false, age: null};
  if (state.dataSource === "demo") return {value: String(item.value), fresh: true, age: 0};
  const timestamp = Date.parse(item.received_at || "");
  const age = Number.isFinite(timestamp) ? Math.max(0, Date.now() - timestamp) : null;
  if (age !== null && age > staleAfterMs) return {value: "STALE", fresh: false, age};
  return {value: String(item.value).replace(/[\r\n\t]/g, " ").slice(0, 24), fresh: true, age};
}

function withUnit(item, unit) {
  return item.fresh ? `${item.value} ${unit}`.trim() : item.value;
}

function powerBar(item) {
  const percentage = Number(item.value);
  if (!item.fresh || !Number.isFinite(percentage)) return makeRow(["BATTERY LEVEL NOT AVAILABLE", "red"]);
  const filled = Math.max(0, Math.min(10, Math.round(percentage / 10)));
  const colour = percentage < 25 ? "red" : percentage < 50 ? "yellow" : "green";
  return makeRow(["LEVEL ", "white"], [`${"█".repeat(filled)}${"░".repeat(10 - filled)}`, colour], [`  ${item.value} %`, "white"]);
}

function page100() {
  const battery = field("battery_percentage");
  const voltage = field("battery_voltage");
  const network = field("network_status");
  return blankRows([
    topRow("K-9 INFORMATION SERVICE", 100),
    colourBar(),
    makeRow(["", "white"]),
    makeRow(["SYSTEM STATUS", "cyan"]),
    makeRow(["NATS BROKER   ", "white"], [state.natsConnected ? "CONNECTED" : "OFFLINE", state.natsConnected ? "green" : "red"]),
    makeRow(["K-9 LINK      ", "white"], ["UNAVAILABLE", "red"]),
    makeRow(["OPERATING MODE", "white"], ["UNAVAILABLE", "red"]),
    makeRow(["", "white"]),
    makeRow(["POWER", "yellow"]),
    makeRow(["BATTERY       ", "white"], [withUnit(battery, "%"), battery.fresh ? "green" : "red"]),
    makeRow(["VOLTAGE       ", "white"], [withUnit(voltage, "V"), voltage.fresh ? "green" : "red"]),
    makeRow(["", "white"]),
    makeRow(["NETWORK       ", "white"], [network.value, network.fresh ? "green" : "red"]),
    makeRow(["", "white"]),
    makeRow(["PAGES  101 POWER  /  102 SYSTEMS", "yellow"]),
    makeRow(["PAGE  900 DISPLAY TEST", "cyan"]),
    makeRow(["", "white"]),
    makeRow(["VALUES ARE READ ONLY", "white"]),
  ], 25);
}

function page101() {
  const battery = field("battery_percentage");
  const voltage = field("battery_voltage");
  const ages = [battery.age, voltage.age].filter(age => age !== null);
  const received = ages.length ? Math.min(...ages) : null;
  const freshness = state.dataSource === "demo"
    ? "DEMO VALUES / NOT LIVE"
    : received === null || received === undefined
    ? "NO DATA RECEIVED"
    : received > staleAfterMs ? "STALE - CHECK DATA SOURCE" : `UPDATED ${Math.floor(received / 1000)} SEC AGO`;
  return blankRows([
    topRow("K-9 POWER INFORMATION", 101),
    colourBar(),
    makeRow(["", "white"]),
    makeRow(["BATTERY", "cyan"]),
    makeRow(["STATE OF CHARGE", "white"]),
    powerBar(battery),
    makeRow(["BATTERY VOLTAGE", "white"]),
    makeRow([withUnit(voltage, "V"), voltage.fresh ? "green" : "red"]),
    makeRow(["", "white"]),
    makeRow([freshness, state.dataSource === "demo" ? "yellow" : received !== null && received <= staleAfterMs ? "green" : "red"]),
    makeRow(["", "white"]),
    makeRow(["MORE BATTERY DATA", "yellow"]),
    makeRow(["CURRENT        UNAVAILABLE", "white"]),
    makeRow(["TEMPERATURE    UNAVAILABLE", "white"]),
    makeRow(["", "white"]),
    makeRow(["UNAVAILABLE VALUES ARE NOT ESTIMATED", "cyan"]),
  ], 25);
}

function page102() {
  const network = field("network_status");
  return blankRows([
    topRow("K-9 SYSTEMS INFORMATION", 102),
    colourBar(),
    makeRow(["", "white"]),
    makeRow(["SUBSYSTEM       STATE", "cyan"]),
    makeRow(["DRIVE           ", "white"], ["UNAVAILABLE", "red"]),
    makeRow(["BATTERY SENSOR  ", "white"], [field("battery_percentage").fresh ? "DATA SEEN" : "UNAVAILABLE", field("battery_percentage").fresh ? "green" : "red"]),
    makeRow(["ROBOT NETWORK   ", "white"], [network.value, network.fresh ? "green" : "red"]),
    makeRow(["OTHER SENSORS   ", "white"], ["UNAVAILABLE", "red"]),
    makeRow(["OPERATING MODE  ", "white"], ["UNAVAILABLE", "red"]),
    makeRow(["", "white"]),
    makeRow(["No telemetry subject is defined for", "white"]),
    makeRow(["drive health, general sensor health,", "white"]),
    makeRow(["or operating mode in the K-9 profile.", "white"]),
  ], 25);
}

function page900() {
  const rows = [topRow("K-9 TELEVISION TEST", 900), colourBar(), makeRow(["", "white"])];
  for (let index = 0; index < 8; index += 1) {
    const colour = ["red", "yellow", "green", "cyan", "blue", "magenta", "white", "red"][index];
    rows.push(makeRow(["█".repeat(4 + index), colour], [" ".repeat(32 - index * 2), "white"], ["█".repeat(4 + index), colour]));
  }
  rows.push(makeRow(["MOVING MOSAIC PATTERN", "cyan"]));
  rows.push(makeRow(["", "white"]));
  rows.push(makeRow(["40 COLUMNS / 25 ROWS", "yellow"]));
  rows.push(makeRow(["CHARACTER AND MOSAIC TEST", "cyan"]));
  rows.push(makeRow(["█ ▄ ▀ ▌ ▐ ░ ▒ ▓ █", "white"]));
  return blankRows(rows, 25);
}

function setPalette() {
  const phosphors = {
    "warm-white": "#fff2d0",
    green: "#a0c99a",
    amber: "#ffc46a",
  };
  const palette = {
    black: "#000000", red: "#ff0000", green: "#00ff00", yellow: "#ffff00",
    blue: "#0000ff", magenta: "#ff00ff", cyan: "#00ffff", white: "#ffffff",
  };
  if (state.phosphor !== "teletext") {
    for (const colour of ["red", "green", "yellow", "blue", "magenta", "cyan", "white"]) {
      palette[colour] = phosphors[state.phosphor];
    }
  }
  Object.assign(window.TELETEXT_COLORS, palette);
}

function render() {
  const pageRows = state.page === 100 ? page100() : state.page === 101 ? page101() : state.page === 102 ? page102() : page900();
  setPalette();
  renderer.clearGrid();
  renderer.clearMosaicOverlay();
  for (let row = 0; row < pageRows.length; row += 1) {
    for (let column = 0; column < pageRows[row].length; column += 1) {
      const cell = pageRows[row][column];
      renderer.setCell(row, column, cell.character, cell.colour, "black", "bedstead");
    }
  }
  if (state.page === 900) {
    const originColumn = 5 + Math.floor(Date.now() / 160) % 24;
    for (let row = 0; row < 5; row += 1) {
      for (let column = 0; column < 8; column += 1) {
        const edge = row === 0 || row === 4 || column === 0 || column === 7;
        const centre = row === 2 && column >= 2 && column <= 5;
        renderer.setMosaic(16 + row, originColumn + column, [edge, edge, centre, centre, edge, edge], "cyan");
      }
    }
  }
  renderer.render();
  crtEffects.apply();
  teletextCanvas.setAttribute("aria-label", `Page ${state.page}. ${pageRows.map(row => row.map(cell => cell.character).join("").trimEnd()).join(". ")}`);
  pageButtons.forEach(button => {
    if (Number(button.dataset.page) === state.page) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  linkState.textContent = `NATS LINK: ${state.natsConnected ? "CONNECTED" : "OFFLINE"}`;
  scheduleStaleRefresh();
}

function scheduleStaleRefresh() {
  window.clearTimeout(staleTimer);
  const ages = Object.values(state.telemetry)
    .map(item => Date.parse(item?.received_at || ""))
    .filter(Number.isFinite)
    .map(timestamp => Date.now() - timestamp)
    .filter(age => age < staleAfterMs);
  if (!ages.length) return;
  staleTimer = window.setTimeout(render, Math.max(50, staleAfterMs - Math.min(...ages) + 50));
}

function applyEffect(setting, value) {
  const amount = Number(value);
  if (setting.id === "flicker") {
    document.documentElement.style.setProperty("--effect-flicker", String(amount));
    return;
  }
  const effectMap = {
    scanlines: ["scanlines", "scanlineIntensity"],
    glow: ["glow", "glowIntensity"],
    curvature: ["barrel", "barrelIntensity"],
    vignette: ["vignette", "vignetteIntensity"],
    noise: ["noise", "noiseIntensity"],
    bleed: ["bleed", "bleedIntensity"],
  };
  const [enabledKey, intensityKey] = effectMap[setting.id];
  crtEffects.settings[enabledKey] = amount > 0;
  crtEffects.settings[intensityKey] = amount;
}

function initialiseTuning() {
  const screenInset = document.querySelector("#screen-inset");
  const screenInsetValue = document.querySelector("#screen-inset-value");
  try {
    const savedInset = Number(localStorage.getItem("k9-sidescreen-inset"));
    if (Number.isFinite(savedInset) && savedInset >= 0 && savedInset <= 120) screenInset.value = String(savedInset);
  } catch { /* Keep the default inset when storage is unavailable. */ }
  const updateScreenInset = () => {
    const value = Number(screenInset.value);
    document.documentElement.style.setProperty("--screen-inset", `${value}px`);
    screenInsetValue.value = `${value} px`;
    screenInsetValue.textContent = `${value} px`;
    try { localStorage.setItem("k9-sidescreen-inset", String(value)); } catch { /* Keep tuning usable without storage. */ }
  };
  screenInset.addEventListener("input", updateScreenInset);
  updateScreenInset();

  const phosphor = document.querySelector("#phosphor");
  try {
    const savedPhosphor = localStorage.getItem("k9-sidescreen-phosphor");
    state.phosphor = ["teletext", "warm-white", "green", "amber"].includes(savedPhosphor) ? savedPhosphor : "teletext";
    phosphor.value = state.phosphor;
  } catch { state.phosphor = "teletext"; }
  phosphor.addEventListener("change", () => {
    state.phosphor = phosphor.value;
    try { localStorage.setItem("k9-sidescreen-phosphor", state.phosphor); } catch { /* Keep the display usable without storage. */ }
    render();
  });

  effectSettings.forEach(setting => {
    const label = document.createElement("label");
    label.className = "effect-control";
    const text = document.createElement("span");
    text.textContent = setting.label;
    const input = document.createElement("input");
    input.type = "range";
    input.min = String(setting.min);
    input.max = String(setting.max);
    input.step = String(setting.step);
    input.value = String(setting.initial);
    input.setAttribute("aria-label", `${setting.label} effect strength`);
    applyEffect(setting, input.value);
    input.addEventListener("input", () => {
      applyEffect(setting, input.value);
      render();
    });
    label.append(text, input);
    effectsRoot.append(label);
  });
}

function connectTelemetry() {
  if (location.protocol === "file:") {
    const receivedAt = new Date().toISOString();
    state.natsConnected = false;
    state.dataSource = "demo";
    state.telemetry = {
      battery_percentage: {value: "76", received_at: receivedAt},
      battery_voltage: {value: "12.3", received_at: receivedAt},
      network_status: {value: "LOCAL LINK OK", received_at: receivedAt},
    };
    dataTime.dataset.source = "demo";
    dataTime.textContent = "DEMO VALUES · NOT LIVE";
    render();
    return;
  }

  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  const socket = new WebSocket(`${protocol}//${location.host}/ws/telemetry`);
  socket.addEventListener("message", event => {
    let update;
    try { update = JSON.parse(event.data); } catch { return; }
    if (update.type === "snapshot") {
      state.natsConnected = update.nats_connected === true;
      state.dataSource = update.data_source === "live" ? "live" : "demo";
      state.telemetry = update.telemetry || {};
      const received = Object.values(state.telemetry).map(item => item?.received_at).filter(Boolean).sort().at(-1);
      dataTime.dataset.source = state.dataSource;
      dataTime.textContent = state.dataSource === "demo"
        ? "DEMO VALUES · NOT LIVE"
        : received ? `LAST UPDATE ${new Date(received).toLocaleTimeString("en-GB", {hour12: false})}` : "WAITING FOR TELEMETRY";
    } else if (update.type === "telemetry" && typeof update.name === "string") {
      state.dataSource = "live";
      state.telemetry[update.name] = {value: update.value, received_at: update.received_at};
      dataTime.dataset.source = "live";
      dataTime.textContent = `LAST UPDATE ${new Date(update.received_at).toLocaleTimeString("en-GB", {hour12: false})}`;
    }
    if (update.type !== "keepalive") render();
  });
  socket.addEventListener("close", () => {
    state.natsConnected = false;
    dataTime.dataset.source = "offline";
    dataTime.textContent = "SIDESCREEN FEED OFFLINE";
    render();
    window.setTimeout(connectTelemetry, 1500);
  });
  socket.addEventListener("error", () => socket.close());
}

pageButtons.forEach(button => button.addEventListener("click", () => {
  const page = Number(button.dataset.page);
  if (pages.includes(page)) state.page = page;
  render();
}));
document.querySelector("#fullscreen").addEventListener("click", async () => {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  } catch { /* Full-screen mode may be blocked by the browser. */ }
});

function updateClock() {
  clock.textContent = new Intl.DateTimeFormat("en-GB", {hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false}).format(new Date());
}

initialiseTuning();
render();
document.fonts?.ready.then(render);
updateClock();
window.setInterval(updateClock, 1000);
window.setInterval(() => {
  if (state.page === 900) render();
}, 160);
document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
connectTelemetry();
