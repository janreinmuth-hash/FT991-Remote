import {
  BAUD_RATES,
  BANDS,
  JUMPS,
  MAX_HZ,
  MIN_HZ,
  MODE_LABEL,
  MODES,
  RADIO_IDS,
  STEPS,
  VFO_STATUS,
  CatLink,
  LocalHamlibLink,
  clampPower,
  formatFrequency,
  formatStep,
  frequencyCommand,
  parseDigits,
  memoryChannel,
  memoryWriteCommand,
  parseFrequencyInput,
  parseInformation,
  parseMemoryRead,
} from "./cat.js?v=leds";
import { createAnalogMeter, formatDbm, pushMeter, selectedMeterCommand, selectedMeterKey } from "./meter.js?v=bars";
import { mountFt8 } from "./ft8.js?v=memlist";
import { mountJtty } from "./jtty.js?v=jtty2m";
import { mountRtty } from "./rtty.js?v=memlist";
import { mountWspr } from "./wspr.js?v=memlist";
import { mountCw } from "./cw.js?v=memlist";
import { mountEq } from "./eq.js?v=memlist";
import { mountAudio } from "./audio.js?v=memlist";
import { mountScope } from "./scope.js?v=bars";
import { mountVoice } from "./voice.js?v=memlist";
import { attr, install, onLang, t, text } from "./i18n.js?v=port";

const $ = (id) => document.getElementById(id);

const baudSelect = $("baud");
const stepSelect = $("step");
const connectBtn = $("connect");
const disconnectBtn = $("disconnect");
const hamlibBtn = $("hamlib");
const comField = $("com-field");
const comSelect = $("com");
const reconnectBtn = $("reconnect");
const statusEl = $("status");
const banner = $("banner");
const vfoFields = $("vfo-fields");
const memoryFields = $("memory-fields");
const ops = $("ops");
const freqEl = $("freq");
const metaEl = $("vfo-meta");
const freqBEl = $("freq-b");
const freqBMode = $("vfo-b-mode");
const vfoATag = $("vfo-a-tag");
const vfoBTag = $("vfo-b-tag");
const meterReadout = $("meter-readout");
createAnalogMeter($("analog"));
const scope = mountScope($("scope"));
let voice = { setTransmit() {}, stop() {} };
const linkLamp = $("link-lamp");
const txLamp = $("tx-lamp");
const utcEl = $("utc");
const deskBand = $("desk-band");
const ptt = $("ptt");
const latchInput = $("latch");
const rawInput = $("raw");
const rawSend = $("raw-send");
const logEl = $("log");

const sliders = {
  power: { input: $("power"), label: $("power-value"), suffix: " W" },
  af: { input: $("af"), label: $("af-value"), suffix: "" },
  rf: { input: $("rf"), label: $("rf-value"), suffix: "" },
  sql: { input: $("sql"), label: $("sql-value"), suffix: "" },
};

const state = {
  hz: null,
  hzB: null,
  mode: null,
  modeB: null,
  split: false,
  onAir: false,
  txFlag: "0",
  preamp: "0",
  att: false,
  tuner: "0",
  agc: "1",
  nr: false,
  lock: false,
  model: "",
  meterTx: false,
};

const serialLink = new CatLink();
const hamlibLink = new LocalHamlibLink();
let link = serialLink;
let ft8Hold = false;
let ft8 = { abort() {} };
let rtty = { abort() {}, loadPreset() {} };
let wspr = { abort() {}, loadPreset() {} };
let cw = { abort() {}, loadPreset() {} };
let eq = { load() {}, sync() {}, flush() {} };
let audio = { abort() {}, load() {}, sync() {}, onKeyed() {} };
let jtty = { abort() {}, loadPreset() {} };
const hushUntil = new Map();
let grantedPort = null;
let pollTimer = 0;
let polling = false;
let misses = 0;
let slowIndex = 0;
let pendingHz = null;
let pendingHzB = null;
let latch = false;
let holding = false;
let desiredTx = false;
let tuningNow = false;
let tuneToken = 0;
let tunedHz = null;
let txInflight = false;
let txChain = Promise.resolve();
let sawDisconnect = false;
let callGen = 0;
let callActive = false;

const REPEATER = {
  "2m": {
    min: 144_000_000,
    max: 146_000_000,
    menu: "EX0820600;",
    hz: 600_000,
    reject: "−600 kHz gilt im 2-Meter-Band, 144 bis 146 MHz.",
    done: "Relaisversatz −600 kHz. Die Sendefrequenz liegt 600 kHz unter der angezeigten Frequenz.",
  },
  "70": {
    min: 430_000_000,
    max: 440_000_000,
    menu: "EX08307600;",
    hz: 7_600_000,
    reject: "−7,6 MHz gilt im 70-Zentimeter-Band, 430 bis 440 MHz.",
    done: "Relaisversatz −7,6 MHz. Die Sendefrequenz liegt 7,6 MHz unter der angezeigten Frequenz.",
  },
};

const RADIO_AUDIO = /codec|yaesu|usb audio|ft-?991/i;

const SLOW = ["PC;", "AG0;", "RG0;", "SQ0;", "PA0;", "RA0;", "NR0;", "FT;", "LK;", "GT0;", "AC;"];

function hush(key, ms = 800) {
  hushUntil.set(key, performance.now() + ms);
}

function hushed(key) {
  return performance.now() < (hushUntil.get(key) || 0);
}

function flash(key, vars) {
  if (!key) {
    banner.hidden = true;
    banner.textContent = "";
    delete banner.dataset.i18n;
    delete banner.dataset.i18nVars;
    return;
  }
  text(banner, key, vars);
  banner.hidden = false;
}

function logLine(kind, text) {
  const line = document.createElement("div");
  line.className = kind;
  const mark = kind === "tx" ? "→" : kind === "err" ? "!" : "←";
  line.textContent = `${mark} ${text}`;
  logEl.appendChild(line);
  while (logEl.childElementCount > 120) logEl.firstChild.remove();
  logEl.scrollTop = logEl.scrollHeight;
}

function setSlider(key, value, text) {
  const slider = sliders[key];
  slider.input.value = String(value);
  slider.label.textContent = text ?? `${value}${slider.suffix}`;
}

function bandCaption(hz) {
  if (hz == null) return "DX";
  const mhz = hz / 1e6;
  const bands = [
    [2, "160m"],
    [4, "80m"],
    [6, "60m"],
    [8, "40m"],
    [12, "30m"],
    [16, "20m"],
    [19, "17m"],
    [23, "15m"],
    [26, "12m"],
    [30, "10m"],
    [54, "6m"],
    [148, "2m"],
    [450, "70cm"],
  ];
  for (const [edge, name] of bands) {
    if (mhz < edge) return name;
  }
  return "DX";
}

function renderFreq() {
  freqEl.textContent = formatFrequency(state.hz);
  freqBEl.textContent = formatFrequency(state.hzB);
  freqBMode.textContent = MODE_LABEL[state.modeB] || "";
  vfoATag.classList.toggle("tx", !state.split);
  vfoBTag.classList.toggle("tx", state.split);
  vfoATag.textContent = state.split ? "VFO A" : "VFO A · TX";
  vfoBTag.textContent = state.split ? "VFO B · TX" : "VFO B";
  deskBand.textContent = bandCaption(state.hz);
  pushMeter({
    vfo: state.split ? "VFO-B" : "VFO-A",
    mode: MODE_LABEL[state.mode] || "—",
  });
  scope.setDial({
    hz: state.hz,
    hzB: state.hzB,
    mode: MODE_LABEL[state.mode] || "—",
  });
}

function renderModes() {
  for (const button of $("modes").querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.mode === state.mode));
  }
  $("pill-mode").textContent = MODE_LABEL[state.mode] || "—";
  $("freq-mode").textContent = MODE_LABEL[state.mode] || "—";
  pushMeter({
    vfo: state.split ? "VFO-B" : "VFO-A",
    mode: MODE_LABEL[state.mode] || "—",
  });
  scope.setDial({
    hz: state.hz,
    hzB: state.hzB,
    mode: MODE_LABEL[state.mode] || "—",
  });
}

function renderToggles() {
  $("split").setAttribute("aria-pressed", String(state.split));
  $("att").setAttribute("aria-pressed", String(state.att));
  $("pill-att").setAttribute("aria-pressed", String(state.att));
  $("nr").setAttribute("aria-pressed", String(state.nr));
  $("lock").setAttribute("aria-pressed", String(state.lock));
  $("pill-pre").setAttribute("aria-pressed", String(state.preamp !== "0"));
  $("pill-agc").setAttribute("aria-pressed", String("456".includes(state.agc || "")));
  $("pill-atu").setAttribute("aria-pressed", String(state.tuner === "1" || state.tuner === "2"));
  for (const button of $("preamp").querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.pa === state.preamp));
  }
}

function renderTx() {
  const live = state.onAir;
  document.body.classList.toggle("on-air", live);
  ptt.classList.toggle("live", live && state.txFlag !== "2");
  ptt.setAttribute("aria-pressed", String(live && state.txFlag === "1"));
  text(ptt, state.txFlag === "2" ? "Mikrofon sendet" : live ? "Senden …" : "Senden");
  txLamp.classList.toggle("on", live);
}

function renderMeter(value, tx) {
  const level = Math.max(0, Math.min(255, value));
  if (tx) pushMeter({ meter: level });
  else pushMeter({ signal: level });
  meterReadout.textContent = tx ? String(Math.round((level / 255) * 100)) : formatDbm(level);
  state.meterTx = tx;
}

function renderStatus(key, kind, vars) {
  if (!key || key === "Getrennt") {
    statusEl.hidden = true;
    statusEl.textContent = "";
    statusEl.classList.remove("live", "bad");
    delete statusEl.dataset.i18n;
    delete statusEl.dataset.i18nVars;
    return;
  }
  statusEl.hidden = false;
  text(statusEl, key, vars);
  statusEl.classList.toggle("live", kind === "live");
  statusEl.classList.toggle("bad", kind === "bad");
}

function paintPort(com, baud) {
  const el = $("link-port");
  if (!baud) {
    el.hidden = true;
    el.textContent = "";
    delete el.dataset.i18n;
    delete el.dataset.i18nVars;
    return;
  }
  el.hidden = false;
  if (com) text(el, "{com} · {baud} Baud", { com, baud });
  else text(el, "{baud} Baud", { baud });
}

async function resolveSerialPort(baud) {
  try {
    const response = await fetch("/ports", { cache: "no-store" });
    if (!response.ok) return;
    const ports = await response.json();
    if (!link.connected || link.kind !== "serial") return;
    const named = (Array.isArray(ports) ? ports : []).filter((item) => item?.com);
    const enhanced = named.filter((item) => /enhanced/i.test(item.name || ""));
    const local = named.filter((item) => !/bluetooth/i.test(item.name || ""));
    const chosen = enhanced.length === 1 ? enhanced[0] : local.length === 1 ? local[0] : null;
    if (chosen) paintPort(chosen.com, baud);
  } catch {
    /* Die Baudrate bleibt stehen. */
  }
}

function showLinkPort(baud) {
  if (link.kind === "hamlib") {
    paintPort(link.com || "", baud);
    return;
  }
  paintPort("", baud);
  resolveSerialPort(baud);
}

function paintLink(on = link.connected) {
  text(connectBtn, on ? "Verbunden" : "Verbinden");
  connectBtn.classList.toggle("primary", !on);
  connectBtn.classList.toggle("live", on);
  connectBtn.setAttribute("aria-pressed", String(on));
  disconnectBtn.classList.toggle("live", on);
  disconnectBtn.disabled = !on;
}

function setConnected(baud) {
  vfoFields.disabled = false;
  memoryFields.disabled = false;
  ops.disabled = false;
  rawInput.disabled = false;
  rawSend.disabled = false;
  paintLink(true);
  showLinkPort(baud);
  linkLamp.classList.add("on");
  const bits = link.stopBits === 1 ? "8N1" : "8N2";
  if (link.kind === "hamlib") {
    renderStatus("Verbunden · {model} · Hamlib lokal · 127.0.0.1:4532 · {com} · {baud} Baud", "live", {
      model: state.model || "FT-991",
      com: link.com || "",
      baud,
    });
  } else {
    renderStatus("Verbunden · {model} · {baud} Baud · {bits}", "live", {
      model: state.model || "FT-991",
      baud,
      bits,
    });
  }
  text(hamlibBtn, link.kind === "hamlib" ? "Hamlib trennen" : "Hamlib lokal");
  hamlibBtn.disabled = link.kind !== "hamlib";
  if (!$("ft8-view").hidden) ft8.loadPreset?.();
  if (!$("jtty-view").hidden) jtty.loadPreset?.();
  if (!$("rtty-view").hidden) rtty.loadPreset?.();
  if (!$("wspr-view").hidden) wspr.loadPreset?.();
  if (!$("cw-view").hidden) cw.loadPreset?.();
  if (!$("audio-view").hidden) audio.load();
  readVisibleMemories();
}

function setDisconnected(message) {
  ft8.abort();
  jtty.abort();
  rtty.abort();
  wspr.abort();
  cw.abort();
  audio.abort();
  audio.sync();
  stopMemoryReads();
  stopPoll();
  vfoFields.disabled = true;
  memoryFields.disabled = true;
  ops.disabled = true;
  rawInput.disabled = true;
  rawSend.disabled = true;
  paintLink(false);
  paintPort("", 0);
  connectBtn.disabled = !("serial" in navigator);
  text(hamlibBtn, "Hamlib lokal");
  hamlibBtn.disabled = false;
  linkLamp.classList.remove("on");
  holding = false;
  desiredTx = false;
  callGen += 1;
  state.onAir = false;
  state.txFlag = "0";
  renderTx();
  markShift(null);
  if (message) renderStatus(message, "bad");
  else renderStatus("Getrennt", "");
  refreshGranted();
}

let lastIf = null;

function paintMeta() {
  if (!lastIf) return;
  const info = lastIf;
  const where = info.vfoStatus === 1
    ? t("Speicher {ch}", { ch: String(info.memory).padStart(3, "0") })
    : t(VFO_STATUS[info.vfoStatus] || "VFO");
  const extras = [where];
  if (info.shift === 1) extras.push("+Shift");
  if (info.shift === 2) extras.push("−Shift");
  if (info.rxClar) extras.push(t("Clar {sign}{hz} Hz", { sign: info.clarSign, hz: info.clarHz }));
  metaEl.textContent = extras.join(" · ");
}

function applyFrame(frame) {
  if (!frame || frame === "?;") return;
  const info = parseInformation(frame);
  if (info?.kind === "IF") {
    if (!hushed("vfoA")) {
      state.hz = info.hz;
      pendingHz = null;
    } else if (info.hz === pendingHz) {
      state.hz = info.hz;
      pendingHz = null;
    }
    state.mode = info.mode;
    eq.sync();
    lastIf = info;
    paintMeta();
    syncShiftFromRadio(info);
    renderFreq();
    renderModes();
    return;
  }
  if (info?.kind === "OI") {
    if (!hushed("vfoB")) {
      state.hzB = info.hz;
      pendingHzB = null;
    } else if (info.hz === pendingHzB) {
      state.hzB = info.hz;
      pendingHzB = null;
    }
    state.modeB = info.mode;
    renderFreq();
    return;
  }

  if (frame.startsWith("ID")) {
    const id = frame.slice(2, -1);
    state.model = RADIO_IDS[id] || `ID ${id}`;
    if (link.connected) {
      const bits = link.stopBits === 1 ? "8N1" : "8N2";
      if (link.kind === "hamlib") {
        renderStatus("Verbunden · {model} · Hamlib lokal · 127.0.0.1:4532 · {com} · {baud} Baud", "live", {
          model: state.model || "FT-991",
          com: link.com || "",
          baud: baudSelect.value,
        });
      } else {
        renderStatus("Verbunden · {model} · {baud} Baud · {bits}", "live", {
          model: state.model || "FT-991",
          baud: baudSelect.value,
          bits,
        });
      }
    }
    return;
  }
  if (frame.startsWith("FA")) {
    const hz = parseDigits(frame, "FA", 9);
    if (hz != null && (!hushed("vfoA") || hz === pendingHz)) state.hz = hz;
    renderFreq();
    return;
  }
  if (frame.startsWith("FB")) {
    const hz = parseDigits(frame, "FB", 9);
    if (hz != null && (!hushed("vfoB") || hz === pendingHzB)) state.hzB = hz;
    renderFreq();
    return;
  }
  if (frame.startsWith("MD") && frame.length >= 5) {
    state.mode = frame[3];
    renderModes();
    eq.sync();
    audio.sync();
    return;
  }
  if (frame.startsWith("PC")) {
    const watts = parseDigits(frame, "PC", 3);
    if (watts != null && !hushed("power")) setSlider("power", watts, `${watts} W`);
    return;
  }
  if (frame.startsWith("AG")) {
    const value = parseDigits(frame, "AG", 4);
    if (value != null && !hushed("af")) setSlider("af", value % 1000);
    return;
  }
  if (frame.startsWith("RG")) {
    const value = parseDigits(frame, "RG", 4);
    if (value != null && !hushed("rf")) setSlider("rf", value % 1000);
    return;
  }
  if (frame.startsWith("SQ")) {
    const value = parseDigits(frame, "SQ", 4);
    if (value != null && !hushed("sql")) setSlider("sql", value % 1000);
    return;
  }
  if (frame.startsWith("RM")) {
    const key = frame[2];
    const raw = parseDigits(frame, "RM", 4);
    if (raw == null || !key) return;
    if (key === "1") renderMeter(raw % 1000, false);
    else if (key === selectedMeterKey()) renderMeter(raw % 1000, true);
    return;
  }
  if (frame.startsWith("SM")) {
    const op = frame.slice(0, 2);
    const raw = parseDigits(frame, op, 4);
    if (raw == null) return;
    renderMeter(raw % 1000, op === "RM");
    return;
  }
  if (frame.startsWith("TX") && !txInflight) {
    state.txFlag = frame[2] || "0";
    const keyed = state.txFlag === "1" || state.txFlag === "2";
    state.onAir = keyed;
    pushMeter({ onAir: keyed });
    if (!keyed) eq.flush();
    else eq.sync();
    audio.onKeyed(keyed);
    if (!keyed && !ft8Hold && !holding) desiredTx = false;
    renderTx();
    if (!keyed && desiredTx && (ft8Hold || holding) && !tuningNow) setTx(true);
    return;
  }
  if (frame.startsWith("FT") && !hushed("split")) {
    state.split = frame[2] === "1";
    renderFreq();
    renderToggles();
    return;
  }
  if (frame.startsWith("PA") && frame.length >= 5) {
    state.preamp = frame[3];
    renderToggles();
    return;
  }
  if (frame.startsWith("RA") && frame.length >= 5) {
    state.att = frame[3] === "1";
    renderToggles();
    return;
  }
  if (frame.startsWith("NR") && frame.length >= 5) {
    state.nr = frame[3] === "1";
    renderToggles();
    return;
  }
  if (frame.startsWith("LK")) {
    state.lock = frame[2] === "1";
    renderToggles();
    return;
  }
  if (frame.startsWith("GT") && frame.length >= 5) {
    state.agc = frame[3];
    renderToggles();
    return;
  }
  if (frame.startsWith("AC") && frame.length >= 6) {
    state.tuner = frame[4];
    renderToggles();
  }
}

function send(cmd, opts = {}) {
  if (!link.connected) return Promise.resolve();
  return link.command(cmd, opts).catch((err) => {
    const text = err?.message || String(err);
    if (text === "Nicht verbunden" || text === "getrennt") return;
    flash(text === "Befehl abgelehnt" ? "Das Funkgerät hat den Befehl abgelehnt." : text);
  });
}

function tune(vfo, hz) {
  const next = Math.max(MIN_HZ, Math.min(MAX_HZ, Math.round(hz)));
  if (vfo === "FA") {
    pendingHz = next;
    state.hz = next;
    if (tunedHz !== next) tunedHz = null;
    hush("vfoA");
  } else {
    pendingHzB = next;
    state.hzB = next;
    renderFreq();
    hush("vfoB");
  }
  renderFreq();
  return send(frequencyCommand(vfo, next));
}

function step(delta) {
  const base = pendingHz ?? state.hz;
  if (base == null) return;
  tune("FA", base + delta);
}

function bindSlider(key, commandFor) {
  const { input, label, suffix } = sliders[key];
  let timer = 0;
  const paint = () => {
    label.textContent = `${input.value}${suffix}`;
  };
  input.addEventListener("pointerdown", () => hush(key, 20000));
  input.addEventListener("input", () => {
    paint();
    hush(key, 20000);
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!link.connected) return;
      send(commandFor(input.value));
    }, 120);
  });
  const release = () => hush(key, 900);
  input.addEventListener("pointerup", release);
  input.addEventListener("pointercancel", release);
  input.addEventListener("change", release);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function cancelTune() {
  tuneToken += 1;
}

function needsTune() {
  return tunedHz == null || state.hz == null || tunedHz !== state.hz;
}

async function autoTuneBeforeTx() {
  if (!needsTune()) return true;
  const token = tuneToken;
  const hz = state.hz;
  tuningNow = true;
  renderTx();
  flash("Tuner vor dem Senden. Das Gerät gibt ein Trägersignal aus.");
  try {
    await link.command("AC001;", { expectReply: false, urgent: true });
    await link.command("AC002;", { expectReply: false, urgent: true });
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      if (token !== tuneToken || !link.connected) {
        if (link.connected) {
          try {
            await link.command("TX0;", { expectReply: false, urgent: true });
          } catch {
            /* Träger ist schon aus. */
          }
        }
        return false;
      }
      let frame = null;
      try {
        frame = await link.command("AC;", { expectReply: true, timeout: 700, silent: true });
      } catch (err) {
        const text = err?.message || "";
        if (text === "Nicht verbunden" || text === "getrennt") return false;
        if (text === "Befehl abgelehnt") {
          flash("Tuner abgelehnt. Senden geht ohne Abgleich weiter.");
          tunedHz = hz;
          return true;
        }
      }
      const digit = frame && frame.startsWith("AC") && frame.length >= 6 ? frame[4] : "";
      if (digit && digit !== "2") {
        state.tuner = digit;
        state.onAir = false;
        state.txFlag = "0";
        renderToggles();
        tunedHz = hz ?? state.hz;
        flash("");
        return true;
      }
      await wait(300);
    }
    flash("Tuner nicht fertig. Senden geht weiter.");
    tunedHz = hz ?? state.hz;
    return true;
  } finally {
    tuningNow = false;
    renderTx();
  }
}

function setTx(on) {
  desiredTx = on;
  txChain = txChain.then(flushTx).catch(() => {});
}

async function flushTx() {
  if (!link.connected || state.onAir === desiredTx) {
    renderTx();
    return;
  }
  txInflight = true;
  const target = desiredTx;
  try {
    if (target && !ft8Hold) {
      const tuned = await autoTuneBeforeTx();
      if (!link.connected || !desiredTx) return;
      if (!tuned) {
        desiredTx = false;
        state.onAir = false;
        state.txFlag = "0";
        flash("Tuner abgebrochen. Es wurde nicht gesendet.");
        return;
      }
    }
    await link.command(target ? "TX1;" : "TX0;", { expectReply: false, urgent: true });
    state.onAir = target;
    state.txFlag = target ? "1" : "0";
    flash("");
  } catch (err) {
    state.onAir = false;
    state.txFlag = "0";
    desiredTx = false;
    latch = false;
    latchInput.checked = false;
    const text = err?.message || "";
    if (text !== "getrennt" && text !== "Nicht verbunden") {
      flash(text === "Befehl abgelehnt" ? "Senden abgelehnt." : text);
    }
  } finally {
    txInflight = false;
    voice.setTransmit(desiredTx && state.onAir);
    renderTx();
  }
  if (link.connected && state.onAir !== desiredTx) await flushTx();
}

function releaseHold() {
  if (latch || !holding) return;
  holding = false;
  if (!ft8Hold) setTx(false);
}

function stopPoll() {
  clearInterval(pollTimer);
  pollTimer = 0;
}

function startPoll() {
  stopPoll();
  misses = 0;
  pollTimer = setInterval(() => {
    poll().catch(() => {});
  }, 600);
}

async function poll() {
  if (polling || !link.connected) return;
  polling = true;
  try {
    if (ft8Hold) {
      await link.command("TX;", { expectReply: true, silent: true });
      await link.command(desiredTx || state.onAir ? selectedMeterCommand() : "SM0;", { expectReply: true, silent: true });
    } else {
      await link.command("IF;", { expectReply: true, silent: true });
      await link.command(state.onAir ? selectedMeterCommand() : "SM0;", { expectReply: true, silent: true });
      await link.command("TX;", { expectReply: true, silent: true });
      await link.command("OI;", { expectReply: true, silent: true });
      await link.command(SLOW[slowIndex % SLOW.length], { expectReply: true, silent: true });
      slowIndex += 1;
    }
    misses = 0;
  } catch (err) {
    if (!link.connected) return;
    if (err.message === "Befehl abgelehnt") return;
    misses += 1;
    if (misses >= 3) {
      const note = "Keine Antwort vom Funkgerät. Baudrate (Menü 031) und den Enhanced-Port prüfen.";
      await link.close();
      setDisconnected(note);
    }
  } finally {
    polling = false;
  }
}

async function identify(baud) {
  try {
    await link.command("AI0;", { expectReply: false, silent: true });
  } catch {
    /* Auto-Information aus schlägt die Verbindung nicht fehl. */
  }
  const id = await link.command("ID;", { expectReply: true, timeout: 1200 });
  if (!id?.startsWith("ID")) throw new Error("Keine Antwort");
  const reads = ["IF;", "OI;", "PC;", "AG0;", "RG0;", "SQ0;", "PA0;", "RA0;", "NR0;", "FT;", "LK;", "GT0;", "AC;", "TX;", "SM0;"];
  for (const cmd of reads) {
    try {
      await link.command(cmd, { expectReply: true, silent: true, timeout: 700 });
    } catch {
      /* Eine abgelehnte Abfrage beendet die Verbindung nicht. */
    }
  }
  setConnected(baud);
  startPoll();
}

function portError(err) {
  const text = String(err?.message || err);
  if (/Keine Antwort|Befehl abgelehnt/.test(text)) {
    return "Keine Antwort. Die Baudrate muss Menü 031 (USB) bzw. Menü 029 (RS-232) entsprechen. Beim USB-Anschluss den Enhanced-Port wählen.";
  }
  if (/Failed to open|NetworkError|already|Unable to connect/i.test(text)) {
    return "Der Port lässt sich nicht öffnen. Andere Programme wie WSJT-X oder OmniRig beenden.";
  }
  return text;
}

async function findCat(port) {
  const preferred = Number(baudSelect.value);
  const bauds = [preferred, ...BAUD_RATES.filter((rate) => rate !== preferred)];
  for (const stopBits of [2, 1]) {
    for (const baud of bauds) {
      renderStatus("Prüfe {baud} Baud …", "", { baud });
      try {
        await serialLink.open(port, baud, { stopBits });
      } catch (err) {
        const text = String(err?.message || err);
        const stopUnsupported = err instanceof TypeError || /stop.?bit/i.test(text);
        if (stopUnsupported && stopBits === 2) break;
        if (/already open|InvalidState/i.test(text)) {
          await wait(250);
          await serialLink.open(port, baud, { stopBits });
        } else {
          throw err;
        }
      }
      await serialLink.nudge();
      let id = null;
      for (const rts of [true, false]) {
        await serialLink.setLines({ rts, dtr: false });
        id = await serialLink.ask("ID;", 550);
        if (id?.startsWith("ID")) break;
      }
      if (id?.startsWith("ID")) return baud;
      await serialLink.release({ silent: true });
    }
  }
  return null;
}

/** RTS an lässt den FT-991 antworten. Liegt die PTT aber auf RTS, würde das Gerät senden. */
async function settleRts() {
  const tx = await serialLink.ask("TX;", 450);
  if (tx !== "TX1;" && tx !== "TX2;") return "ok";
  await serialLink.setLines({ rts: false, dtr: false });
  await wait(180);
  const after = await serialLink.ask("TX;", 450);
  const id = await serialLink.ask("ID;", 550);
  const stillOn = after === "TX1;" || after === "TX2;";
  if (id?.startsWith("ID")) {
    if (stillOn) {
      try {
        await serialLink.command("TX0;", { expectReply: false, timeout: 150 });
      } catch {
        /* schon aus */
      }
    }
    return "ok";
  }
  if (!stillOn) return "conflict";
  await serialLink.setLines({ rts: true, dtr: false });
  await wait(80);
  return "ok";
}

async function openPort(port) {
  flash("");
  connectBtn.disabled = true;
  hamlibBtn.disabled = true;
  sawDisconnect = false;
  try {
    const baud = await findCat(port);
    if (!baud) {
      setDisconnected("Keine Antwort auf 4800, 9600, 19200 und 38400 Baud. Im Dialog den Anschluss Enhanced wählen, nicht Standard. Das andere Programm muss den Port vorher schließen.");
      return;
    }
    if ((await settleRts()) === "conflict") {
      await serialLink.release({ silent: true });
      setDisconnected("Menü 033 CAT RTS ist an, und die PTT liegt auf RTS. Das Gerät würde beim Verbinden senden. Menü 033 auf DISABLE stellen oder die PTT auf DAKY, dann erneut verbinden.");
      return;
    }
    baudSelect.value = String(baud);
    localStorage.setItem("ft991-baud", String(baud));
    await identify(baud);
  } catch (err) {
    const message = portError(err);
    try {
      await link.close();
    } catch {
      /* schon zu */
    }
    setDisconnected(message);
    logLine("err", message);
  } finally {
    connectBtn.disabled = false;
  }
}

async function refreshGranted() {
  if (!navigator.serial?.getPorts) return;
  const ports = await navigator.serial.getPorts();
  grantedPort = ports.length === 1 ? ports[0] : null;
  reconnectBtn.hidden = !grantedPort;
}

function buildControls() {
  for (const rate of BAUD_RATES) {
    const option = document.createElement("option");
    option.value = String(rate);
    option.textContent = String(rate);
    baudSelect.appendChild(option);
  }
  baudSelect.value = localStorage.getItem("ft991-baud") || "9600";

  for (const step of STEPS) {
    const option = document.createElement("option");
    option.value = String(step);
    option.textContent = formatStep(step);
    stepSelect.appendChild(option);
  }
  stepSelect.value = localStorage.getItem("ft991-step") || "1000";

  const jumps = $("jumps");
  for (const jump of JUMPS) jumps.appendChild(jumpButton(jump.hz, `+${jump.label}`));
  for (const jump of JUMPS) jumps.appendChild(jumpButton(-jump.hz, `−${jump.label}`));

  const bands = $("bands");
  const hf = document.createElement("div");
  hf.className = "band-hf";
  const high = document.createElement("div");
  high.className = "band-high";
  bands.append(hf, high);
  for (const band of BANDS) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = band.label;
    button.addEventListener("click", () => send(`BS${band.code};`));
    if (band.code === "15" || band.code === "16") {
      button.classList.add("band-vhf");
      high.appendChild(button);
    } else if (band.code === "10") {
      high.appendChild(button);
    } else {
      hf.appendChild(button);
    }
  }

  const modes = $("modes");
  const modeByLabel = Object.fromEntries(MODES.map((mode) => [mode.label, mode]));
  const modeRows = [
    ["LSB", "USB", "FM", "AM", "CW"],
    ["DATA-U", "DATA-L", null, "RTTY-L", "RTTY-U", null, "D-FM", "C4FM"],
  ];
  for (const labels of modeRows) {
    const row = document.createElement("div");
    row.className = "mode-row";
    for (const label of labels) {
      if (!label) {
        const gap = document.createElement("span");
        gap.className = "mode-gap";
        gap.setAttribute("aria-hidden", "true");
        row.appendChild(gap);
        continue;
      }
      const mode = modeByLabel[label];
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.mode = mode.code;
      button.textContent = mode.label;
      button.addEventListener("click", () => {
        state.mode = mode.code;
        hush("mode");
        renderModes();
        send(`MD0${mode.code};`);
      });
      row.appendChild(button);
    }
    modes.appendChild(row);
  }

  const preamp = $("preamp");
  for (const [code, label] of [["0", "IPO"], ["1", "AMP 1"], ["2", "AMP 2"]]) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.pa = code;
    button.textContent = label;
    button.addEventListener("click", () => {
      state.preamp = code;
      renderToggles();
      send(`PA0${code};`);
    });
    preamp.appendChild(button);
  }

  const presets = $("power-presets");
  for (const watts of [5, 10, 25, 50, 100]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = `${watts} W`;
    button.addEventListener("click", () => {
      hush("power", 900);
      setSlider("power", watts, `${watts} W`);
      send(`PC${String(watts).padStart(3, "0")};`);
    });
    presets.appendChild(button);
  }
}

function jumpButton(delta, label) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.addEventListener("click", () => step(delta));
  return button;
}

function requireFrequency(input) {
  const parsed = parseFrequencyInput(input.value);
  if (parsed.error) {
    flash(parsed.error);
    input.focus();
    return null;
  }
  flash("");
  return parsed.hz;
}

const lampTimer = { "cat-tx": 0, "cat-rx": 0 };

function pulseLamp(id) {
  const el = $(id);
  if (!el) return;
  el.classList.add("on");
  clearTimeout(lampTimer[id]);
  lampTimer[id] = setTimeout(() => el.classList.remove("on"), 160);
}

function watchLink(target) {
  target.on("sent", (cmd, meta) => {
    if (link !== target) return;
    pulseLamp("cat-tx");
    if (meta.silent) return;
    logLine("tx", cmd);
  });
  target.on("frame", (frame, meta) => {
    if (link !== target) return;
    pulseLamp("cat-rx");
    applyFrame(frame);
    if (!meta.silent) logLine(meta.error ? "err" : "rx", frame);
  });
  target.on("disconnect", (err) => {
    if (link !== target || sawDisconnect) return;
    sawDisconnect = true;
    setDisconnected(err ? portError(err) : "");
  });
}
watchLink(serialLink);
watchLink(hamlibLink);

buildControls();
renderFreq();
renderTx();

if (!("serial" in navigator)) {
  connectBtn.disabled = true;
  flash("Dieser Browser hat keine Web-Serial-Schnittstelle. Bitte Chrome oder Edge verwenden.");
} else if (location.protocol === "file:") {
  flash("Diese Seite über http://localhost öffnen. Als Datei blockiert der Browser den seriellen Port.");
}
refreshGranted();

connectBtn.addEventListener("click", async () => {
  if (link.connected) return;
  link = serialLink;
  try {
    const port = await navigator.serial.requestPort();
    await openPort(port);
  } catch (err) {
    connectBtn.disabled = false;
    if (err?.name === "NotFoundError") {
      renderStatus("Getrennt", "");
      return;
    }
    setDisconnected(portError(err));
  }
});

disconnectBtn.addEventListener("click", async () => {
  if (!link.connected) return;
  disconnectBtn.disabled = true;
  connectBtn.disabled = true;
  try {
    await link.close();
  } finally {
    setDisconnected();
  }
});

reconnectBtn.addEventListener("click", () => {
  if (link.kind === "hamlib" && link.connected) return;
  link = serialLink;
  if (grantedPort) openPort(grantedPort);
});

async function hamlibJson(path, options) {
  const res = await fetch(`http://127.0.0.1:4533${path}`, options);
  const text = await res.text();
  if (!res.ok) throw new Error(text || "Hamlib nicht erreichbar");
  return text ? JSON.parse(text) : null;
}

function fillComPorts(ports) {
  const saved = localStorage.getItem("ft991-com");
  comSelect.replaceChildren();
  for (const name of ports) {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    if (name === saved) option.selected = true;
    comSelect.append(option);
  }
  comField.hidden = ports.length === 0;
}

hamlibBtn.addEventListener("click", async () => {
  if (link.kind === "serial" && link.connected) {
    flash("Zuerst die Browser-Verbindung trennen. Der COM-Port kann nur einmal offen sein.");
    return;
  }
  if (link.connected) {
    hamlibBtn.disabled = true;
    await link.close();
    setDisconnected();
    return;
  }
  hamlibBtn.disabled = true;
  flash("");
  renderStatus("Hamlib …", "");
  let openedHere = false;
  try {
    const health = await hamlibJson("/health");
    const ports = await hamlibJson("/ports");
    fillComPorts(Array.isArray(ports) ? ports : []);
    link = hamlibLink;
    sawDisconnect = false;
    if (health.open) {
      hamlibLink.attach(health.port);
    } else {
      const com = comSelect.value;
      if (!com) throw new Error("Kein COM-Port. Das USB-Kabel stecken und Enhanced wählen.");
      localStorage.setItem("ft991-com", com);
      localStorage.setItem("ft991-baud", baudSelect.value);
      openedHere = true;
      await hamlibLink.open(com, Number(baudSelect.value));
    }
    await identify(Number(health.baud) || Number(baudSelect.value));
  } catch (err) {
    link = serialLink;
    if (openedHere) {
      try {
        await hamlibLink.close();
      } catch {
        hamlibLink.closed = true;
      }
    } else {
      hamlibLink.closed = true;
    }
    const text = String(err?.message || err);
    if (/fetch|Failed|NetworkError|Load failed/i.test(text)) {
      setDisconnected("Hamlib läuft nicht. Im Projektordner .\\start.ps1 starten. Die Schnittstelle hört nur auf 127.0.0.1.");
    } else {
      setDisconnected(text);
    }
  }
});

baudSelect.addEventListener("change", () => {
  localStorage.setItem("ft991-baud", baudSelect.value);
});
stepSelect.addEventListener("change", () => {
  localStorage.setItem("ft991-step", stepSelect.value);
});

$("freq-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const hz = requireFrequency($("freq-input"));
  if (hz != null) tune("FA", hz);
});
$("freq-b-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const hz = requireFrequency($("freq-b-input"));
  if (hz != null) tune("FB", hz);
});
freqEl.addEventListener("click", () => $("freq-input").focus());

$("split").addEventListener("click", () => {
  const next = !state.split;
  state.split = next;
  hush("split");
  renderFreq();
  renderToggles();
  send(next ? "FT3;" : "FT2;");
});
$("swap").addEventListener("click", () => send("SV;"));
$("copy-ab").addEventListener("click", () => send("AB;"));
$("copy-ba").addEventListener("click", () => send("BA;"));

function repeaterKind(hz) {
  if (hz == null) return null;
  for (const [kind, spec] of Object.entries(REPEATER)) {
    if (hz >= spec.min && hz <= spec.max) return kind;
  }
  return null;
}

function markShift(kind) {
  const on2 = kind === "2m";
  const on70 = kind === "70";
  $("shift-2m").setAttribute("aria-pressed", String(on2));
  $("shift-70").setAttribute("aria-pressed", String(on70));
  const pill = $("pill-shift");
  pill.hidden = !on2 && !on70;
  if (on2) text(pill, "−600 kHz");
  else if (on70) text(pill, "−7,6 MHz");
}

function syncShiftFromRadio(info) {
  if (!info || info.shift !== 2) {
    markShift(null);
    return;
  }
  markShift(repeaterKind(info.hz));
}

async function radioCmd(cmd) {
  if (!link.connected) return false;
  try {
    await link.command(cmd, { expectReply: false, timeout: 250, silent: true });
    return true;
  } catch (err) {
    const message = err?.message || "";
    if (message === "Befehl abgelehnt" || message === "Nicht verbunden" || message === "getrennt") return false;
    throw err;
  }
}

async function applyRepeaterShift(kind) {
  if (callActive) return;
  if (!link.connected) {
    flash("Zuerst das Funkgerät verbinden.");
    return;
  }
  const hz = pendingHz ?? state.hz;
  const spec = REPEATER[kind];
  if (hz == null) {
    flash("Frequenz noch nicht bekannt.");
    return;
  }
  if (hz < spec.min || hz > spec.max) {
    flash(spec.reject);
    return;
  }
  if (state.mode !== "4" && state.mode !== "B") {
    state.mode = "4";
    hush("mode");
    renderModes();
    if (!await radioCmd("MD04;")) {
      flash("Das Funkgerät hat den Relaisversatz abgelehnt.");
      return;
    }
  }
  const menuOk = await radioCmd(spec.menu);
  const shiftOk = await radioCmd("OS02;");
  if (state.split) {
    state.split = false;
    hush("split");
    renderFreq();
    renderToggles();
    await radioCmd("FT2;");
  }
  if (!menuOk || !shiftOk) {
    flash("Das Funkgerät hat den Relaisversatz abgelehnt.");
    return;
  }
  markShift(kind);
  flash(spec.done);
}

async function radioSink() {
  const pick = (list) => list.find((device) => device.kind === "audiooutput" && RADIO_AUDIO.test(device.label || ""));
  let devices = await navigator.mediaDevices.enumerateDevices();
  let match = pick(devices);
  if (!match && !devices.some((device) => device.kind === "audiooutput" && device.label)) {
    const probe = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    probe.getTracks().forEach((track) => track.stop());
    devices = await navigator.mediaDevices.enumerateDevices();
    match = pick(devices);
  }
  return match?.deviceId || "";
}

async function startCallTone(ctx) {
  const close = async () => {
    await ctx.close().catch(() => {});
  };
  let sink = "";
  try {
    sink = await radioSink();
  } catch {
    await close();
    return null;
  }
  if (!sink) {
    await close();
    return null;
  }
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = 1750;
  gain.gain.value = 0.22;
  osc.connect(gain);
  let audio = null;
  try {
    if (typeof ctx.setSinkId === "function") {
      await ctx.setSinkId(sink);
      gain.connect(ctx.destination);
    } else if (typeof HTMLAudioElement.prototype.setSinkId === "function") {
      const dest = ctx.createMediaStreamDestination();
      gain.connect(dest);
      audio = document.createElement("audio");
      audio.autoplay = true;
      audio.playsInline = true;
      audio.hidden = true;
      audio.srcObject = dest.stream;
      document.body.append(audio);
      await audio.setSinkId(sink);
      await audio.play();
    } else {
      await close();
      return null;
    }
    if (ctx.state !== "running") await ctx.resume();
    osc.start();
  } catch {
    audio?.remove();
    await close();
    return null;
  }
  return async () => {
    try { osc.stop(); } catch { /* schon aus */ }
    if (audio) {
      audio.pause();
      audio.srcObject = null;
      audio.remove();
    }
    await close();
  };
}

async function holdCall(ms, gen) {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    if (gen !== callGen || !link.connected) return false;
    await wait(Math.min(100, end - performance.now()));
  }
  return gen === callGen && link.connected;
}

async function repeaterCall(ctx) {
  if (callActive) {
    await ctx.close().catch(() => {});
    return;
  }
  if (!link.connected) {
    flash("Zuerst das Funkgerät verbinden.");
    await ctx.close().catch(() => {});
    return;
  }
  const output = pendingHz ?? state.hz;
  const kind = repeaterKind(output);
  if (output == null) {
    flash("Frequenz noch nicht bekannt.");
    await ctx.close().catch(() => {});
    return;
  }
  if (!kind) {
    flash("1750 Hz gilt auf 2 m oder 70 cm, auf der Relais-Ausgabefrequenz.");
    await ctx.close().catch(() => {});
    return;
  }
  const spec = REPEATER[kind];
  const input = output - spec.hz;
  callActive = true;
  const gen = ++callGen;
  const prevHold = ft8Hold;
  ft8Hold = true;
  let keyed = false;
  let stopTone = null;
  let note = "";
  $("tone-call").setAttribute("aria-pressed", "true");
  try {
    hush("split", 12000);
    hush("mode", 12000);
    if (state.split) {
      state.split = false;
      renderFreq();
      renderToggles();
      await radioCmd("FT2;");
    }
    state.mode = "4";
    renderModes();
    if (!await radioCmd("MD04;") || !await radioCmd("OS00;")) {
      note = "Das Funkgerät hat den Relaisversatz abgelehnt.";
      return;
    }
    await tune("FA", input);
    hush("vfoA", 12000);
    state.mode = "A";
    renderModes();
    await radioCmd("MD0A;");
    await radioCmd("EX0701;");
    await radioCmd("EX0722;");
    if (gen !== callGen || !link.connected) {
      note = "1750 Hz abgebrochen.";
      return;
    }
    stopTone = await startCallTone(ctx);
    if (!stopTone) {
      note = "Kein USB-Audio des FT-991 gefunden. Der Ton braucht „USB Audio CODEC“.";
      return;
    }
    if (!await radioCmd("TX1;")) {
      note = "Senden abgelehnt.";
      return;
    }
    keyed = true;
    state.onAir = true;
    state.txFlag = "1";
    renderTx();
    note = await holdCall(3000, gen)
      ? "1750 Hz für 3 Sekunden. Danach normal über die PTT sprechen."
      : "1750 Hz abgebrochen.";
  } catch (err) {
    const message = err?.message || "";
    if (message && message !== "Nicht verbunden" && message !== "getrennt") note = message;
  } finally {
    desiredTx = false;
    if (keyed && link.connected) {
      await radioCmd("TX0;");
      state.onAir = false;
      state.txFlag = "0";
      renderTx();
    }
    if (stopTone) await stopTone();
    else await ctx.close().catch(() => {});
    if (link.connected) {
      await tune("FA", output);
      hush("vfoA", 1200);
      state.mode = "4";
      hush("mode");
      renderModes();
      await radioCmd("MD04;");
      const menuOk = await radioCmd(spec.menu);
      const shiftOk = await radioCmd("OS02;");
      if (menuOk && shiftOk) markShift(kind);
      else if (!note || note.startsWith("1750 Hz für")) note = "Das Funkgerät hat den Relaisversatz abgelehnt.";
    }
    ft8Hold = prevHold;
    callActive = false;
    $("tone-call").setAttribute("aria-pressed", "false");
    if (note) flash(note);
  }
}

$("shift-2m").addEventListener("click", () => {
  applyRepeaterShift("2m").catch((err) => flash(err?.message || "Das Funkgerät hat den Relaisversatz abgelehnt."));
});
$("shift-70").addEventListener("click", () => {
  applyRepeaterShift("70").catch((err) => flash(err?.message || "Das Funkgerät hat den Relaisversatz abgelehnt."));
});
$("tone-call").addEventListener("click", () => {
  const ctx = new AudioContext();
  ctx.resume().catch(() => {});
  repeaterCall(ctx).catch((err) => flash(err?.message || "1750 Hz abgebrochen."));
});

function chosenMemory() {
  const channel = memoryChannel($("memory-channel").value);
  if (!channel) {
    flash("Kanal nur von 1 bis 117");
    $("memory-channel").focus();
    return null;
  }
  flash("");
  localStorage.setItem("ft991-memory", String(Number(channel)));
  return channel;
}

$("memory-channel").value = localStorage.getItem("ft991-memory") || "1";

const memoryList = $("memory-list");
const memoryCache = new Map();
const memoryWaiters = new Map();
const memoryQueue = [];
let memoryRun = 0;
let memoryPump = null;
let memoryPicking = false;

function memoryNumber(channel) {
  return Number(channel);
}

function paintMemory(n) {
  const row = memoryList.querySelector(`[data-channel="${n}"]`);
  if (!row) return;
  const freq = row.querySelector(".memory-freq");
  const mode = row.querySelector(".memory-mode");
  const mem = memoryCache.get(n);
  if (!mem || mem.failed) {
    delete freq.dataset.i18n;
    delete freq.dataset.i18nVars;
    freq.textContent = mem ? "—" : "…";
    mode.textContent = "";
    return;
  }
  if (mem.empty) {
    text(freq, "leer");
    mode.textContent = "";
    return;
  }
  delete freq.dataset.i18n;
  delete freq.dataset.i18nVars;
  freq.textContent = `${formatFrequency(mem.hz)} MHz`;
  mode.textContent = MODE_LABEL[mem.mode] || mem.mode || "";
}

function markMemory(n) {
  for (const row of memoryList.querySelectorAll(".memory-row")) {
    const on = Number(row.dataset.channel) === n;
    row.setAttribute("aria-selected", String(on));
  }
  $("memory-channel").value = String(n);
  localStorage.setItem("ft991-memory", String(n));
}

function stopMemoryReads() {
  memoryRun += 1;
  memoryQueue.length = 0;
  for (const waiting of memoryWaiters.values()) {
    for (const resolve of waiting) resolve(null);
  }
  memoryWaiters.clear();
}

function visibleMemoryNumbers() {
  const box = memoryList.getBoundingClientRect();
  const found = [];
  for (const row of memoryList.children) {
    const rowBox = row.getBoundingClientRect();
    if (rowBox.bottom > box.top && rowBox.top < box.bottom) found.push(Number(row.dataset.channel));
  }
  return found;
}

function enqueueMemories(numbers, { refresh = false, front = false } = {}) {
  const fresh = [];
  for (const n of numbers) {
    if (n < 1 || n > 117) continue;
    if (refresh) {
      memoryCache.delete(n);
      const at = memoryQueue.indexOf(n);
      if (at >= 0) memoryQueue.splice(at, 1);
    } else if (memoryCache.has(n) || memoryQueue.includes(n) || fresh.includes(n)) continue;
    fresh.push(n);
    paintMemory(n);
  }
  if (!fresh.length) return;
  if (front) memoryQueue.unshift(...fresh);
  else memoryQueue.push(...fresh);
  pumpMemories();
}

function pumpMemories() {
  if (memoryPump) return;
  const run = memoryRun;
  memoryPump = (async () => {
    while (memoryQueue.length && link.connected && run === memoryRun) {
      const n = memoryQueue.shift();
      const channel = String(n).padStart(3, "0");
      try {
        const frame = await link.command(`MR${channel};`, { expectReply: true, timeout: 1200, silent: true });
        if (run !== memoryRun) return;
        const mem = parseMemoryRead(frame);
        memoryCache.set(n, !mem || mem.hz < MIN_HZ ? { empty: true } : { hz: mem.hz, mode: mem.mode });
      } catch (err) {
        if (run !== memoryRun) return;
        if (err?.message === "Befehl abgelehnt") memoryCache.set(n, { empty: true });
        else memoryCache.set(n, { failed: true });
      }
      paintMemory(n);
      const waiting = memoryWaiters.get(n);
      if (waiting && memoryCache.has(n)) {
        memoryWaiters.delete(n);
        for (const resolve of waiting) resolve(memoryCache.get(n));
      }
    }
  })().finally(() => {
    memoryPump = null;
    if (memoryQueue.length && link.connected && run === memoryRun) pumpMemories();
  });
}

function whenMemory(n) {
  if (memoryCache.has(n) && !memoryCache.get(n).failed) return Promise.resolve(memoryCache.get(n));
  memoryCache.delete(n);
  return new Promise((resolve) => {
    const list = memoryWaiters.get(n) || [];
    list.push(resolve);
    memoryWaiters.set(n, list);
    enqueueMemories([n], { refresh: true, front: true });
  });
}

function readVisibleMemories() {
  if (!link.connected) return;
  enqueueMemories(visibleMemoryNumbers());
}

function scrollMemory(n) {
  const row = memoryList.querySelector(`[data-channel="${n}"]`);
  if (!row) return;
  const box = memoryList.getBoundingClientRect();
  const rowBox = row.getBoundingClientRect();
  memoryList.scrollTop += rowBox.top - box.top;
}

for (let n = 1; n <= 117; n += 1) {
  const row = document.createElement("button");
  row.type = "button";
  row.className = "memory-row";
  row.dataset.channel = String(n);
  row.setAttribute("role", "option");
  row.setAttribute("aria-selected", "false");
  const no = document.createElement("span");
  no.className = "memory-no";
  no.textContent = String(n);
  const freq = document.createElement("span");
  freq.className = "memory-freq";
  freq.textContent = "…";
  const mode = document.createElement("span");
  mode.className = "memory-mode";
  row.append(no, freq, mode);
  row.addEventListener("click", () => pickMemory(n));
  memoryList.append(row);
}

scrollMemory(memoryNumber($("memory-channel").value) || 1);
let memoryScrollTimer = 0;
memoryList.addEventListener("scroll", () => {
  clearTimeout(memoryScrollTimer);
  memoryScrollTimer = setTimeout(readVisibleMemories, 80);
});

async function pickMemory(n) {
  if (!link.connected || memoryPicking) return;
  memoryPicking = true;
  markMemory(n);
  const note = $("memory-note");
  try {
    const mem = await whenMemory(n);
    if (!link.connected) return;
    if (!mem || mem.failed) {
      flash("Keine Antwort vom Funkgerät.");
      return;
    }
    if (mem.empty) {
      text(note, "Kanal {n} ist leer.", { n });
      return;
    }
    const channel = String(n).padStart(3, "0");
    await link.command(`MC${channel};`);
    await link.command("MA;");
    text(note, "Kanal {n}: {freq} MHz · {mode}", {
      n,
      freq: formatFrequency(mem.hz),
      mode: MODE_LABEL[mem.mode] || mem.mode || "—",
    });
  } catch (err) {
    const message = err?.message || String(err);
    flash(message === "Keine Antwort" ? "Keine Antwort vom Funkgerät." : message);
  } finally {
    memoryPicking = false;
  }
}

$("memory-read").addEventListener("click", () => {
  const channel = chosenMemory();
  if (!channel || !link.connected) return;
  const start = memoryNumber(channel);
  const last = Math.min(117, start + 9);
  scrollMemory(start);
  const numbers = [];
  for (let n = start; n <= last; n += 1) numbers.push(n);
  text($("memory-note"), "Lese Kanal {from} bis {to}.", { from: start, to: last });
  enqueueMemories(numbers, { refresh: true, front: true });
});

$("memory-write").addEventListener("click", async () => {
  const channel = chosenMemory();
  if (!channel || !link.connected) return;
  if (state.hz == null) {
    flash("Auf VFO A steht noch keine Frequenz.");
    return;
  }
  if (!MODE_LABEL[state.mode]) {
    flash("Die Betriebsart von VFO A fehlt noch.");
    return;
  }
  try {
    await link.command(memoryWriteCommand(channel, state.hz, state.mode));
    const written = memoryNumber(channel);
    memoryCache.set(written, { hz: state.hz, mode: state.mode });
    paintMemory(written);
    markMemory(written);
    text($("memory-note"), "Geschrieben, Kanal {n}: {freq} MHz · {mode}", {
      n: written,
      freq: formatFrequency(state.hz),
      mode: MODE_LABEL[state.mode] || state.mode,
    });
  } catch (err) {
    const text = err?.message || String(err);
    flash(text === "Befehl abgelehnt" ? "Das Funkgerät hat den Befehl abgelehnt." : text);
  }
});
$("att").addEventListener("click", () => {
  state.att = !state.att;
  renderToggles();
  send(state.att ? "RA01;" : "RA00;");
});
$("nr").addEventListener("click", () => {
  state.nr = !state.nr;
  renderToggles();
  send(state.nr ? "NR01;" : "NR00;");
});
$("lock").addEventListener("click", () => {
  state.lock = !state.lock;
  renderToggles();
  send(state.lock ? "LK1;" : "LK0;");
});
$("tune").addEventListener("click", () => {
  if (!window.confirm(t("Der Antennentuner sendet ein Trägersignal. Ist eine Antenne angeschlossen?"))) return;
  send("AC002;");
});

$("pill-vfo").addEventListener("click", () => {
  if (link.connected) send("SV;");
});
$("pill-mode").addEventListener("click", () => {
  if (!link.connected || !state.mode) return;
  const index = MODES.findIndex((item) => item.code === state.mode);
  const next = MODES[(index + 1) % MODES.length];
  state.mode = next.code;
  renderModes();
  send(`MD0${next.code};`);
});
$("pill-agc").addEventListener("click", () => {
  if (!link.connected) return;
  const auto = "456".includes(state.agc || "");
  state.agc = auto ? "1" : "4";
  renderToggles();
  send(auto ? "GT01;" : "GT04;");
});
$("pill-pre").addEventListener("click", () => {
  if (!link.connected) return;
  state.preamp = state.preamp === "0" ? "1" : "0";
  renderToggles();
  send(state.preamp === "0" ? "PA00;" : "PA01;");
});
$("pill-att").addEventListener("click", () => {
  if (!link.connected) return;
  state.att = !state.att;
  renderToggles();
  send(state.att ? "RA01;" : "RA00;");
});
$("pill-atu").addEventListener("click", () => {
  if (!link.connected) return;
  const on = state.tuner === "0";
  state.tuner = on ? "1" : "0";
  renderToggles();
  send(on ? "AC001;" : "AC000;");
});

let ntpSynced = false;

function tickClock() {
  const stamp = new Date().toLocaleTimeString("en-GB", {
    hour12: false,
    timeZone: "UTC",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  utcEl.textContent = stamp;
  utcEl.dateTime = new Date().toISOString();
  utcEl.classList.toggle("synced", ntpSynced);
  attr(utcEl, "title", ntpSynced ? "UTC, mit NTP abgeglichen" : "UTC, nicht mit NTP abgeglichen");
}

async function pollNtp() {
  try {
    const response = await fetch("/ntp", { cache: "no-store" });
    if (!response.ok) throw new Error("ntp");
    const data = await response.json();
    ntpSynced = data.synced === true;
  } catch {
    ntpSynced = false;
  }
  tickClock();
}

tickClock();
setInterval(tickClock, 1000);
pollNtp();
setInterval(pollNtp, 30000);

bindSlider("power", (value) => `PC${String(clampPower(value)).padStart(3, "0")};`);
bindSlider("af", (value) => `AG0${String(Math.max(0, Math.min(255, Math.round(value)))).padStart(3, "0")};`);
bindSlider("rf", (value) => `RG0${String(Math.max(0, Math.min(255, Math.round(value)))).padStart(3, "0")};`);
bindSlider("sql", (value) => `SQ0${String(Math.max(0, Math.min(100, Math.round(value)))).padStart(3, "0")};`);

ptt.addEventListener("pointerdown", (event) => {
  if (!link.connected) return;
  event.preventDefault();
  ptt.setPointerCapture(event.pointerId);
  if (latch) {
    setTx(!desiredTx);
    return;
  }
  holding = true;
  setTx(true);
});
ptt.addEventListener("pointerup", releaseHold);
ptt.addEventListener("pointercancel", releaseHold);
window.addEventListener("pointerup", releaseHold);
window.addEventListener("blur", releaseHold);
latchInput.addEventListener("change", () => {
  latch = latchInput.checked;
  if (!latch && !holding && !ft8Hold) setTx(false);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    latch = false;
    latchInput.checked = false;
    holding = false;
    callGen += 1;
    cancelTune();
    ft8.abort();
    jtty.abort();
    rtty.abort();
    wspr.abort();
    cw.abort();
    audio.abort();
    setTx(false);
    return;
  }
  if (!link.connected) return;
  if (event.target.matches("input, select, textarea")) return;
  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
  event.preventDefault();
  const sign = event.key === "ArrowUp" ? 1 : -1;
  const stepHz = Number(stepSelect.value) * (event.shiftKey ? 10 : 1);
  step(sign * stepHz);
});

$("raw-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const raw = rawInput.value.trim().toUpperCase();
  if (!/^[A-Z0-9+\-]{2,40};?$/.test(raw)) {
    flash("Nur CAT-Zeichen: Buchstaben, Ziffern, + und -.");
    return;
  }
  flash("");
  rawInput.value = "";
  const cmd = raw.endsWith(";") ? raw : `${raw};`;
  link.command(cmd, { expectReply: true, timeout: 400 }).catch((err) => {
    if (err.message === "Keine Antwort") logLine("rx", t("(keine Antwort, normal bei Set-Befehlen)"));
    else if (err.message !== "Nicht verbunden") logLine("err", err.message);
  });
});

let presetChain = Promise.resolve();

function prepareFt8Radio() {
  const run = presetChain.then(() => applyFt8Preset());
  presetChain = run.catch(() => {});
  return run;
}

function showView(name) {
  if (name !== "audio") audio.abort();
  if (name !== "jtty") jtty.abort();
  $("radio-view").hidden = name !== "radio";
  $("ft8-view").hidden = name !== "ft8";
  $("jtty-view").hidden = name !== "jtty";
  $("rtty-view").hidden = name !== "rtty";
  $("wspr-view").hidden = name !== "wspr";
  $("cw-view").hidden = name !== "cw";
  $("eq-view").hidden = name !== "eq";
  $("audio-view").hidden = name !== "audio";
  $("view-radio").setAttribute("aria-pressed", String(name === "radio"));
  $("view-ft8").setAttribute("aria-pressed", String(name === "ft8"));
  $("view-jtty").setAttribute("aria-pressed", String(name === "jtty"));
  $("view-rtty").setAttribute("aria-pressed", String(name === "rtty"));
  $("view-wspr").setAttribute("aria-pressed", String(name === "wspr"));
  $("view-cw").setAttribute("aria-pressed", String(name === "cw"));
  $("view-eq").setAttribute("aria-pressed", String(name === "eq"));
  $("view-audio").setAttribute("aria-pressed", String(name === "audio"));
  if (name === "ft8") ft8.loadPreset?.();
  if (name === "jtty") jtty.loadPreset?.();
  if (name === "rtty") rtty.loadPreset?.();
  if (name === "wspr") wspr.loadPreset?.();
  if (name === "cw") cw.loadPreset?.();
  if (name === "eq") eq.load();
  if (name === "audio") audio.load();
}

$("view-radio").addEventListener("click", () => showView("radio"));
$("view-ft8").addEventListener("click", () => showView("ft8"));
$("view-jtty").addEventListener("click", () => showView("jtty"));
$("view-rtty").addEventListener("click", () => showView("rtty"));
$("view-wspr").addEventListener("click", () => showView("wspr"));
$("view-cw").addEventListener("click", () => showView("cw"));
$("view-eq").addEventListener("click", () => showView("eq"));
$("view-audio").addEventListener("click", () => showView("audio"));

async function applyRttyPreset() {
  if (!link.connected) {
    flash("Zuerst das Funkgerät verbinden.");
    return null;
  }
  const hold = ft8Hold;
  ft8Hold = true;
  const steps = [
    ["MD08;", "DATA-LSB"],
    ["EX0621;", "Menü 062 OTHERS"],
    ["EX0701;", "Menü 070 REAR"],
    ["EX0722;", "Menü 072 USB"],
    ["EX06600;", "Menü 066 Filter unten aus"],
    ["EX06800;", "Menü 068 Filter oben aus"],
    ["NA00;", "Filter breit"],
    ["SH017;", "Bandbreite 3000 Hz"],
  ];
  const failed = [];
  try {
    for (const [cmd, label] of steps) {
      try {
        await link.command(cmd, { expectReply: false, timeout: 250, silent: true });
      } catch (err) {
        if (err?.message === "Befehl abgelehnt") failed.push(label);
        else throw err;
      }
    }
    state.mode = "8";
    renderModes();
    return failed;
  } finally {
    ft8Hold = hold;
  }
}

async function applyCwPreset(opts = {}) {
  if (!link.connected) {
    flash("Zuerst das Funkgerät verbinden.");
    return null;
  }
  const reverse = !!opts.reverse;
  const wpm = Math.max(4, Math.min(60, Math.round(Number(opts.wpm) || 20)));
  const pitchHz = Math.max(300, Math.min(1050, Math.round((Number(opts.pitch) || 700) / 10) * 10));
  const kp = String((pitchHz - 300) / 10).padStart(2, "0");
  const ks = String(wpm).padStart(3, "0");
  const hold = ft8Hold;
  ft8Hold = true;
  const steps = [
    [reverse ? "MD07;" : "MD03;", reverse ? "CW-R" : "CW"],
    ["KR1;", "Keyer"],
    [`KS${ks};`, "Tempo"],
    [`KP${kp};`, "Tonhöhe"],
  ];
  const failed = [];
  try {
    for (const [cmd, label] of steps) {
      try {
        await link.command(cmd, { expectReply: false, timeout: 250, silent: true });
      } catch (err) {
        if (err?.message === "Befehl abgelehnt") failed.push(label);
        else throw err;
      }
    }
    state.mode = reverse ? "7" : "3";
    renderModes();
    return failed;
  } finally {
    ft8Hold = hold;
  }
}

function prepareCwRadio(opts) {
  const run = presetChain.then(() => applyCwPreset(opts));
  presetChain = run.catch(() => {});
  return run;
}

function prepareRttyRadio() {
  const run = presetChain.then(() => applyRttyPreset());
  presetChain = run.catch(() => {});
  return run;
}

async function applyFt8Preset() {
  if (!link.connected) {
    flash("Zuerst das Funkgerät verbinden.");
    return null;
  }
  const hold = ft8Hold;
  ft8Hold = true;
  const steps = [
    ["MD0C;", "DATA-USB"],
    ["EX0621;", "Menü 062 OTHERS"],
    ["EX0701;", "Menü 070 REAR"],
    ["EX0722;", "Menü 072 USB"],
    ["EX06600;", "Menü 066 Filter unten aus"],
    ["EX06800;", "Menü 068 Filter oben aus"],
    ["NA00;", "Filter breit"],
    ["SH017;", "Bandbreite 3000 Hz"],
  ];
  const failed = [];
  try {
    for (const [cmd, label] of steps) {
      try {
        await link.command(cmd, { expectReply: false, timeout: 250, silent: true });
      } catch (err) {
        if (err?.message === "Befehl abgelehnt") failed.push(label);
        else throw err;
      }
    }
    state.mode = "C";
    renderModes();
    return failed;
  } finally {
    ft8Hold = hold;
  }
}

voice = mountVoice($("voice"), {
  prepareRadio: prepareFt8Radio,
  connected: () => link.connected,
  setTx,
});

jtty = mountJtty({
  setTx,
  setHold(on) { ft8Hold = on; },
  connected: () => link.connected,
  txWanted: () => desiredTx,
  frequency: () => state.hz,
  setFrequency(hz) {
    if (!link.connected) {
      flash("Zuerst das Funkgerät verbinden.");
      return;
    }
    tune("FA", hz);
  },
  prepareRadio: prepareFt8Radio,
  tuneBeforeTx: autoTuneBeforeTx,
  cancelTune,
});

ft8 = mountFt8({
  setTx,
  setFt8Hold(on) { ft8Hold = on; },
  ft8Hold: () => ft8Hold,
  connected: () => link.connected,
  onAir: () => state.onAir,
  frequency: () => state.hz,
  setFrequency(hz) {
    if (!link.connected) {
      flash("Zuerst das Funkgerät verbinden.");
      return;
    }
    tune("FA", hz);
  },
  prepareRadio: prepareFt8Radio,
  flash,
  txWanted: () => desiredTx,
  needsTune,
  tuneBeforeTx: autoTuneBeforeTx,
  cancelTune,
});

rtty = mountRtty({
  setTx,
  setHold(on) { ft8Hold = on; },
  connected: () => link.connected,
  txWanted: () => desiredTx,
  setFrequency(hz) {
    if (!link.connected) {
      flash("Zuerst das Funkgerät verbinden.");
      return;
    }
    tune("FA", hz);
  },
  prepareRadio: prepareRttyRadio,
  tuneBeforeTx: autoTuneBeforeTx,
  cancelTune,
});

wspr = mountWspr({
  setTx,
  setHold(on) { ft8Hold = on; },
  connected: () => link.connected,
  txWanted: () => desiredTx,
  setFrequency(hz) {
    if (!link.connected) {
      flash("Zuerst das Funkgerät verbinden.");
      return;
    }
    tune("FA", hz);
  },
  prepareRadio: prepareFt8Radio,
  tuneBeforeTx: autoTuneBeforeTx,
  cancelTune,
});

eq = mountEq({
  command: (cmd, opts) => link.command(cmd, opts),
  connected: () => link.connected,
  mode: () => state.mode,
  onAir: () => state.onAir,
  flash,
});

audio = mountAudio({
  command: (cmd, opts) => link.command(cmd, opts),
  connected: () => link.connected,
  mode: () => state.mode,
  onAir: () => state.onAir,
  txWanted: () => desiredTx,
  tuneBeforeTx: autoTuneBeforeTx,
});

cw = mountCw({
  setHold(on) { ft8Hold = on; },
  connected: () => link.connected,
  txWanted: () => desiredTx,
  setFrequency(hz) {
    if (!link.connected) {
      flash("Zuerst das Funkgerät verbinden.");
      return;
    }
    tune("FA", hz);
  },
  prepareRadio: prepareCwRadio,
  tuneBeforeTx: autoTuneBeforeTx,
  cancelTune,
  cat(cmd) {
    return link.command(cmd, { expectReply: false, timeout: 400, silent: true });
  },
  unkey() { setTx(false); },
});

onLang(() => {
  renderTx();
  paintMeta();
  tickClock();
});
install();
