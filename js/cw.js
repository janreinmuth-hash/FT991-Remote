import { t, text } from "./i18n.js?v=jtty";

const RATE = 12000;
const MORSE = {
  A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....",
  I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.", O: "---", P: ".--.",
  Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-",
  Y: "-.--", Z: "--..",
  1: ".----", 2: "..---", 3: "...--", 4: "....-", 5: ".....",
  6: "-....", 7: "--...", 8: "---..", 9: "----.", 0: "-----",
  "/": "-..-.", "?": "..--..", ".": ".-.-.-", ",": "--..--",   "=": "-...-", "+": ".-.-.",
};
MORSE["<KN>"] = "-.--.";
MORSE["<SK>"] = "...-.-";

const FROM = {};
Object.entries(MORSE).forEach(([ch, code]) => {
  if (code.includes("<")) return;
  if (!FROM[code]) FROM[code] = ch;
});
FROM["-.--."] = "<KN>";
FROM["...-.-"] = "<SK>";

const DIALS = [
  ["160 m", 1_830_000],
  ["80 m", 3_560_000],
  ["40 m", 7_030_000],
  ["30 m", 10_116_000],
  ["20 m", 14_060_000],
  ["17 m", 18_086_000],
  ["15 m", 21_060_000],
  ["12 m", 24_906_000],
  ["10 m", 28_060_000],
  ["6 m", 50_090_000],
  ["2 m", 144_050_000],
];

function $(id) {
  return document.getElementById(id);
}

export function cleanCw(text) {
  return String(text || "")
    .toUpperCase()
    .replace(/Ä/g, "AE")
    .replace(/Ö/g, "OE")
    .replace(/Ü/g, "UE")
    .replace(/ß/g, "SS")
    .replace(/[^A-Z0-9 /?.,=+]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function elements(text) {
  const words = cleanCw(text).split(" ").filter(Boolean);
  const out = [];
  words.forEach((word, wi) => {
    if (wi) out.push({ on: false, dits: 7 });
    [...word].forEach((ch, ci) => {
      const code = MORSE[ch];
      if (!code) return;
      if (ci) out.push({ on: false, dits: 3 });
      [...code].forEach((sym, si) => {
        if (si) out.push({ on: false, dits: 1 });
        out.push({ on: true, dits: sym === "-" ? 3 : 1 });
      });
    });
  });
  return out;
}

function ditSamples(wpm, rate = RATE) {
  return Math.max(8, Math.round((rate * 1.2) / wpm));
}

export function synthesizeCw(text, wpm, hz, rate = RATE) {
  const dit = ditSamples(wpm, rate);
  const pattern = elements(text);
  let total = Math.round(rate * 0.05);
  pattern.forEach((el) => { total += el.dits * dit; });
  total += dit * 8;
  const out = new Float32Array(total);
  const step = (2 * Math.PI * hz) / rate;
  const ramp = Math.max(2, Math.round(rate * 0.003));
  let at = Math.round(rate * 0.05);
  let phase = 0;
  pattern.forEach((el) => {
    const n = el.dits * dit;
    if (el.on) {
      for (let i = 0; i < n; i += 1) {
        let gain = 0.65;
        if (i < ramp) gain *= i / ramp;
        else if (i > n - ramp) gain *= Math.max(0, (n - i) / ramp);
        out[at + i] = Math.sin(phase) * gain;
        phase += step;
      }
    }
    at += n;
  });
  return out;
}

function goertzel(samples, start, length, hz, rate) {
  const w = (2 * Math.PI * hz) / rate;
  const coeff = 2 * Math.cos(w);
  let s0 = 0;
  let s1 = 0;
  let s2 = 0;
  const end = Math.min(samples.length, start + length);
  for (let i = start; i < end; i += 1) {
    s0 = (samples[i] || 0) + coeff * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  return s1 * s1 + s2 * s2 - coeff * s1 * s2;
}

function lookup(symbols) {
  if (!symbols) return "";
  return FROM[symbols] || "·";
}

export function decodeCw(samples, { hz = 700, wpm = 20, rate = RATE } = {}) {
  const dit = ditSamples(wpm, rate);
  const hop = Math.max(8, Math.round(dit / 10));
  const win = hop * 3;
  const powers = [];
  for (let i = 0; i + win <= samples.length; i += hop) powers.push(goertzel(samples, i, win, hz, rate));
  let peak = 0;
  for (let i = 0; i < powers.length; i += 1) if (powers[i] > peak) peak = powers[i];
  if (peak <= 0) return "";
  const thr = peak * 0.28;
  const runs = [];
  let on = powers[0] > thr;
  let count = 1;
  for (let i = 1; i < powers.length; i += 1) {
    const mark = powers[i] > thr;
    if (mark === on) count += 1;
    else {
      runs.push({ on, samples: count * hop });
      on = mark;
      count = 1;
    }
  }
  runs.push({ on, samples: count * hop });
  let symbols = "";
  let text = "";
  runs.forEach((run) => {
    const units = run.samples / dit;
    if (run.on) {
      if (units < 0.45) return;
      symbols += units < 2 ? "." : "-";
      return;
    }
    if (units < 2) return;
    if (symbols) {
      text += lookup(symbols);
      symbols = "";
    }
    if (units >= 5) text += " ";
  });
  if (symbols) text += lookup(symbols);
  return text.replace(/\s+/g, " ").trim();
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function wpmFromDit(dit) {
  return Math.max(5, Math.min(40, Math.round((RATE * 1.2) / dit)));
}

function cluster(values) {
  if (values.length < 3) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const lo = sorted[Math.floor((sorted.length - 1) * 0.2)];
  const hi = sorted[Math.ceil((sorted.length - 1) * 0.8)];
  return { lo, hi, median: median(sorted), bimodal: hi > lo * 1.8 };
}

function ditEstimate(marks, gaps) {
  const tones = cluster(marks);
  if (!tones) return null;
  if (tones.bimodal) {
    const split = tones.lo * 2.1;
    const shorts = marks.filter((v) => v <= split);
    const longs = marks.filter((v) => v > split);
    const fromShort = median(shorts);
    const fromLong = longs.length ? median(longs) / 3 : fromShort;
    if (fromLong > fromShort * 0.6 && fromLong < fromShort * 1.6) return (fromShort + fromLong) / 2;
    return fromShort;
  }
  const spaces = cluster(gaps);
  if (spaces?.bimodal) {
    const split = spaces.lo * 2.1;
    return median(gaps.filter((v) => v <= split));
  }
  if (!spaces) return null;
  if (spaces.median > tones.median * 2) return tones.median;
  if (tones.median > spaces.median * 2) return spaces.median;
  return tones.median / 3;
}

export function cwCodecTest() {
  const back = decodeCw(synthesizeCw("CQ 599", 20, 700), { hz: 700, wpm: 20 });
  if (back !== "CQ 599") return back || "(leer)";
  const fast = trackWpm("CQ CQ 599", 28, 15);
  if (fast < 24 || fast > 32) return `Tempo ${fast}`;
  const slow = trackWpm("CQ CQ 599", 12, 24);
  if (slow < 9 || slow > 16) return `Tempo ${slow}`;
  return "";
}

function trackWpm(text, signalWpm, startWpm) {
  const audio = synthesizeCw(text, signalWpm, 700);
  const dec = createDecoder({ hz: 700, wpm: startWpm });
  const hop = 2400;
  for (let i = 0; i < audio.length; i += hop) dec.push(audio.subarray(i, Math.min(audio.length, i + hop)));
  dec.push(new Float32Array(RATE));
  return dec.speed() || 0;
}

function createDecoder(opts) {
  const minDit = ditSamples(40);
  const maxDit = ditSamples(5);
  let hz = opts.hz;
  let dit = ditSamples(opts.wpm);
  let pending = new Float32Array(0);
  let on = false;
  let run = 0;
  let noise = 0;
  let armed = false;
  let shown = null;
  let pendingWpm = 0;
  let repeat = 0;
  const marks = [];
  const gaps = [];
  const marksOfChar = [];
  const hop = 48;
  const win = 144;

  function retune(next) {
    if (next.hz) hz = next.hz;
    if (next.lock && next.wpm) {
      dit = ditSamples(next.wpm);
      marks.length = 0;
      gaps.length = 0;
      marksOfChar.length = 0;
      shown = null;
      pendingWpm = 0;
      repeat = 0;
    }
  }

  function remember(list, samples) {
    if (samples < minDit * 0.45 || samples > maxDit * 3.4) return;
    list.push(samples);
    if (list.length > 18) list.shift();
  }

  function noteSpeed() {
    const estimate = ditEstimate(marks, gaps);
    if (!estimate) return;
    const ratio = estimate / dit;
    const step = ratio > 1.25 || ratio < 0.8 ? 0.55 : 0.18;
    dit = Math.max(minDit, Math.min(maxDit, dit * (1 - step) + estimate * step));
    if (marks.length < 6) return;
    if (!cluster(marks)?.bimodal && gaps.length < 2) return;
    const value = wpmFromDit(dit);
    if (value === pendingWpm) repeat += 1;
    else {
      pendingWpm = value;
      repeat = 1;
    }
    if (repeat >= 2) shown = value;
  }

  function finishCharacter(gapSamples) {
    if (!marksOfChar.length) return "";
    const symbols = marksOfChar.map((n) => (n / dit < 2 ? "." : "-")).join("");
    marksOfChar.length = 0;
    let out = lookup(symbols);
    if (gapSamples / dit >= 5) out += " ";
    return out;
  }

  function push(block) {
    const joined = new Float32Array(pending.length + block.length);
    joined.set(pending);
    joined.set(block, pending.length);
    let text = "";
    let at = 0;
    while (at + win <= joined.length) {
      const power = goertzel(joined, at, win, hz, RATE);
      if (!armed) {
        noise = power;
        armed = true;
      } else if (!on) {
        noise = noise * 0.96 + power * 0.04;
      }
      const mark = on ? power > Math.max(noise * 2.2, 1e-8) : power > Math.max(noise * 5, 1e-7);
      if (mark === on) run += hop;
      else {
        text += close(on, run);
        on = mark;
        run = hop;
      }
      if (!on && marksOfChar.length && run > dit * 6) {
        text += finishCharacter(run);
        run = 0;
      }
      at += hop;
    }
    pending = joined.slice(at);
    return text;
  }

  function close(wasOn, samples) {
    if (samples < hop) return "";
    if (wasOn) {
      if (samples < minDit * 0.45) return "";
      remember(marks, samples);
      marksOfChar.push(samples);
      noteSpeed();
      return "";
    }
    if (samples <= dit * 4.2) remember(gaps, samples);
    noteSpeed();
    if (samples / dit < 2) return "";
    return finishCharacter(samples);
  }

  return {
    push,
    retune,
    speed() { return shown; },
  };
}

function chunksOf(text) {
  const words = text.split(" ");
  const out = [];
  let line = "";
  words.forEach((word) => {
    const piece = word.slice(0, 48);
    const next = line ? `${line} ${piece}` : piece;
    if (next.length > 48 && line) {
      out.push(line);
      line = piece;
    } else line = next;
  });
  if (line) out.push(line);
  return out;
}

function airSeconds(text, wpm) {
  const units = elements(text).reduce((sum, el) => sum + el.dits, 0) + 7;
  return (units * 1.2) / wpm + 0.35;
}

export function mountCw(hooks) {
  const logEl = $("cw-log");
  const rxButton = $("cw-rx");
  const inSelect = $("cw-in");
  const level = $("cw-level");
  let rxOn = false;
  let stream = null;
  let captureCtx = null;
  let confirmed = false;
  let sending = false;
  let txGen = 0;
  let decoder = null;

  const savedWpm = Number(localStorage.getItem("cw-wpm"));
  if (savedWpm >= 5 && savedWpm <= 40) $("cw-wpm").value = String(savedWpm);
  const savedPitch = Number(localStorage.getItem("cw-pitch"));
  if (savedPitch >= 400 && savedPitch <= 1000) $("cw-pitch").value = String(savedPitch);
  $("cw-rev").checked = localStorage.getItem("cw-rev") === "1";

  const codec = cwCodecTest();
  if (codec) text($("cw-rx-status"), "Selbsttest fehlgeschlagen: {detail}", { detail: codec });

  function wpm() {
    return Math.max(5, Math.min(40, Math.round(Number($("cw-wpm").value) || 20)));
  }

  function pitch() {
    const raw = Math.round(Number($("cw-pitch").value) || 700);
    return Math.max(400, Math.min(1000, Math.round(raw / 10) * 10));
  }

  function reverse() {
    return $("cw-rev").checked;
  }

  function showRx(key, vars) { text($("cw-rx-status"), key, vars); }
  function showTx(key, vars) { text($("cw-tx-status"), key, vars); }

  function append(text, kind) {
    if (!text) return;
    logEl.querySelector(".hint")?.remove();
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

  async function loadDevices() {
    const probe = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      video: false,
    });
    probe.getTracks().forEach((track) => track.stop());
    const devices = await navigator.mediaDevices.enumerateDevices();
    const inputs = devices.filter((device) => device.kind === "audioinput");
    const saved = localStorage.getItem("cw-in") || "";
    inSelect.replaceChildren();
    inputs.forEach((device, index) => {
      const option = document.createElement("option");
      option.value = device.deviceId;
      if (device.label) option.textContent = device.label;
      else text(option, "Eingang {n}", { n: index + 1 });
      inSelect.append(option);
    });
    if (!inputs.length) return;
    const preferred = inputs.find((device) => device.deviceId === saved)
      || inputs.find((device) => /codec|yaesu|usb audio|ft-?991/i.test(device.label))
      || inputs[0];
    inSelect.value = preferred.deviceId;
  }

  function onSamples(block) {
    if (!rxOn) return;
    let sum = 0;
    for (let i = 0; i < block.length; i += 1) sum += block[i] * block[i];
    level.style.width = `${Math.max(2, Math.min(100, Math.sqrt(sum / block.length) * 280))}%`;
    if (!decoder) decoder = createDecoder({ hz: pitch(), wpm: wpm() });
    decoder.retune({ hz: pitch() });
    append(decoder.push(block), "rx");
    applyHeardWpm(decoder.speed());
  }

  function applyHeardWpm(value) {
    if (!value || sending) return;
    const box = $("cw-wpm");
    if (document.activeElement === box) return;
    const next = Math.max(5, Math.min(40, Math.round(value)));
    if (next === wpm()) return;
    box.value = String(next);
    localStorage.setItem("cw-wpm", String(next));
    if (($("cw-rx-status").dataset.i18n || "").startsWith("Empfang läuft")) {
      showRx("Empfang läuft. Tempo folgt dem Signal, jetzt {n} WpM.", { n: next });
    }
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
      decoder = createDecoder({ hz: pitch(), wpm: wpm() });
      rxOn = true;
      text(rxButton, "Empfang stoppen");
      if (Array.isArray(preset)) showRx("Empfang läuft. {mode}, Tonhöhe {hz} Hz.", { mode: reverse() ? "CW-R" : "CW", hz: pitch() });
      else showRx("Empfang läuft. Das CW-Preset wartet auf die CAT-Verbindung.");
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
    decoder = null;
    text(rxButton, "Empfang starten");
    level.style.width = "0";
    showRx("Empfang aus.");
  }

  async function loadPreset(announce = true) {
    if (hooks.txWanted()) return null;
    if (!hooks.connected()) {
      if (announce) showTx("CW-Preset wartet auf die CAT-Verbindung.");
      return null;
    }
    try {
      const failed = await hooks.prepareRadio({ reverse: reverse(), wpm: wpm(), pitch: pitch() });
      const mode = reverse() ? "CW-R" : "CW";
      if (announce && failed == null) showTx("Zuerst das Funkgerät verbinden. Das Preset wartet.");
      else if (announce && failed?.length) showTx("Nicht übernommen: {list}.", { list: failed.map((item) => t(item)).join(", ") });
      else if (announce) showTx("{mode}, Keyer ein, {wpm} WpM, Tonhöhe {hz} Hz.", { mode, wpm: wpm(), hz: pitch() });
      return failed;
    } catch (err) {
      if (announce) showTx(err?.message || "Das Funkgerät hat CW nicht übernommen.");
      return null;
    }
  }

  async function cat(cmd) {
    await hooks.cat(cmd);
  }

  async function unkey() {
    try { await cat("BI0;"); } catch { /* schon aus */ }
    try { await hooks.unkey?.(); } catch { /* schon aus */ }
  }

  function sleep(ms, gen) {
    return new Promise((resolve) => {
      let done = false;
      const finish = (value) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        clearInterval(watch);
        resolve(value);
      };
      const timer = setTimeout(() => finish(gen === txGen), ms);
      const watch = setInterval(() => {
        if (gen !== txGen) finish(false);
      }, 80);
    });
  }

  async function sendText(raw) {
    const text = cleanCw(raw);
    if (!text) {
      showTx("Nichts zu senden. Der Text darf Buchstaben, Ziffern und . , ? / = + enthalten.");
      return;
    }
    if (!hooks.connected()) {
      showTx("Zuerst das Funkgerät verbinden. Es wurde nicht gesendet.");
      return;
    }
    if (!confirmed) {
      const mode = reverse() ? "CW-R" : "CW";
      const question = t("CW sendet „{text}“ mit {wpm} WpM im Modus {mode}. Break-in tastet das Funkgerät. Der Tuner gibt vorher einen Träger aus. Nur mit Zulassung, Antenne und freier Frequenz. Jetzt senden?", { text: text.slice(0, 80), wpm: wpm(), mode });
      if (!window.confirm(question)) return;
      confirmed = true;
    }
    if (sending) return;
    sending = true;
    const gen = ++txGen;
    hooks.setHold(true);
    $("cw-send").hidden = true;
    $("cw-stop").hidden = false;
    try {
      const failed = await hooks.prepareRadio({ reverse: reverse(), wpm: wpm(), pitch: pitch() });
      if (gen !== txGen) return;
      if (failed == null) {
        showTx("CAT ist getrennt. Der Sender wurde nicht getastet.");
        return;
      }
      const tuned = await hooks.tuneBeforeTx?.();
      if (gen !== txGen || tuned === false) {
        showTx("Tuner abgebrochen. Es wurde nicht gesendet.");
        return;
      }
      await cat("BI1;");
      if (gen !== txGen) return;
      const parts = chunksOf(text);
      append(`\n${text}\n`, "tx");
      for (let i = 0; i < parts.length; i += 1) {
        if (gen !== txGen) return;
        showTx("CW {i}/{n}, {wpm} WpM.", { i: i + 1, n: parts.length, wpm: wpm() });
        await cat(`KM1${parts[i]};`);
        if (gen !== txGen) return;
        await cat("KY1;");
        const keep = await sleep(airSeconds(parts[i], wpm()) * 1000, gen);
        if (!keep) return;
      }
      showTx("CW-Meldung ist durch. Break-in ist wieder aus.");
    } catch (err) {
      showTx(err?.message || "Senden fehlgeschlagen. Der Sender wurde nicht weiter getastet.");
    } finally {
      await unkey();
      sending = false;
      hooks.setHold(false);
      $("cw-send").hidden = false;
      $("cw-stop").hidden = true;
    }
  }

  function abort() {
    if (!sending && txGen === 0) return;
    txGen += 1;
    sending = false;
    unkey();
    hooks.setHold(false);
    $("cw-send").hidden = false;
    $("cw-stop").hidden = true;
    showTx("Senden aus. Escape bricht ab.");
  }

  DIALS.forEach(([label, hz]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", () => hooks.setFrequency(hz));
    $("cw-dials").append(button);
  });

  $("cw-devices").addEventListener("click", () => {
    loadDevices().catch((err) => showRx(err?.message || "Audiogeräte ließen sich nicht laden."));
  });
  rxButton.addEventListener("click", () => { startRx(); });
  $("cw-prepare").addEventListener("click", () => { loadPreset(true); });
  $("cw-form").addEventListener("submit", (event) => {
    event.preventDefault();
    sendText($("cw-text").value);
  });
  $("cw-stop").addEventListener("click", () => abort());
  $("cw-cq").addEventListener("click", () => {
    const box = $("cw-text");
    box.value = "CQ CQ CQ DE ";
    box.focus();
  });
  $("cw-wpm").addEventListener("change", () => {
    $("cw-wpm").value = String(wpm());
    localStorage.setItem("cw-wpm", $("cw-wpm").value);
    decoder?.retune({ hz: pitch(), wpm: wpm(), lock: true });
  });
  $("cw-pitch").addEventListener("change", () => {
    $("cw-pitch").value = String(pitch());
    localStorage.setItem("cw-pitch", $("cw-pitch").value);
  });
  $("cw-rev").addEventListener("change", () => localStorage.setItem("cw-rev", reverse() ? "1" : "0"));
  inSelect.addEventListener("change", () => localStorage.setItem("cw-in", inSelect.value));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) abort();
  });

  return { abort, loadPreset: () => loadPreset(true) };
}
