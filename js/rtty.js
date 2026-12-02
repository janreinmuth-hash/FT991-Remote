import { t, text } from "./i18n.js?v=jtty";

const RATE = 12000;
const MARK = 2125;
const SPACE = 2295;

const LTRS = [
  "", "E", "\n", "A", " ", "S", "I", "U",
  "\r", "D", "R", "J", "N", "F", "C", "K",
  "T", "Z", "L", "W", "H", "Y", "P", "Q",
  "O", "B", "G", "", "M", "X", "V", "",
];
const FIGS = [
  "", "3", "\n", "-", " ", "\u0007", "8", "7",
  "\r", "$", "4", "'", ",", "!", ":", "(",
  "5", "\"", ")", "2", "#", "6", "0", "1",
  "9", "?", "&", "", ".", "/", ";", "",
];

const DIALS = [
  ["80 m", 3_580_000],
  ["40 m", 7_043_000],
  ["30 m", 10_140_000],
  ["20 m", 14_080_000],
  ["17 m", 18_105_000],
  ["15 m", 21_080_000],
  ["10 m", 28_080_000],
];

const letterCode = new Map();
const figureCode = new Map();
for (let code = 1; code < 32; code += 1) {
  if (code === 27 || code === 31) continue;
  const letter = LTRS[code];
  const figure = FIGS[code];
  if (letter && letter !== "\n" && letter !== "\r" && letter !== " ") letterCode.set(letter, code);
  if (figure && figure !== "\n" && figure !== "\r" && figure !== " " && figure !== "\u0007") figureCode.set(figure, code);
}

function $(id) {
  return document.getElementById(id);
}

function store(key, value) {
  localStorage.setItem(key, value);
}

function normalize(text) {
  return text.toUpperCase()
    .replaceAll("Ä", "AE")
    .replaceAll("Ö", "OE")
    .replaceAll("Ü", "UE")
    .replaceAll("ẞ", "SS")
    .replaceAll("ß", "SS")
    .replaceAll("\r\n", "\n")
    .replaceAll("\r", "\n");
}

function codesFor(text, usos) {
  const codes = [];
  let figs = false;
  const pushShift = (wantFigs) => {
    if (wantFigs && !figs) {
      codes.push(27);
      figs = true;
    } else if (!wantFigs && figs) {
      codes.push(31);
      figs = false;
    }
  };
  for (const ch of normalize(text)) {
    if (ch === "\n") {
      codes.push(8, 2);
      continue;
    }
    if (ch === " ") {
      codes.push(4);
      if (usos) figs = false;
      continue;
    }
    if (letterCode.has(ch)) {
      pushShift(false);
      codes.push(letterCode.get(ch));
      continue;
    }
    if (figureCode.has(ch)) {
      pushShift(true);
      codes.push(figureCode.get(ch));
      continue;
    }
    codes.push(4);
    if (usos) figs = false;
  }
  return codes;
}

export function encodeRtty(text, opts) {
  const rate = opts.rate || RATE;
  const baud = opts.baud || 45.45;
  const bitN = Math.max(1, Math.round(rate / baud));
  const stopN = Math.round(bitN * (baud === 75 ? 1 : 1.5));
  const markHz = opts.mark;
  const spaceHz = opts.space;
  const codes = [];
  if (opts.preamble !== false) {
    for (let i = 0; i < 6; i += 1) codes.push(31);
  }
  codes.push(...codesFor(text, opts.usos !== false));
  if (opts.tail !== false) codes.push(8, 2, 31);
  const samples = new Float32Array(Math.round(rate * 0.08) + codes.length * (bitN * 6 + stopN) + 32);
  let n = 0;
  let phase = 0;
  const write = (mark, length) => {
    const hz = mark ? markHz : spaceHz;
    const step = (2 * Math.PI * hz) / rate;
    const end = Math.min(samples.length, n + length);
    for (; n < end; n += 1) {
      samples[n] = Math.sin(phase) * 0.7;
      phase += step;
    }
  };
  write(true, Math.round(rate * 0.08));
  for (const code of codes) {
    write(false, bitN);
    for (let i = 0; i < 5; i += 1) write(((code >> i) & 1) === 1, bitN);
    write(true, stopN);
  }
  return samples.subarray(0, n);
}

function createDemod(opts) {
  const rate = opts.rate || RATE;
  let baud = opts.baud || 45.45;
  let usos = opts.usos !== false;
  let bitN = Math.max(1, Math.round(rate / baud));
  let stopWait = Math.round(bitN * 0.5 + Math.round(bitN * (baud === 75 ? 1 : 1.5)) * 0.5);
  const tone = (freq) => {
    const step = (2 * Math.PI * freq) / rate;
    return { cos: Math.cos(step), sin: Math.sin(step), re: 1, im: 0, accR: 0, accI: 0 };
  };
  let mark = tone(opts.mark);
  let space = tone(opts.space);
  let phase = "idle";
  let since = 0;
  let data = 0;
  let dataN = 0;
  let figs = false;
  let lastBreak = false;

  function power(node, sample) {
    const re = node.re * node.cos - node.im * node.sin;
    const im = node.re * node.sin + node.im * node.cos;
    node.re = re;
    node.im = im;
    node.accR += 0.02 * (sample * re - node.accR);
    node.accI += 0.02 * (sample * im - node.accI);
    return node.accR * node.accR + node.accI * node.accI;
  }

  function symbol(code) {
    if (code === 31) {
      figs = false;
      return "";
    }
    if (code === 27) {
      figs = true;
      return "";
    }
    if (code === 0) return "";
    if (code === 4) {
      if (usos) figs = false;
      lastBreak = false;
      return " ";
    }
    const ch = (figs ? FIGS : LTRS)[code];
    if (!ch || ch === "\u0007") return "";
    if (ch === "\r") {
      lastBreak = true;
      return "\n";
    }
    if (ch === "\n") {
      if (lastBreak) {
        lastBreak = false;
        return "";
      }
      return "\n";
    }
    lastBreak = false;
    return ch;
  }

  function push(samples) {
    let out = "";
    for (let i = 0; i < samples.length; i += 1) {
      const sample = samples[i];
      const markP = power(mark, sample);
      const spaceP = power(space, sample);
      const isMark = markP >= spaceP;
      const open = Math.max(markP, spaceP) > Math.min(markP, spaceP) * 1.7;
      if (phase === "idle") {
        if (!isMark && open) {
          phase = "start";
          since = 1;
        }
        continue;
      }
      since += 1;
      if (phase === "start") {
        if (since < bitN * 0.5) continue;
        if (isMark || !open) {
          phase = "idle";
          continue;
        }
        phase = "data";
        since = 0;
        data = 0;
        dataN = 0;
        continue;
      }
      if (phase === "data") {
        if (since < bitN) continue;
        if (isMark) data |= 1 << dataN;
        dataN += 1;
        since = 0;
        if (dataN === 5) phase = "stop";
        continue;
      }
      if (since < stopWait) continue;
      phase = "idle";
      since = 0;
      if (isMark) out += symbol(data);
    }
    return out;
  }

  return {
    push,
    retune(next) {
      baud = next.baud || baud;
      usos = next.usos !== false;
      bitN = Math.max(1, Math.round(rate / baud));
      stopWait = Math.round(bitN * 0.5 + Math.round(bitN * (baud === 75 ? 1 : 1.5)) * 0.5);
      mark = tone(next.mark);
      space = tone(next.space);
      phase = "idle";
      figs = false;
    },
  };
}

export function rttyLoopback(text) {
  const pcm = encodeRtty(text, {
    mark: MARK,
    space: SPACE,
    baud: 45.45,
    usos: true,
    rate: RATE,
  });
  return createDemod({
    mark: MARK,
    space: SPACE,
    baud: 45.45,
    usos: true,
    rate: RATE,
  }).push(pcm);
}

function resample(input, fromRate, toRate) {
  if (fromRate === toRate) return input;
  const outLen = Math.max(1, Math.round((input.length * toRate) / fromRate));
  const out = new Float32Array(outLen);
  const scale = fromRate / toRate;
  const last = input.length - 1;
  for (let i = 0; i < outLen; i += 1) {
    const pos = i * scale;
    const i0 = Math.min(last, Math.floor(pos));
    const i1 = Math.min(last, i0 + 1);
    const frac = pos - i0;
    out[i] = input[i0] * (1 - frac) + input[i1] * frac;
  }
  return out;
}

export function mountRtty(hooks) {
  const canvas = $("rtty-water");
  const paint = canvas.getContext("2d");
  const logEl = $("rtty-log");
  const rxButton = $("rtty-rx");
  const sendButton = $("rtty-send");
  const stopButton = $("rtty-stop");
  const inSelect = $("rtty-in");
  const outSelect = $("rtty-out");
  const level = $("rtty-level");
  let rxOn = false;
  let stream = null;
  let captureCtx = null;
  let playCtx = null;
  let playSink = "";
  let sinkMode = "";
  let sinkEl = null;
  let streamDest = null;
  let keeper = null;
  let toldDefault = false;
  let confirmed = false;
  let sending = false;
  let txGen = 0;
  let source = null;
  let demod = null;
  let runMark = MARK;
  let runSpace = SPACE;
  let runBaud = 45.45;

  paint.fillStyle = "#02102e";
  paint.fillRect(0, 0, canvas.width, canvas.height);

  const savedBaud = localStorage.getItem("rtty-baud");
  if (savedBaud) $("rtty-baud").value = savedBaud;
  $("rtty-rev").checked = localStorage.getItem("rtty-rev") === "1";
  if (localStorage.getItem("rtty-usos") === "0") $("rtty-usos").checked = false;
  const savedGain = localStorage.getItem("rtty-gain");
  if (savedGain) {
    $("rtty-gain").value = savedGain;
    $("rtty-gain-value").textContent = `${savedGain} %`;
  }

  const check = rttyLoopback("RYRY CQ 123");
  if (!check.includes("RYRY CQ 123")) {
    text($("rtty-rx-status"), "Selbsttest fehlgeschlagen: {detail}", { detail: check || "(leer)" });
  }

  function tones() {
    return $("rtty-rev").checked
      ? { mark: SPACE, space: MARK }
      : { mark: MARK, space: SPACE };
  }

  function baud() {
    const value = Number($("rtty-baud").value);
    return value === 50 || value === 75 ? value : 45.45;
  }

  function usos() {
    return $("rtty-usos").checked;
  }

  function showRx(key, vars) {
    text($("rtty-rx-status"), key, vars);
  }

  function showTx(key, vars) {
    text($("rtty-tx-status"), key, vars);
  }

  function append(text, kind) {
    if (!text) return;
    const last = logEl.lastElementChild;
    const node = last?.dataset.kind === kind ? last : document.createElement("span");
    if (node !== last) {
      node.dataset.kind = kind;
      node.className = kind;
      logEl.append(node);
    }
    node.textContent += text;
    if (logEl.textContent.length > 8000) logEl.textContent = logEl.textContent.slice(-6000);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function drawWater(samples) {
    const n = 256;
    const start = Math.max(0, samples.length - n);
    const bins = Math.ceil((3000 * n) / RATE);
    const shot = paint.getImageData(0, 0, canvas.width, canvas.height - 1);
    const row = paint.createImageData(canvas.width, 1);
    let peak = 1e-6;
    const mag = new Float32Array(bins);
    for (let k = 0; k < bins; k += 1) {
      let re = 0;
      let im = 0;
      const w = (2 * Math.PI * k) / n;
      for (let i = 0; i < n; i += 1) {
        const x = samples[start + i] || 0;
        re += x * Math.cos(w * i);
        im -= x * Math.sin(w * i);
      }
      mag[k] = Math.hypot(re, im);
      if (mag[k] > peak) peak = mag[k];
    }
    const { mark, space } = tones();
    for (let x = 0; x < canvas.width; x += 1) {
      const hz = (x / canvas.width) * 3000;
      const k = Math.min(bins - 1, Math.round((hz * n) / RATE));
      const t = Math.max(0, Math.min(1, mag[k] / peak));
      const lift = t * t;
      const near = Math.abs(hz - mark) < 18 || Math.abs(hz - space) < 18;
      row.data[x * 4] = near ? 212 : Math.round(lift * 180);
      row.data[x * 4 + 1] = near ? 168 : Math.round(16 + lift * 230);
      row.data[x * 4 + 2] = near ? 74 : Math.round(46 + lift * 200);
      row.data[x * 4 + 3] = 255;
    }
    paint.putImageData(shot, 0, 1);
    paint.putImageData(row, 0, 0);
  }

  function retune() {
    const next = tones();
    runMark = next.mark;
    runSpace = next.space;
    runBaud = baud();
    demod?.retune({ mark: runMark, space: runSpace, baud: runBaud, usos: usos() });
  }

  async function loadDevices() {
    const probe = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      video: false,
    });
    probe.getTracks().forEach((track) => track.stop());
    const devices = await navigator.mediaDevices.enumerateDevices();
    fill(inSelect, devices.filter((device) => device.kind === "audioinput"), "rtty-in", "Eingang");
    fill(outSelect, devices.filter((device) => device.kind === "audiooutput"), "rtty-out", "Ausgang");
  }

  function fill(select, devices, key, fallback) {
    const saved = localStorage.getItem(key) || "";
    select.replaceChildren();
    devices.forEach((device, index) => {
      const option = document.createElement("option");
      option.value = device.deviceId;
      if (device.label) option.textContent = device.label;
      else text(option, `${fallback} {n}`, { n: index + 1 });
      select.append(option);
    });
    if (!devices.length) return;
    const preferred = devices.find((device) => device.deviceId === saved)
      || devices.find((device) => /codec|yaesu|usb audio|ft-?991/i.test(device.label))
      || devices[0];
    select.value = preferred.deviceId;
  }

  function onSamples(block) {
    if (!rxOn) return;
    let sum = 0;
    for (let i = 0; i < block.length; i += 1) sum += block[i] * block[i];
    level.style.width = `${Math.max(2, Math.min(100, Math.sqrt(sum / block.length) * 280))}%`;
    if (!demod || runBaud !== baud() || runMark !== tones().mark) retune();
    if (!demod) {
      demod = createDemod({ mark: runMark, space: runSpace, baud: runBaud, usos: usos(), rate: RATE });
    }
    append(demod.push(block), "rx");
    drawWater(block);
  }

  async function startRx() {
    if (rxOn) {
      stopRx();
      return;
    }
    if (!inSelect.value) {
      showRx("Zuerst die Audiogeräte laden und den USB-Eingang des FT-991 wählen.");
      return;
    }
    const preset = hooks.txWanted() ? null : await loadPreset(false);
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: { exact: inSelect.value },
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
        video: false,
      });
      captureCtx = new AudioContext();
      await captureCtx.audioWorklet.addModule(new URL("./ft8-worklet.js", import.meta.url));
      const node = new AudioWorkletNode(captureCtx, "ft8-capture");
      node.port.onmessage = (event) => onSamples(event.data);
      captureCtx.createMediaStreamSource(stream).connect(node);
      retune();
      demod = createDemod({ mark: runMark, space: runSpace, baud: runBaud, usos: usos(), rate: RATE });
      rxOn = true;
      text(rxButton, "Empfang stoppen");
      showRx(Array.isArray(preset)
        ? "Empfang läuft. Preset: DATA-LSB, 062 OTHERS, 070 REAR, 072 USB."
        : "Empfang läuft. Das Preset wartet auf die CAT-Verbindung.");
    } catch (err) {
      stopRx();
      showRx(err?.message || "Audioeingang ließ sich nicht öffnen.");
    }
  }

  function stopRx() {
    rxOn = false;
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    captureCtx?.close().catch(() => {});
    captureCtx = null;
    demod = null;
    text(rxButton, "Empfang starten");
    level.style.width = "0";
    showRx("Empfang aus.");
  }

  function releaseElement() {
    if (sinkEl) {
      sinkEl.pause();
      sinkEl.srcObject = null;
      sinkEl.remove();
      sinkEl = null;
    }
    streamDest = null;
  }

  function playTarget() {
    return streamDest || playCtx.destination;
  }

  async function routeElement(id) {
    if (!streamDest || streamDest.context !== playCtx) streamDest = playCtx.createMediaStreamDestination();
    if (!sinkEl) {
      sinkEl = document.createElement("audio");
      sinkEl.autoplay = true;
      sinkEl.setAttribute("playsinline", "");
      document.body.appendChild(sinkEl);
    }
    if (sinkEl.srcObject !== streamDest.stream) sinkEl.srcObject = streamDest.stream;
    await sinkEl.setSinkId(id);
    await sinkEl.play();
  }

  async function chooseSink(id) {
    if (typeof playCtx.setSinkId === "function") {
      try {
        await playCtx.setSinkId(id);
        releaseElement();
        return "context";
      } catch {
        /* Audioelement oder Windows-Standard. */
      }
    }
    if (typeof HTMLAudioElement !== "undefined" && typeof HTMLAudioElement.prototype.setSinkId === "function") {
      try {
        await routeElement(id);
        return "element";
      } catch {
        releaseElement();
      }
    }
    releaseElement();
    return "default";
  }

  function stopKeeper() {
    try {
      keeper?.stop();
    } catch {
      /* schon zu Ende */
    }
    keeper = null;
  }

  async function ensureOutput() {
    const id = outSelect.value;
    if (!id) throw new Error("Kein USB-Audioausgang. Den FT-991 anstecken und die Audiogeräte neu laden.");
    if (!playCtx || playCtx.state === "closed") {
      try {
        playCtx = new AudioContext({ sampleRate: 48000 });
      } catch {
        playCtx = new AudioContext();
      }
      playSink = "";
      sinkMode = "";
      stopKeeper();
      releaseElement();
    }
    if (playCtx.state !== "running") await playCtx.resume();
    if (playSink !== id || !sinkMode) {
      const next = await chooseSink(id);
      if (next !== sinkMode) stopKeeper();
      playSink = id;
      sinkMode = next;
    }
    if (sinkMode === "element" && sinkEl?.paused) await sinkEl.play();
    if (!keeper) {
      const osc = playCtx.createOscillator();
      const silent = playCtx.createGain();
      silent.gain.value = 0;
      osc.connect(silent);
      silent.connect(playTarget());
      osc.start();
      keeper = osc;
    }
    if (sinkMode === "default" && !toldDefault) {
      toldDefault = true;
      const name = outSelect.selectedOptions[0]?.textContent || "USB Audio CODEC";
      showTx("Der Browser kann „{name}“ nicht direkt wählen. In Windows dieses Gerät als Standard-Wiedergabe setzen, sonst kommt der Ton aus den Lautsprechern.", { name });
    }
  }

  function stopSource() {
    try {
      source?.stop();
    } catch {
      /* schon zu Ende */
    }
    source = null;
  }

  async function loadPreset(announce = true) {
    if (hooks.txWanted()) return null;
    if (!hooks.connected()) {
      if (announce) showTx("RTTY-Preset wartet auf die CAT-Verbindung.");
      return null;
    }
    try {
      const failed = await hooks.prepareRadio();
      if (announce && failed == null) showTx("Zuerst das Funkgerät verbinden. Das Preset wartet.");
      else if (announce && failed?.length) showTx("Nicht übernommen: {list}.", { list: failed.map((item) => t(item)).join(", ") });
      else if (announce) showTx("DATA-LSB, 062 OTHERS, 070 REAR und 072 USB sind gesetzt.");
      return failed;
    } catch (err) {
      if (announce) showTx(err?.message || "Das Funkgerät hat den RTTY-Weg nicht übernommen.");
      return null;
    }
  }

  async function sendText(text) {
    if (sending) return;
    const clean = normalize(text).trim();
    if (!clean) {
      showTx("Zuerst einen Text eintragen.");
      return;
    }
    if (!hooks.connected()) {
      showTx("Zuerst das Funkgerät verbinden. Es wurde nicht gesendet.");
      return;
    }
    if (!outSelect.value) {
      showTx("Zuerst die Audiogeräte laden und den USB-Ausgang des FT-991 wählen.");
      return;
    }
    sending = true;
    const gen = ++txGen;
    sendButton.hidden = true;
    stopButton.hidden = false;
    try {
      await ensureOutput();
    } catch (err) {
      sending = false;
      sendButton.hidden = false;
      stopButton.hidden = true;
      showTx(err?.message || "Audioausgang nicht bereit. Es wurde nicht gesendet.");
      return;
    }
    if (!confirmed) {
      const name = outSelect.selectedOptions[0]?.textContent || "USB-Ausgang";
      const question = t("RTTY sendet den Text einmal und gibt den Ton über „{name}“ aus. Das Funkgerät wird auf DATA-LSB gestellt. Nur mit Zulassung, Antenne und freier Frequenz. Jetzt senden?", { name });
      if (!window.confirm(question)) {
        sending = false;
        sendButton.hidden = false;
        stopButton.hidden = true;
        return;
      }
      confirmed = true;
    }
    if (gen !== txGen) return;
    hooks.setHold(true);
    let failed = [];
    try {
      failed = await hooks.prepareRadio();
    } catch (err) {
      hooks.setHold(false);
      sending = false;
      sendButton.hidden = false;
      stopButton.hidden = true;
      showTx(err?.message || "Das Funkgerät hat den Datenweg nicht übernommen.");
      return;
    }
    if (failed == null || gen !== txGen) {
      hooks.setHold(false);
      sending = false;
      sendButton.hidden = false;
      stopButton.hidden = true;
      if (failed == null) showTx("CAT ist getrennt. Der Sender wurde nicht getastet.");
      return;
    }
    showTx("Tuner vor dem Senden. Das Gerät gibt ein Trägersignal aus.");
    const tuned = await hooks.tuneBeforeTx?.();
    if (tuned === false || gen !== txGen) {
      hooks.setHold(false);
      hooks.setTx(false);
      sending = false;
      sendButton.hidden = false;
      stopButton.hidden = true;
      if (tuned === false) showTx("Tuner abgebrochen. Es wurde nicht gesendet.");
      return;
    }
    const pair = tones();
    const pcm = encodeRtty(clean, {
      mark: pair.mark,
      space: pair.space,
      baud: baud(),
      usos: usos(),
      rate: RATE,
    });
    const played = resample(pcm, RATE, playCtx.sampleRate);
    const buffer = playCtx.createBuffer(1, played.length, playCtx.sampleRate);
    buffer.getChannelData(0).set(played);
    const gain = playCtx.createGain();
    gain.gain.value = Math.max(0.01, Math.min(1, Number($("rtty-gain").value) / 100));
    gain.connect(playTarget());
    source = playCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    hooks.setTx(true);
    const lead = 0.35;
    source.start(playCtx.currentTime + lead);
    append(`\n${clean}\n`, "tx");
    showTx(failed.length ? "Nicht übernommen: {list}. Der Text geht trotzdem hinaus." : "RTTY wird gesendet.", failed.length ? { list: failed.map((item) => t(item)).join(", ") } : undefined);
    await new Promise((resolve) => {
      source.onended = resolve;
    });
    if (gen !== txGen) return;
    await new Promise((resolve) => { setTimeout(resolve, 220); });
    if (gen !== txGen) return;
    hooks.setTx(false);
    hooks.setHold(false);
    sending = false;
    source = null;
    sendButton.hidden = false;
    stopButton.hidden = true;
    showTx("Senden aus.");
  }

  function abort() {
    const was = sending;
    txGen += 1;
    hooks.cancelTune?.();
    stopSource();
    if (was) {
      hooks.setTx(false);
      hooks.setHold(false);
      sending = false;
      sendButton.hidden = false;
      stopButton.hidden = true;
      showTx("Senden aus.");
    }
  }

  DIALS.forEach(([label, markHz]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", () => {
      const audio = tones().mark;
      hooks.setFrequency(markHz + audio);
    });
    $("rtty-dials").append(button);
  });

  $("rtty-devices").addEventListener("click", () => {
    loadDevices().catch((err) => showRx(err?.message || "Audiogeräte nicht verfügbar."));
  });
  rxButton.addEventListener("click", () => { startRx(); });
  $("rtty-prepare").addEventListener("click", () => { loadPreset().catch(() => {}); });
  $("rtty-tx").addEventListener("submit", (event) => {
    event.preventDefault();
    sendText($("rtty-text").value);
  });
  stopButton.addEventListener("click", () => abort());
  $("rtty-ry").addEventListener("click", () => {
    $("rtty-text").value = "RYRYRYRYRYRYRYRY";
    $("rtty-text").focus();
  });
  $("rtty-cq").addEventListener("click", () => {
    $("rtty-text").value = "CQ CQ CQ DE ";
    $("rtty-text").focus();
  });
  $("rtty-gain").addEventListener("input", () => {
    $("rtty-gain-value").textContent = `${$("rtty-gain").value} %`;
    store("rtty-gain", $("rtty-gain").value);
  });
  $("rtty-baud").addEventListener("change", () => {
    store("rtty-baud", $("rtty-baud").value);
    retune();
  });
  $("rtty-rev").addEventListener("change", () => {
    store("rtty-rev", $("rtty-rev").checked ? "1" : "0");
    retune();
  });
  $("rtty-usos").addEventListener("change", () => {
    store("rtty-usos", $("rtty-usos").checked ? "1" : "0");
    retune();
  });
  inSelect.addEventListener("change", () => store("rtty-in", inSelect.value));
  outSelect.addEventListener("change", () => {
    store("rtty-out", outSelect.value);
    playSink = "";
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) abort();
  });

  return { abort, loadPreset: () => loadPreset() };
}
