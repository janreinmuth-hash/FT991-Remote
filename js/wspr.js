import { t, text } from "./i18n.js?v=jtty";

const RATE = 12000;
const NSPS = 8192;
const DF = RATE / NSPS;
const HOP = 4096;
const POLY0 = 0xF2D05351;
const POLY1 = 0xE4613C47;
const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ ";
const LOC_ALPHABET = "ABCDEFGHIJKLMNOPQR";
const SYNC = [
  1,1,0,0,0,0,0,0,1,0,0,0,1,1,1,0,0,0,1,0,0,1,0,1,1,1,1,0,0,0,0,0,
  0,0,1,0,0,1,0,1,0,0,0,0,0,0,1,0,1,1,0,0,1,1,0,1,0,0,0,1,1,0,1,0,
  0,0,0,1,1,0,1,0,1,0,1,0,1,0,0,1,0,0,1,0,1,1,0,0,0,1,1,0,1,0,1,0,
  0,0,1,0,0,0,0,0,1,0,0,1,0,0,1,1,1,0,1,1,0,0,1,1,0,1,0,0,0,1,1,1,
  0,0,0,0,0,1,0,1,0,0,1,1,0,0,0,0,0,0,0,1,1,0,1,0,1,1,0,0,0,1,1,0,
  0,0,
];
const POWERS = [0, 3, 7, 10, 13, 17, 20, 23, 27, 30, 33, 37, 40, 43, 47, 50];
const DIALS = [
  ["160 m", 1_836_600],
  ["80 m", 3_568_600],
  ["40 m", 7_038_600],
  ["30 m", 10_138_700],
  ["20 m", 14_095_600],
  ["17 m", 18_104_600],
  ["15 m", 21_094_600],
  ["12 m", 24_924_600],
  ["10 m", 28_124_600],
  ["6 m", 50_293_000],
  ["2 m", 144_489_000],
];
const REF_SYMBOLS = "3,3,0,0,2,0,0,2,1,0,2,2,1,1,1,0,2,2,1,2,0,1,2,1,1,3,3,2,2,0,0,0,0,2,3,2,0,3,2,3,2,2,0,0,2,0,1,2,1,3,0,0,3,3,0,3,0,0,2,1,3,0,3,0,2,0,0,3,3,0,3,2,3,0,1,0,1,0,2,3,2,0,3,0,1,1,0,2,0,1,3,2,3,0,1,2,2,2,3,2,2,0,2,2,1,0,2,1,0,2,1,1,1,2,3,3,0,2,1,1,2,1,2,0,2,1,3,1,2,2,0,2,0,3,0,3,2,0,1,1,2,2,2,2,2,2,2,3,3,0,3,2,3,3,2,2,0,1,3,2,2,2";

const CHANNEL_OF = (() => {
  const map = [];
  for (let i = 0; i < 256; i += 1) {
    let x = i;
    let y = 0;
    for (let k = 0; k < 8; k += 1) {
      y = (y << 1) | (x & 1);
      x >>= 1;
    }
    if (y < 162) map.push(y);
  }
  return map;
})();

function $(id) {
  return document.getElementById(id);
}

function parity(value) {
  let v = value >>> 0;
  v ^= v >>> 16;
  v ^= v >>> 8;
  v ^= v >>> 4;
  v &= 0xf;
  return (0x6996 >>> v) & 1;
}

function normalizeCall(call) {
  let text = call.trim().toUpperCase();
  if (!/^[A-Z0-9]{3,6}$/.test(text)) return null;
  if (!/\d/.test(text[2])) {
    if (!/\d/.test(text[1])) return null;
    text = ` ${text}`;
  }
  if (text.length > 6) return null;
  return text.padEnd(6, " ");
}

function packWord(call, grid, dbm) {
  const normalized = normalizeCall(call);
  if (!normalized || !/^[A-R]{2}\d{2}$/.test(grid) || !POWERS.includes(dbm)) return null;
  const cs = [...normalized].map((ch) => ALPHABET.indexOf(ch));
  if (cs.some((value) => value < 0) || cs[1] >= 36 || cs[2] > 9 || cs[3] < 10 || cs[4] < 10 || cs[5] < 10) return null;
  let nCall = cs[0];
  nCall = 36 * nCall + cs[1];
  nCall = 10 * nCall + cs[2];
  nCall = 27 * nCall + (cs[3] - 10);
  nCall = 27 * nCall + (cs[4] - 10);
  nCall = 27 * nCall + (cs[5] - 10);
  const loc = [LOC_ALPHABET.indexOf(grid[0]), LOC_ALPHABET.indexOf(grid[1]), ALPHABET.indexOf(grid[2]), ALPHABET.indexOf(grid[3])];
  if (loc.some((value) => value < 0)) return null;
  const nLoc = (179 - 10 * loc[0] - loc[2]) * 180 + 10 * loc[1] + loc[3];
  const corr = [0, -1, 1, 0, -1, 2, 1, 0, -1, 1];
  const nDbm = dbm + corr[dbm % 10] + 64;
  return nCall * 2 ** 22 + nLoc * 128 + nDbm;
}

export function wsprSymbols(call, grid, dbm) {
  const word = packWord(call, grid.toUpperCase(), dbm);
  if (word == null) return null;
  let shifted = BigInt(word) << 31n;
  let reg = 0;
  const conv = new Array(162);
  for (let i = 0; i < 81; i += 1) {
    const bit = Number((shifted >> BigInt(80 - i)) & 1n);
    reg = ((reg << 1) | bit) >>> 0;
    conv[2 * i] = parity(reg & POLY0);
    conv[2 * i + 1] = parity(reg & POLY1);
  }
  const interleaved = new Array(162);
  CHANNEL_OF.forEach((channel, index) => {
    interleaved[channel] = conv[index];
  });
  return SYNC.map((bit, index) => bit + 2 * interleaved[index]);
}

function unpackWord(word) {
  const nDbm = Number(word & 127n);
  const nLoc = Number((word >> 7n) & 32767n);
  let nCall = word >> 22n;
  const dbm = nDbm - 64;
  if (dbm < 0 || dbm > 60) return null;
  const rest = 179 - Math.floor(nLoc / 180);
  const tail = nLoc % 180;
  const loc0 = Math.floor(rest / 10);
  const loc2 = rest % 10;
  const loc1 = Math.floor(tail / 10);
  const loc3 = tail % 10;
  if (loc0 < 0 || loc0 > 17 || loc1 < 0 || loc1 > 17) return null;
  const grid = `${LOC_ALPHABET[loc0]}${LOC_ALPHABET[loc1]}${loc2}${loc3}`;
  const chars = [];
  const c5 = Number(nCall % 27n); nCall /= 27n;
  const c4 = Number(nCall % 27n); nCall /= 27n;
  const c3 = Number(nCall % 27n); nCall /= 27n;
  const c2 = Number(nCall % 10n); nCall /= 10n;
  const c1 = Number(nCall % 36n); nCall /= 36n;
  const c0 = Number(nCall);
  const letter = (value) => (value >= 0 && value < 26 ? String.fromCharCode(65 + value) : "");
  const mixed = (value) => {
    if (value === 36) return " ";
    if (value >= 0 && value < 10) return String(value);
    if (value >= 10 && value < 36) return String.fromCharCode(65 + value - 10);
    return "";
  };
  chars.push(mixed(c0), mixed(c1), String(c2), letter(c3), letter(c4), letter(c5));
  if (chars.some((ch) => ch === "")) return null;
  const call = chars.join("").trim();
  if (!/^[A-Z0-9]{3,6}$/.test(call)) return null;
  return { call, grid, dbm };
}

function decodeBits(llr) {
  let paths = [{ reg: 0, metric: 0, bits: [] }];
  for (let i = 0; i < 81; i += 1) {
    const next = [];
    const choices = i >= 50 ? [0] : [0, 1];
    for (const path of paths) {
      for (const bit of choices) {
        const reg = ((path.reg << 1) | bit) >>> 0;
        const p0 = parity(reg & POLY0);
        const p1 = parity(reg & POLY1);
        const metric = path.metric
          + (p0 === 0 ? llr[2 * i] : -llr[2 * i])
          + (p1 === 0 ? llr[2 * i + 1] : -llr[2 * i + 1]);
        next.push({ reg, metric, bits: path.bits, bit });
      }
    }
    next.sort((a, b) => b.metric - a.metric);
    const best = new Map();
    for (const path of next) {
      const known = best.get(path.reg);
      if (!known || path.metric > known.metric) {
        best.set(path.reg, { reg: path.reg, metric: path.metric, bits: path.bits.concat(path.bit) });
      }
    }
    paths = [...best.values()].sort((a, b) => b.metric - a.metric).slice(0, 24);
  }
  const winner = paths[0];
  if (!winner || winner.bits.length < 50) return null;
  let word = 0n;
  for (let i = 0; i < 50; i += 1) word = (word << 1n) | BigInt(winner.bits[i]);
  return unpackWord(word);
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i]; re[i] = re[j]; re[j] = tr;
      const ti = im[i]; im[i] = im[j]; im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len;
    const wlenRe = Math.cos(ang);
    const wlenIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wr = 1;
      let wi = 0;
      const half = len >> 1;
      for (let k = 0; k < half; k += 1) {
        const ur = re[i + k];
        const ui = im[i + k];
        const vr = re[i + k + half] * wr - im[i + k + half] * wi;
        const vi = re[i + k + half] * wi + im[i + k + half] * wr;
        re[i + k] = ur + vr;
        im[i + k] = ui + vi;
        re[i + k + half] = ur - vr;
        im[i + k + half] = ui - vi;
        const next = wr * wlenRe - wi * wlenIm;
        wi = wr * wlenIm + wi * wlenRe;
        wr = next;
      }
    }
  }
}

function snapAf(hz) {
  const low = Math.ceil(1400 / DF);
  const high = Math.floor((1600 - 3 * DF) / DF);
  const bin = Math.max(low, Math.min(high, Math.round(hz / DF)));
  return bin * DF;
}

export function synthesize(symbols, baseHz) {
  const out = new Float32Array(symbols.length * NSPS);
  const base = snapAf(baseHz);
  let phase = 0;
  for (let s = 0; s < symbols.length; s += 1) {
    const step = (2 * Math.PI * (base + symbols[s] * DF)) / RATE;
    const at = s * NSPS;
    for (let i = 0; i < NSPS; i += 1) {
      out[at + i] = Math.sin(phase) * 0.7;
      phase += step;
    }
  }
  return out;
}

function decodeSamples(samples) {
  const frames = Math.floor((samples.length - NSPS) / HOP);
  if (frames < 162 * (NSPS / HOP)) return [];
  const bin0 = Math.floor(1400 / DF) - 1;
  const bin1 = Math.ceil(1600 / DF) + 4;
  const width = bin1 - bin0;
  const spec = new Float32Array(frames * width);
  const re = new Float64Array(NSPS);
  const im = new Float64Array(NSPS);
  for (let frame = 0; frame < frames; frame += 1) {
    const start = frame * HOP;
    for (let i = 0; i < NSPS; i += 1) {
      re[i] = samples[start + i] || 0;
      im[i] = 0;
    }
    fft(re, im);
    const row = frame * width;
    for (let bin = bin0; bin < bin1; bin += 1) {
      spec[row + (bin - bin0)] = re[bin] * re[bin] + im[bin] * im[bin];
    }
  }
  const step = NSPS / HOP;
  const first = Math.max(0, Math.floor((RATE * 0.2) / HOP));
  const last = Math.min(frames - 161 * step - 1, Math.floor((RATE * 3) / HOP));
  const found = [];
  for (let base = bin0; base <= bin1 - 4; base += 1) {
    let best = null;
    for (let frame = first; frame <= last; frame += 1) {
      let score = 0;
      let norm = 0;
      for (let s = 0; s < 162; s += 1) {
        const row = (frame + s * step) * width + (base - bin0);
        const sync0 = spec[row] + spec[row + 2];
        const sync1 = spec[row + 1] + spec[row + 3];
        score += SYNC[s] ? sync1 - sync0 : sync0 - sync1;
        norm += sync0 + sync1;
      }
      const quality = norm > 0 ? score / norm : 0;
      if (!best || quality > best.quality) best = { quality, frame, base };
    }
    if (best && best.quality > 0.45) found.push(best);
  }
  found.sort((a, b) => b.quality - a.quality);
  const spots = [];
  for (const hit of found.slice(0, 6)) {
    const channelLlr = new Array(162);
    const hard = new Array(162);
    let tone = 0;
    let rest = 0;
    for (let s = 0; s < 162; s += 1) {
      const row = (hit.frame + s * step) * width + (hit.base - bin0);
      const power = [spec[row], spec[row + 1], spec[row + 2], spec[row + 3]];
      let loud = 0;
      for (let i = 1; i < 4; i += 1) if (power[i] > power[loud]) loud = i;
      hard[s] = loud;
      const data0 = SYNC[s] ? power[1] : power[0];
      const data1 = SYNC[s] ? power[3] : power[2];
      channelLlr[s] = Math.log((data0 + 1e-12) / (data1 + 1e-12));
      tone += power[loud];
      rest += (power[0] + power[1] + power[2] + power[3] - power[loud]) / 3;
    }
    const ordered = CHANNEL_OF.map((channel) => channelLlr[channel]);
    const message = decodeBits(ordered);
    if (!message) continue;
    const again = wsprSymbols(message.call, message.grid, message.dbm);
    if (!again) continue;
    let ham = 0;
    for (let i = 0; i < 162; i += 1) if (again[i] !== hard[i]) ham += 1;
    if (ham > 35) continue;
    const snr = rest > 0 ? Math.round(10 * Math.log10(tone / rest) - 32.3) : 30;
    spots.push({
      call: message.call,
      grid: message.grid,
      dbm: message.dbm,
      hz: Math.round(hit.base * DF),
      dt: (hit.frame * HOP) / RATE - 1,
      snr: Math.max(-35, Math.min(30, snr)),
      ham,
    });
    break;
  }
  return spots;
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

export function wsprCodecTest() {
  const symbols = wsprSymbols("K1ABC", "FN20", 30);
  if (!symbols || symbols.join(",") !== REF_SYMBOLS) return "Symbole";
  const llr = new Array(162);
  CHANNEL_OF.forEach((channel, index) => {
    const data = (symbols[channel] - SYNC[channel]) / 2;
    llr[index] = data === 0 ? 6 : -6;
  });
  const back = decodeBits(llr);
  if (!back || back.call !== "K1ABC" || back.grid !== "FN20" || back.dbm !== 30) return "Dekoder";
  return "";
}

export function mountWspr(hooks) {
  const logEl = $("wspr-log");
  const rxButton = $("wspr-rx");
  const sendButton = $("wspr-send");
  const stopButton = $("wspr-stop");
  const inSelect = $("wspr-in");
  const outSelect = $("wspr-out");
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
  let armed = false;
  let sending = false;
  let txGen = 0;
  let source = null;
  let tunedSlot = 0;
  let builtSlot = 0;
  let built = null;
  const blocks = [];
  let decodedSlot = 0;
  const codec = wsprCodecTest();
  if (codec) text($("wspr-rx-status"), "Selbsttest fehlgeschlagen: {detail}.", { detail: codec });

  const savedCall = localStorage.getItem("wspr-call") || "";
  const savedGrid = localStorage.getItem("wspr-grid") || "";
  if (savedCall) $("wspr-call").value = savedCall;
  if (savedGrid) $("wspr-grid").value = savedGrid.toUpperCase();
  const savedPower = localStorage.getItem("wspr-dbm");
  if (savedPower != null && $("wspr-dbm").querySelector(`option[value="${savedPower}"]`)) {
    $("wspr-dbm").value = savedPower;
  }
  const savedDuty = localStorage.getItem("wspr-duty");
  if (savedDuty) $("wspr-duty").value = savedDuty;
  const savedGain = localStorage.getItem("wspr-gain");
  if (savedGain) {
    $("wspr-gain").value = savedGain;
    $("wspr-gain-value").textContent = `${savedGain} %`;
  }
  let phase = Number(localStorage.getItem("wspr-phase"));
  if (!Number.isInteger(phase) || phase < 0 || phase > 4) {
    phase = Math.floor(Math.random() * 5);
    localStorage.setItem("wspr-phase", String(phase));
  }
  const savedAf = Number(localStorage.getItem("wspr-af"));
  const af0 = Number.isFinite(savedAf) && savedAf >= 1400 && savedAf <= 1600 ? savedAf : snapAf(1400 + Math.random() * 180);
  $("wspr-af").value = snapAf(af0).toFixed(1);
  localStorage.setItem("wspr-af", $("wspr-af").value);

  function showRx(key, vars) { text($("wspr-rx-status"), key, vars); }
  function showTx(key, vars) { text($("wspr-tx-status"), key, vars); }
  function callsign() { return $("wspr-call").value.trim().toUpperCase(); }
  function grid() { return $("wspr-grid").value.trim().toUpperCase(); }
  function dbm() { return Number($("wspr-dbm").value); }
  function af() { return snapAf(Number($("wspr-af").value) || 1500); }
  function duty() { return Number($("wspr-duty").value) || 5; }

  function wantTx(slot) {
    const every = duty();
    const index = Math.floor(slot / 120000);
    if (every === 1) return true;
    if (every === 2) return index % 2 === phase % 2;
    return index % 5 === phase % 5;
  }

  function releaseElement() {
    if (!sinkEl) return;
    sinkEl.pause();
    sinkEl.srcObject = null;
    sinkEl.remove();
    sinkEl = null;
    streamDest = null;
  }

  function playTarget() {
    return streamDest || playCtx.destination;
  }

  async function chooseSink(id) {
    if (typeof playCtx.setSinkId === "function") {
      try {
        await playCtx.setSinkId(id);
        releaseElement();
        return "context";
      } catch { /* weiter */ }
    }
    if (typeof HTMLAudioElement !== "undefined" && typeof HTMLAudioElement.prototype.setSinkId === "function") {
      try {
        streamDest = playCtx.createMediaStreamDestination();
        sinkEl = document.createElement("audio");
        sinkEl.autoplay = true;
        sinkEl.setAttribute("playsinline", "");
        sinkEl.srcObject = streamDest.stream;
        document.body.appendChild(sinkEl);
        await sinkEl.setSinkId(id);
        await sinkEl.play();
        return "element";
      } catch {
        releaseElement();
      }
    }
    releaseElement();
    return "default";
  }

  function stopKeeper() {
    try { keeper?.stop(); } catch { /* zu Ende */ }
    keeper = null;
  }

  async function ensureOutput() {
    const id = outSelect.value;
    if (!id) throw new Error("Kein USB-Audioausgang. Den FT-991 anstecken und die Audiogeräte neu laden.");
    if (!playCtx || playCtx.state === "closed") {
      try { playCtx = new AudioContext({ sampleRate: 48000 }); } catch { playCtx = new AudioContext(); }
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

  async function loadDevices() {
    const probe = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      video: false,
    });
    probe.getTracks().forEach((track) => track.stop());
    const devices = await navigator.mediaDevices.enumerateDevices();
    fill(inSelect, devices.filter((device) => device.kind === "audioinput"), "wspr-in", "Eingang");
    fill(outSelect, devices.filter((device) => device.kind === "audiooutput"), "wspr-out", "Ausgang");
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

  function onSamples(data) {
    if (!rxOn && !armed) return;
    blocks.push({ tEnd: Date.now(), data });
    const keep = Date.now() - 150000;
    while (blocks.length && blocks[0].tEnd < keep) blocks.shift();
  }

  function extract(startMs, seconds) {
    const need = Math.round(seconds * RATE);
    const out = new Float32Array(need);
    for (const block of blocks) {
      const blockStart = block.tEnd - (block.data.length / RATE) * 1000;
      for (let i = 0; i < block.data.length; i += 1) {
        const at = Math.round(((blockStart + (i / RATE) * 1000 - startMs) / 1000) * RATE);
        if (at >= 0 && at < need) out[at] = block.data[i];
      }
    }
    return out;
  }

  function addSpot(slot, spot) {
    logEl.querySelector(".hint")?.remove();
    const row = document.createElement("p");
    row.className = "wspr-spot";
    const utc = new Date(slot).toISOString().slice(11, 16);
    const dt = `${spot.dt >= 0 ? "+" : ""}${spot.dt.toFixed(1)}`;
    row.textContent = `${utc}   ${String(spot.snr).padStart(3)} dB   ${dt} s   ${spot.hz} Hz   ${spot.call}   ${spot.grid}   ${spot.dbm} dBm`;
    logEl.prepend(row);
    while (logEl.querySelectorAll(".wspr-spot").length > 80) logEl.lastElementChild?.remove();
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
      rxOn = true;
      text(rxButton, "Empfang stoppen");
      showRx(Array.isArray(preset)
        ? "Empfang läuft. Preset: DATA-USB, 062 OTHERS, 070 REAR, 072 USB."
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
    text(rxButton, "Empfang starten");
    showRx("Empfang aus.");
  }

  async function loadPreset(announce = true) {
    if (hooks.txWanted()) return null;
    if (!hooks.connected()) {
      if (announce) showTx("WSPR-Preset wartet auf die CAT-Verbindung.");
      return null;
    }
    try {
      const failed = await hooks.prepareRadio();
      if (announce && failed == null) showTx("Zuerst das Funkgerät verbinden. Das Preset wartet.");
      else if (announce && failed?.length) showTx("Nicht übernommen: {list}.", { list: failed.map((item) => t(item)).join(", ") });
      else if (announce) showTx("DATA-USB, 062 OTHERS, 070 REAR und 072 USB sind gesetzt.");
      return failed;
    } catch (err) {
      if (announce) showTx(err?.message || "Das Funkgerät hat den WSPR-Weg nicht übernommen.");
      return null;
    }
  }

  function nextTarget(now = Date.now()) {
    const slot = Math.floor(now / 120000) * 120000;
    let target = slot + 1000;
    if (target - now < 2500) target += 120000;
    return target;
  }

  function stopSource() {
    try { source?.stop(); } catch { /* zu Ende */ }
    source = null;
  }

  async function sendSlot(target) {
    if (sending) return;
    const symbols = wsprSymbols(callsign(), grid(), dbm());
    if (!symbols) {
      showTx("Rufzeichen, Locator oder Leistung passen nicht ins WSPR-Format.");
      return;
    }
    sending = true;
    const gen = ++txGen;
    try {
      await ensureOutput();
      if (gen !== txGen) return;
      const pcm = builtSlot === target - 1000 && built ? built : synthesize(symbols, af());
      built = null;
      const played = resample(pcm, RATE, playCtx.sampleRate);
      const buffer = playCtx.createBuffer(1, played.length, playCtx.sampleRate);
      buffer.getChannelData(0).set(played);
      const gain = playCtx.createGain();
      gain.gain.value = Math.max(0.01, Math.min(1, Number($("wspr-gain").value) / 100));
      gain.connect(playTarget());
      source = playCtx.createBufferSource();
      source.buffer = buffer;
      source.connect(gain);
      const delay = (target - Date.now()) / 1000;
      if (delay < 0.05) {
        showTx("Der Durchgang war schon vorbei. Der nächste passende wird genommen.");
        sending = false;
        return;
      }
      hooks.setTx(true);
      source.start(playCtx.currentTime + delay);
      showTx("WSPR läuft, Ton {hz} Hz, {dbm} dBm.", { hz: af().toFixed(1), dbm: dbm() });
      await new Promise((resolve) => { source.onended = resolve; });
      if (gen !== txGen) return;
      await new Promise((resolve) => { setTimeout(resolve, 250); });
      if (gen !== txGen) return;
      hooks.setTx(false);
      sending = false;
      source = null;
      showTx(armed ? "Senden wartet auf den nächsten eigenen Durchgang." : "Senden aus.");
    } catch (err) {
      if (gen === txGen) {
        hooks.setTx(false);
        sending = false;
        showTx(err?.message || "Senden fehlgeschlagen. Der Sender wurde nicht weiter getastet.");
      }
    }
  }

  async function arm() {
    const symbols = wsprSymbols(callsign(), grid(), dbm());
    if (!symbols) {
      showTx("Nur ein normales Rufzeichen ohne Zusatz, ein Locator aus vier Zeichen und eine WSPR-Leistungsstufe.");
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
    if (!confirmed) {
      const name = outSelect.selectedOptions[0]?.textContent || "USB-Ausgang";
      const question = t("WSPR sendet im gewählten Anteil der Zwei-Minuten-Durchgänge und gibt den Ton über „{name}“ aus. Das Funkgerät wird auf DATA-USB gestellt. Die Leistungsangabe muss zur echten Leistung passen. Nur mit Zulassung, Antenne und freier Frequenz. Jetzt senden?", { name });
      if (!window.confirm(question)) return;
      confirmed = true;
    }
    hooks.setHold(true);
    let failed = [];
    try {
      failed = await hooks.prepareRadio();
    } catch (err) {
      hooks.setHold(false);
      showTx(err?.message || "Das Funkgerät hat den Datenweg nicht übernommen.");
      return;
    }
    if (failed == null) {
      hooks.setHold(false);
      showTx("CAT ist getrennt. Der Sender wurde nicht getastet.");
      return;
    }
    armed = true;
    sendButton.hidden = true;
    stopButton.hidden = false;
    showTx(failed.length ? "Nicht übernommen: {list}. Senden startet trotzdem." : "DATA-USB ist gesetzt. Gesendet wird im nächsten eigenen Durchgang.", failed.length ? { list: failed.map((item) => t(item)).join(", ") } : undefined);
  }

  function abort() {
    const was = armed || sending;
    txGen += 1;
    armed = false;
    sending = false;
    built = null;
    hooks.cancelTune?.();
    stopSource();
    if (was) {
      hooks.setTx(false);
      hooks.setHold(false);
      sendButton.hidden = false;
      stopButton.hidden = true;
      showTx("Senden aus.");
    }
  }

  function tick() {
    const now = Date.now();
    const target = nextTarget(now);
    const remain = Math.max(0, target - now) / 1000;
    const minute = new Date(target - 1000).toISOString().slice(11, 16);
    const sendingSlot = wantTx(target - 1000);
    text($("wspr-clock"), armed
      ? (sendingSlot
        ? "Nächster Durchgang {minute} UTC in {remain} s · dieser Platz: senden"
        : "Nächster Durchgang {minute} UTC in {remain} s · dieser Platz: hören")
      : "Nächster Durchgang {minute} UTC in {remain} s",
    { minute, remain: remain.toFixed(0) });
    if (rxOn) {
      const slot = Math.floor(now / 120000) * 120000;
      if (now - slot > 116000 && decodedSlot !== slot) {
        decodedSlot = slot;
        const audio = extract(slot, 116);
        const spots = decodeSamples(audio);
        if (!spots.length) showRx("Durchgang {utc} UTC ohne Meldung.", { utc: new Date(slot).toISOString().slice(11, 16) });
        spots.forEach((spot) => addSpot(slot, spot));
        if (spots.length) showRx("{n} Meldung im Durchgang {utc} UTC.", { n: spots.length, utc: new Date(slot).toISOString().slice(11, 16) });
      }
    }
    if (!armed || sending) return;
    const slotStart = target - 1000;
    if (!wantTx(slotStart)) return;
    if (tunedSlot !== slotStart && remain < 30 && remain > 18) {
      tunedSlot = slotStart;
      showTx("Tuner vor dem Durchgang. Das Gerät gibt ein Trägersignal aus.");
      hooks.tuneBeforeTx?.().then((ok) => {
        if (!armed) return;
        if (ok === false) showTx("Tuner abgebrochen. Dieser Durchgang bleibt stumm.");
      });
    }
    if (builtSlot !== slotStart && remain < 8 && remain > 4) {
      builtSlot = slotStart;
      const symbols = wsprSymbols(callsign(), grid(), dbm());
      built = symbols ? synthesize(symbols, af()) : null;
    }
    if (remain < 0.9 && remain > 0.25) sendSlot(target);
  }

  DIALS.forEach(([label, hz]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", () => hooks.setFrequency(hz));
    $("wspr-dials").append(button);
  });

  $("wspr-devices").addEventListener("click", () => {
    loadDevices().catch((err) => showRx(err?.message || "Audiogeräte nicht verfügbar."));
  });
  rxButton.addEventListener("click", () => { startRx(); });
  $("wspr-prepare").addEventListener("click", () => { loadPreset().catch(() => {}); });
  $("wspr-form").addEventListener("submit", (event) => {
    event.preventDefault();
    arm();
  });
  stopButton.addEventListener("click", () => abort());
  $("wspr-random").addEventListener("click", () => {
    const low = Math.ceil(1400 / DF);
    const high = Math.floor((1600 - 3 * DF) / DF);
    const bin = low + Math.floor(Math.random() * (high - low));
    $("wspr-af").value = (bin * DF).toFixed(1);
    localStorage.setItem("wspr-af", $("wspr-af").value);
    built = null;
  });
  $("wspr-call").addEventListener("change", () => {
    $("wspr-call").value = callsign();
    localStorage.setItem("wspr-call", $("wspr-call").value);
  });
  $("wspr-grid").addEventListener("change", () => {
    $("wspr-grid").value = grid();
    localStorage.setItem("wspr-grid", $("wspr-grid").value);
  });
  $("wspr-dbm").addEventListener("change", () => localStorage.setItem("wspr-dbm", $("wspr-dbm").value));
  $("wspr-duty").addEventListener("change", () => localStorage.setItem("wspr-duty", $("wspr-duty").value));
  $("wspr-af").addEventListener("change", () => {
    $("wspr-af").value = af().toFixed(1);
    localStorage.setItem("wspr-af", $("wspr-af").value);
    built = null;
  });
  $("wspr-gain").addEventListener("input", () => {
    $("wspr-gain-value").textContent = `${$("wspr-gain").value} %`;
    localStorage.setItem("wspr-gain", $("wspr-gain").value);
  });
  inSelect.addEventListener("change", () => localStorage.setItem("wspr-in", inSelect.value));
  outSelect.addEventListener("change", () => {
    localStorage.setItem("wspr-out", outSelect.value);
    playSink = "";
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) abort();
  });
  setInterval(tick, 250);

  return { abort, loadPreset: () => loadPreset() };
}
