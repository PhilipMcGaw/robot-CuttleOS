window.TELETEXT_COLORS = {
  black: "#000000", red: "#ff0000", green: "#00ff00", yellow: "#ffff00",
  blue: "#0000ff", magenta: "#ff00ff", cyan: "#00ffff", white: "#ffffff",
};
const teletextCanvas = document.querySelector("#teletext-canvas");
const effectsCanvas = document.querySelector("#effects-canvas");
const renderer = new TeletextRenderer(teletextCanvas);
renderer.font = "bedstead";
const crtEffects = new CRTEffects(teletextCanvas, effectsCanvas);
const staleAfterMs = 30_000;
const state = {natsConnected: false, dataSource: "demo", telemetry: {}, phosphor: "teletext", page: 100};
const pageButtons = [...document.querySelectorAll("[data-page]")];
const k9Mosaic = [
  ".............WW.....",
  "............WWWW....",
  "...........WWWWWW...",
  "..W......WWYWWWWW...",
  ".WWWWWWWWWWWWWWWWWW.",
  ".WWWWWWWWWWWWWWWWWW.",
  "..WWWWWWWWWWWWWWWW..",
  "...WWWW....WWWW.....",
  "...WWWW....WWWW.....",
  "....................",
];
let staleTimer;

crtEffects.settings.scanlines = true;
crtEffects.settings.scanlineIntensity = 0.2;
crtEffects.settings.glow = true;
crtEffects.settings.glowIntensity = 0.15;
crtEffects.settings.barrel = true;
crtEffects.settings.barrelIntensity = 0.08;
crtEffects.settings.vignette = true;
crtEffects.settings.vignetteIntensity = 0.25;
crtEffects.settings.noise = true;
crtEffects.settings.noiseIntensity = 0.04;
crtEffects.settings.bleed = true;
crtEffects.settings.bleedIntensity = 0.06;

function applyDisplayConfig(config) {
  if (!config || typeof config !== "object") return;
  for (const [side, key] of [["top", "margin_top_percent"], ["right", "margin_right_percent"], ["bottom", "margin_bottom_percent"], ["left", "margin_left_percent"]]) {
    const value = Number(config[key]);
    if (Number.isFinite(value) && value >= 0 && value <= 45) {
      document.documentElement.style.setProperty(`--margin-${side}`, `${value}%`);
    }
  }
}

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

function fasttextRow() {
  const cells = [];
  for (const [label, colour] of [["STATUS", "red"], ["POWER", "green"], ["NETWORK", "yellow"], ["SYSTEM", "cyan"]]) {
    cells.push({character: "█", colour});
    for (const character of label.padEnd(9, " ")) cells.push({character, colour: "white"});
  }
  return cells;
}

function withFasttext(rows) {
  const pageRows = blankRows(rows, 25);
  pageRows[24] = fasttextRow();
  return pageRows;
}

function drawMosaic(pattern, top, left) {
  const colours = {W: "white", Y: "yellow"};
  for (let row = 0; row < pattern.length; row += 1) {
    for (let column = 0; column < pattern[row].length; column += 1) {
      const colour = colours[pattern[row][column]];
      if (colour) renderer.setMosaic(top + row, left + column, [true, true, true, true, true, true], colour);
    }
  }
}

function page100() {
  const battery = field("battery_percentage");
  const voltage = field("battery_voltage");
  const network = field("network_status");
  return withFasttext([
    topRow("K-9 INFORMATION SERVICE", 100),
    colourBar(),
    makeRow(["", "white"]),
    makeRow(["SYSTEM STATUS", "cyan"]),
    makeRow(["NATS BROKER   ", "white"], [state.natsConnected ? "CONNECTED" : "OFFLINE", state.natsConnected ? "green" : "red"]),
    makeRow(["DATA SOURCE   ", "white"], [state.dataSource === "demo" ? "DEMO / NOT LIVE" : "LIVE", state.dataSource === "demo" ? "yellow" : "green"]),
    makeRow(["K-9 LINK      ", "white"], ["UNAVAILABLE", "red"]),
    makeRow(["OPERATING MODE", "white"], ["UNAVAILABLE", "red"]),
    makeRow(["", "white"]),
    makeRow(["POWER", "yellow"]),
    makeRow(["BATTERY       ", "white"], [withUnit(battery, "%"), battery.fresh ? "green" : "red"]),
    makeRow(["VOLTAGE       ", "white"], [withUnit(voltage, "V"), voltage.fresh ? "green" : "red"]),
    makeRow(["", "white"]),
    makeRow(["NETWORK       ", "white"], [network.value, network.fresh ? "green" : "red"]),
    makeRow(["", "white"]),
    makeRow(["K-9 LOCAL TELEMETRY", "yellow"]),
    makeRow(["INFORMATION DISPLAY ONLY", "cyan"]),
    makeRow(["", "white"]),
    makeRow(["VALUES ARE READ ONLY", "white"]),
  ]);
}

function page101() {
  const battery = field("battery_percentage");
  const voltage = field("battery_voltage");
  return withFasttext([
    topRow("K-9 POWER", 101),
    colourBar(),
    makeRow(["", "white"]),
    makeRow(["POWER STATUS", "green"]),
    makeRow(["", "white"]),
    makeRow(["BATTERY LEVEL ", "white"], [withUnit(battery, "%"), battery.fresh ? "green" : "red"]),
    makeRow(["BATTERY VOLTAGE", "white"], [withUnit(voltage, "V"), voltage.fresh ? "green" : "red"]),
    makeRow(["", "white"]),
    makeRow(["Battery values are read-only.", "cyan"]),
    makeRow(["Unavailable values need live telemetry.", "white"]),
  ]);
}

function page102() {
  const network = field("network_status");
  return withFasttext([
    topRow("K-9 NETWORK", 102),
    colourBar(),
    makeRow(["", "white"]),
    makeRow(["NETWORK STATUS", "yellow"]),
    makeRow(["", "white"]),
    makeRow(["ROBOT NETWORK ", "white"], [network.value, network.fresh ? "green" : "red"]),
    makeRow(["NATS BROKER   ", "white"], [state.natsConnected ? "CONNECTED" : "OFFLINE", state.natsConnected ? "green" : "red"]),
    makeRow(["K-9 LINK      ", "white"], ["UNAVAILABLE", "red"]),
    makeRow(["", "white"]),
    makeRow(["Broker status is this display's link.", "cyan"]),
    makeRow(["It does not confirm the robot link.", "white"]),
  ]);
}

function page103() {
  return withFasttext([
    topRow("K-9 SYSTEM", 103),
    colourBar(),
    makeRow(["", "white"]),
    makeRow(["SYSTEM STATUS", "cyan"]),
    makeRow(["", "white"]),
    makeRow(["MODE UNAVAILABLE", "red"]),
    makeRow(["DRIVE UNAVAILABLE", "red"]),
    makeRow(["SENSOR UNAVAIL.", "red"]),
    makeRow(["", "white"]),
    makeRow(["INFO DISPLAY ONLY", "yellow"]),
    makeRow(["NO LIVE MODE DATA", "white"]),
  ]);
}

const pages = new Map([[100, page100], [101, page101], [102, page102], [103, page103]]);

function selectPage(pageNumber) {
  if (!pages.has(pageNumber) || state.page === pageNumber) return;
  state.page = pageNumber;
  for (const button of pageButtons) {
    if (Number(button.dataset.page) === pageNumber) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  render();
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
  const pageRows = pages.get(state.page)();
  setPalette();
  renderer.clearGrid();
  renderer.clearMosaicOverlay();
  for (let row = 0; row < pageRows.length; row += 1) {
    for (let column = 0; column < pageRows[row].length; column += 1) {
      const cell = pageRows[row][column];
      renderer.setCell(row, column, cell.character, cell.colour, "black", "bedstead");
    }
  }
  if (state.page === 103) drawMosaic(k9Mosaic, 8, 20);
  renderer.render();
  crtEffects.apply();
  teletextCanvas.setAttribute("aria-label", `Page ${state.page}. ${pageRows.map(row => row.map(cell => cell.character).join("").trimEnd()).join(". ")}`);
  scheduleStaleRefresh();
}

for (const button of pageButtons) {
  button.addEventListener("click", () => selectPage(Number(button.dataset.page)));
}

document.addEventListener("keydown", event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  const pageByKey = {1: 100, 2: 101, 3: 102, 4: 103};
  if (pageByKey[event.key]) selectPage(pageByKey[event.key]);
});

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
    render();
    return;
  }

  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  const socket = new WebSocket(`${protocol}//${location.host}/ws/telemetry`);
  socket.addEventListener("message", event => {
    let update;
    try { update = JSON.parse(event.data); } catch { return; }
    if (update.type === "snapshot") {
      applyDisplayConfig(update.display_config);
      state.natsConnected = update.nats_connected === true;
      state.dataSource = update.data_source === "live" ? "live" : "demo";
      state.telemetry = update.telemetry || {};
    } else if (update.type === "telemetry" && typeof update.name === "string") {
      state.dataSource = "live";
      state.telemetry[update.name] = {value: update.value, received_at: update.received_at};
    }
    if (update.type !== "keepalive") render();
  });
  socket.addEventListener("close", () => {
    state.natsConnected = false;
    render();
    window.setTimeout(connectTelemetry, 1500);
  });
  socket.addEventListener("error", () => socket.close());
}

render();
document.fonts?.ready.then(render);
document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
connectTelemetry();
