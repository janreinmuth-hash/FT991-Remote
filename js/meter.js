import { S_STOPS } from "./cat.js";
import { lang, onLang, t } from "./i18n.js?v=bars";

/** S1 sitzt links, S9 vor der blauen Zone, +20/+40/+60 verteilt bis zum Ende. */
const VISUAL = [0, 0.08, 0.15, 0.21, 0.28, 0.34, 0.41, 0.47, 0.53, 0.58, 0.68, 0.76, 0.88, 1];
const DBM = [-127, -121, -115, -109, -103, -97, -91, -85, -79, -73, -63, -53, -33, -13];
const S9 = VISUAL[9];

/** Rohwert 0–255 liegt linear auf der Skala; die Wattzahlen sitzen an denselben Stellen wie früher. */
const PO_MARKS = [[0, 0], [0.16, 10], [0.42, 50], [0.72, 100], [1, 150]];

const faces = [];
let signal = 0;
let txRaw = 0;
let onAir = false;

function interpolate(value, table) {
  const level = Math.max(0, Math.min(255, Number(value) || 0));
  for (let i = 1; i < S_STOPS.length; i += 1) {
    const raw0 = S_STOPS[i - 1][0];
    const raw1 = S_STOPS[i][0];
    if (level <= raw1) {
      const span = raw1 - raw0 || 1;
      const t = (level - raw0) / span;
      return table[i - 1] + (table[i] - table[i - 1]) * t;
    }
  }
  return table[table.length - 1];
}

export function signalFraction(value) {
  return interpolate(value, VISUAL);
}

export function formatDbm(value) {
  return interpolate(value, DBM).toFixed(1);
}

function sName(value) {
  const level = Math.max(0, Math.min(255, Number(value) || 0));
  let name = S_STOPS[0][1];
  for (const [stop, label] of S_STOPS) {
    if (level + 0.001 < stop) break;
    name = label;
  }
  return name;
}

function wattsOf(raw) {
  const fraction = Math.max(0, Math.min(255, Number(raw) || 0)) / 255;
  for (let i = 1; i < PO_MARKS.length; i += 1) {
    const [from, watts0] = PO_MARKS[i - 1];
    const [to, watts1] = PO_MARKS[i];
    if (fraction <= to) {
      const span = to - from || 1;
      return watts0 + (watts1 - watts0) * ((fraction - from) / span);
    }
  }
  return 150;
}

function dbmText(value) {
  const raw = formatDbm(value);
  const shown = lang() === "en" ? raw : raw.replace(".", ",");
  return `${shown} dBm`;
}

function node(tag, className, parent) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  parent?.append(element);
  return element;
}

function buildScale(parent, ticks) {
  parent.replaceChildren();
  for (const tick of ticks) {
    const mark = node("span", "tick" + (tick.label ? " major" : "") + (tick.over ? " over" : ""), parent);
    mark.style.left = `${tick.at * 100}%`;
    if (!tick.label) continue;
    const label = node("span", "", mark);
    label.textContent = tick.label;
    if (tick.at < 0.04) label.className = "edge start";
    else if (tick.at > 0.96) label.className = "edge end";
  }
}

function sTicks() {
  const labeled = new Map([
    [1, "1"],
    [3, "3"],
    [5, "5"],
    [7, "7"],
    [9, "9"],
    [11, "+20"],
    [12, "+40"],
    [13, "+60 dB"],
  ]);
  return VISUAL.map((at, index) => ({
    at,
    label: labeled.get(index) || "",
    over: at > S9,
  }));
}

function poTicks() {
  const labeled = new Map(PO_MARKS.map(([at, watts]) => [at, String(watts)]));
  const extra = [0.08, 0.29, 0.57, 0.86];
  const marks = PO_MARKS.map(([at]) => at).concat(extra);
  return marks
    .sort((a, b) => a - b)
    .map((at) => ({ at, label: labeled.get(at) || "", over: false }));
}

function glide(slot, next) {
  slot.target = Math.max(0, Math.min(1, next));
  if (slot.running) return;
  slot.running = true;
  const step = () => {
    slot.velocity = slot.velocity * 0.72 + (slot.target - slot.current) * 0.12;
    slot.current += slot.velocity;
    slot.apply(slot.current);
    if (Math.abs(slot.target - slot.current) < 0.0015 && Math.abs(slot.velocity) < 0.0003) {
      slot.current = slot.target;
      slot.velocity = 0;
      slot.apply(slot.current);
      slot.running = false;
      return;
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function place(mask, tip, fraction) {
  const percent = `${Math.max(0, Math.min(1, fraction)) * 100}%`;
  mask.style.left = percent;
  tip.style.left = percent;
}

function refresh() {
  for (const face of faces) face.render();
}

export function selectedMeterCommand() {
  return "RM5;";
}

export function selectedMeterKey() {
  return "5";
}

export function cycleMeterScale() {}

export function pushMeter(partial) {
  if (partial.signal != null) signal = partial.signal;
  if (partial.meter != null) txRaw = partial.meter;
  if (partial.onAir != null) onAir = partial.onAir;
  refresh();
}

export function createAnalogMeter(host) {
  host.querySelector("svg")?.remove();
  host.querySelector(".bars")?.remove();

  const root = node("div", "bars");
  root.setAttribute("role", "img");
  const readout = host.querySelector(".meter-readout");
  if (readout) host.insertBefore(root, readout);
  else host.append(root);

  const sMeter = node("div", "hm", root);
  const sHead = node("div", "hm-head", sMeter);
  node("span", "hm-name", sHead).textContent = "S";
  const sValue = node("span", "hm-val", sHead);
  const sUnit = node("span", "hm-unit", sHead);
  const sScale = node("div", "hm-scale", sMeter);
  const sTrack = node("div", "hm-track", sMeter);
  const sInk = node("div", "hm-ink s", sTrack);
  const sMask = node("div", "hm-mask", sTrack);
  const sTip = node("div", "hm-tip", sTrack);
  sInk.style.setProperty("--s9", `${S9 * 100}%`);
  buildScale(sScale, sTicks());

  const poMeter = node("div", "hm po", root);
  const poHead = node("div", "hm-head", poMeter);
  const poName = node("span", "hm-name", poHead);
  poName.textContent = "PO";
  const poValue = node("span", "hm-val", poHead);
  const poScale = node("div", "hm-scale", poMeter);
  const poTrack = node("div", "hm-track", poMeter);
  node("div", "hm-ink po", poTrack);
  const poMask = node("div", "hm-mask", poTrack);
  const poTip = node("div", "hm-tip", poTrack);
  buildScale(poScale, poTicks());

  const sSlot = { current: 0, target: 0, velocity: 0, running: false, apply: (value) => place(sMask, sTip, value) };
  const poSlot = { current: 0, target: 0, velocity: 0, running: false, apply: (value) => place(poMask, poTip, value) };

  function render() {
    root.setAttribute("aria-label", `${t("S-Meter")}, ${t("Sendeleistung")}`);
    poName.textContent = "PO";
    sValue.textContent = sName(signal);
    sUnit.textContent = dbmText(signal);
    poMeter.classList.toggle("live", onAir);
    poValue.textContent = onAir ? `${Math.round(wattsOf(txRaw))} W` : "0 W";
    glide(sSlot, signalFraction(signal));
    glide(poSlot, onAir ? Math.max(0, Math.min(255, txRaw)) / 255 : 0);
  }

  faces.push({ render });
  render();
  return { set: pushMeter };
}

onLang(refresh);
