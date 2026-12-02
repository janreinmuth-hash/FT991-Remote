import { t, text } from "./i18n.js?v=jtty";

const RATE = 12000;
const NSPS = 384;
const SYNC = [0, 2, 2, 3, 0, 0, 3, 2, 1, 3, 1, 2, 0];
const FRAME = 59;
const DATA = 46;
const G0 = 0o1167;
const G1 = 0o1545;
const CRC_POLY = 0x80f;
const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ +-./?!\"#$%,&*()_'=[]{}<>|:;";
const CONTROLS = [
  "AGN?", "CALL?", "AGN CALL", "NR?", "AGN NR", "EXCH?", "STATE?",
  "SECTION?", "ZONE?", "GRID?", "RPRT?", "QSL TU", "TU", "QRZ?",
  "QSO B4", "WAIT", "NIL?", "OK?",
];
const SECTIONS = [
  "",
  "AB", "AK", "AL", "AR", "AZ", "BC", "CO", "CT", "DE", "EB",
  "EMA", "ENY", "EPA", "EWA", "GA", "GH", "IA", "ID", "IL", "IN",
  "KS", "KY", "LA", "LAX", "NS", "MB", "MDC", "ME", "MI", "MN",
  "MO", "MS", "MT", "NC", "ND", "NE", "NFL", "NH", "NL", "NLI",
  "NM", "NNJ", "NNY", "TER", "NTX", "NV", "OH", "OK", "ONE", "ONN",
  "ONS", "OR", "ORG", "PAC", "PR", "QC", "RI", "SB", "SC", "SCV",
  "SD", "SDG", "SF", "SFL", "SJV", "SK", "SNJ", "STX", "SV", "TN",
  "UT", "VA", "VI", "VT", "WCF", "WI", "WMA", "WNY", "WPA", "WTX",
  "WV", "WWA", "WY", "DX", "PE", "NB",
];
const A1 = " 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const A2 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const A3 = "0123456789";
const A4 = " ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const NTOKENS = 2063592;
const MAX22 = 4194304;
/** Wählfrequenzen USB, Vorschlag WSJT-X 3.2 vom 24. September 2026. */
const DIALS = [
  ["160 m", 1_838_000],
  ["80 m", 3_575_000],
  ["40 m", 7_090_000],
  ["30 m", 10_140_000],
  ["20 m", 14_090_000],
  ["17 m", 18_100_000],
  ["15 m", 21_090_000],
  ["12 m", 24_920_000],
  ["10 m", 28_090_000],
  ["6 m", 50_160_000],
  ["2 m", 144_160_000],
];
const MACROS = [
  ["F1", "CQ %M CQ"],
  ["F2", "%H %E"],
  ["F3", "TU %M CQ"],
  ["F4", "%M"],
  ["F5", "%H TU"],
  ["F6", "%H AGN?"],
  ["F7", "NR?"],
  ["F8", "TU NOW %M"],
];

const $ = (id) => document.getElementById(id);

function parity(value) {
  let bits = value;
  let bit = 0;
  while (bits > 0) {
    if (bits & 1) bit ^= 1;
    bits >>>= 1;
  }
  return bit;
}

function erf(x) {
  if (typeof Math.erf === "function") return Math.erf(x);
  const sign = x < 0 ? -1 : 1;
  const a = Math.abs(x);
  const p = 1 / (1 + 0.3275911 * a);
  const y = 1 - (((((1.061405429 * p - 1.453152027) * p) + 1.421413741) * p - 0.284496736) * p + 0.254829592) * p * Math.exp(-a * a);
  return sign * y;
}

function crc12(bits, nbits) {
  let reg = 0;
  for (let i = nbits - 1; i >= 0; i -= 1) {
    const bit = Number((bits >> BigInt(i)) & 1n);
    reg ^= bit << 11;
    reg = (reg & 0x800) ? ((reg << 1) ^ CRC_POLY) : (reg << 1);
    reg &= 0xfff;
  }
  return reg;
}

function infoWord(payload) {
  return (payload << 12n) | BigInt(crc12(payload, 34));
}

function dataTones(payload) {
  const info = infoWord(payload);
  let state = 0;
  for (let index = 38; index <= 46; index += 1) {
    const bit = Number((info >> BigInt(46 - index)) & 1n);
    state = ((state << 1) | bit) & 511;
  }
  const tones = new Uint8Array(DATA);
  for (let step = 0; step < DATA; step += 1) {
    const bit = Number((info >> BigInt(45 - step)) & 1n);
    const reg = ((state << 1) | bit) & 1023;
    const b0 = parity(reg & G0);
    const b1 = parity(reg & G1);
    tones[step] = (2 * b0) + (b0 ^ b1);
    state = reg & 511;
  }
  return tones;
}

function frameTones(payload) {
  const tones = new Uint8Array(FRAME);
  tones.set(SYNC);
  tones.set(dataTones(payload), SYNC.length);
  return tones;
}

function decodeEnergies(energy) {
  const prev = new Float64Array(512);
  const curr = new Float64Array(512);
  const trace = Array.from({ length: DATA }, () => new Uint8Array(512));
  const toneOf = Array.from({ length: 512 }, () => [0, 0]);
  for (let state = 0; state < 512; state += 1) {
    for (let dropped = 0; dropped < 2; dropped += 1) {
      const reg = state | (dropped << 9);
      const b0 = parity(reg & G0);
      const b1 = parity(reg & G1);
      toneOf[state][dropped] = (2 * b0) + (b0 ^ b1);
    }
  }
  for (let iter = 0; iter < 2; iter += 1) {
    for (let step = 0; step < DATA; step += 1) {
      curr.fill(-1e300);
      const row = energy[step];
      for (let state = 0; state < 512; state += 1) {
        let pred = state >> 1;
        const m0 = prev[pred] + row[toneOf[state][0]];
        pred |= 256;
        const m1 = prev[pred] + row[toneOf[state][1]];
        if (m0 > m1) {
          curr[state] = m0;
          trace[step][state] = 0;
        } else {
          curr[state] = m1;
          trace[step][state] = 1;
        }
      }
      prev.set(curr);
    }
  }
  const closed = [];
  for (let state = 0; state < 512; state += 1) {
    let cursor = state;
    const bits = new Uint8Array(DATA);
    for (let step = DATA - 1; step >= 0; step -= 1) {
      bits[step] = cursor & 1;
      let pred = cursor >> 1;
      if (trace[step][cursor]) pred |= 256;
      cursor = pred;
    }
    if (cursor !== state) continue;
    closed.push({ metric: prev[state], bits });
  }
  closed.sort((a, b) => b.metric - a.metric);
  for (let index = 0; index < Math.min(8, closed.length); index += 1) {
    const { bits } = closed[index];
    if (bits[32] !== 0) continue;
    let reg = 0;
    for (let i = 0; i < DATA; i += 1) {
      reg ^= bits[i] << 11;
      reg = (reg & 0x800) ? ((reg << 1) ^ CRC_POLY) : (reg << 1);
      reg &= 0xfff;
    }
    if (reg !== 0) continue;
    let payload = 0n;
    for (let i = 0; i < 34; i += 1) payload = (payload << 1n) | BigInt(bits[i]);
    if (payload === 0n) continue;
    return payload;
  }
  return null;
}

function renderWave(tones, f0) {
  const nsym = tones.length;
  const bt = 2;
  const twopi = 2 * Math.PI;
  const pulseC = Math.PI * Math.sqrt(2 / Math.LN2);
  const pulse = new Float64Array(3 * NSPS);
  for (let i = 0; i < pulse.length; i += 1) {
    const tt = ((i + 1) - 1.5 * NSPS) / NSPS;
    pulse[i] = 0.5 * (erf(pulseC * bt * (tt + 0.5)) - erf(pulseC * bt * (tt - 0.5)));
  }
  const dphi = new Float64Array((nsym + 2) * NSPS);
  const peak = twopi / NSPS;
  for (let j = 0; j < nsym; j += 1) {
    const ib = j * NSPS;
    for (let i = 0; i < pulse.length; i += 1) dphi[ib + i] += peak * pulse[i] * tones[j];
  }
  for (let i = 0; i < 2 * NSPS; i += 1) {
    dphi[i] += peak * tones[0] * pulse[NSPS + i];
    dphi[nsym * NSPS + i] += peak * tones[nsym - 1] * pulse[i];
  }
  const carrier = twopi * f0 / RATE;
  for (let i = 0; i < dphi.length; i += 1) dphi[i] += carrier;
  const nwave = nsym * NSPS;
  const wave = new Float32Array(nwave);
  let phi = 0;
  for (let k = 0; k < nwave; k += 1) {
    wave[k] = Math.sin(phi);
    phi += dphi[NSPS + k];
    phi %= twopi;
    if (phi < 0) phi += twopi;
  }
  const nramp = Math.round(NSPS / 8);
  for (let i = 0; i < nramp; i += 1) {
    const angle = (twopi * i) / (2 * nramp);
    wave[i] *= (1 - Math.cos(angle)) / 2;
    wave[nwave - nramp + i] *= (1 + Math.cos(angle)) / 2;
  }
  return wave;
}

function pack28(call) {
  const n = call.length;
  if (n < 3 || n > 6 || call.includes("/") || call[0] === "Q") return null;
  let area = 0;
  if (n > 1 && call[1] >= "0" && call[1] <= "9") area = 1;
  if (n > 2 && call[2] >= "0" && call[2] <= "9") area = 2;
  if (!area || area === n - 1) return null;
  if (!/[A-Z]/.test(call[0]) && !/[A-Z]/.test(call[1] || "")) return null;
  for (let i = area + 1; i < n; i += 1) {
    if (call[i] < "A" || call[i] > "Z") return null;
  }
  const c6 = area === 1 ? ` ${call}`.padEnd(6, " ").slice(0, 6) : call.padEnd(6, " ").slice(0, 6);
  const i1 = A1.indexOf(c6[0]);
  const i2 = A2.indexOf(c6[1]);
  const i3 = A3.indexOf(c6[2]);
  const i4 = A4.indexOf(c6[3]);
  const i5 = A4.indexOf(c6[4]);
  const i6 = A4.indexOf(c6[5]);
  if ([i1, i2, i3, i4, i5, i6].some((item) => item < 0)) return null;
  let value = i1;
  value = value * 36 + i2;
  value = value * 10 + i3;
  value = value * 27 + i4;
  value = value * 27 + i5;
  value = value * 27 + i6;
  return (value + NTOKENS + MAX22) & 0xfffffff;
}

function unpack28(n28) {
  if (n28 < NTOKENS + MAX22) return null;
  let n = n28 - NTOKENS - MAX22;
  const c = Array(6);
  c[5] = A4[n % 27]; n = Math.floor(n / 27);
  c[4] = A4[n % 27]; n = Math.floor(n / 27);
  c[3] = A4[n % 27]; n = Math.floor(n / 27);
  c[2] = A3[n % 10]; n = Math.floor(n / 10);
  c[1] = A2[n % 36]; n = Math.floor(n / 36);
  if (n >= 37) return null;
  c[0] = A1[n];
  const start = c[0] === " " ? 1 : 0;
  let end = 6;
  while (end > start && c[end - 1] === " ") end -= 1;
  const call = c.slice(start, end).join("");
  if (!call || call.includes(" ") || pack28(call) !== n28) return null;
  return call;
}

function isStandardCall(call) {
  const n28 = pack28(call);
  return n28 != null && unpack28(n28) === call;
}

function gridIndex(grid) {
  if (!/^[A-R][A-R][0-9][0-9]$/.test(grid)) return -1;
  const a = grid.charCodeAt(0) - 65;
  const b = grid.charCodeAt(1) - 65;
  const c = grid.charCodeAt(2) - 48;
  const d = grid.charCodeAt(3) - 48;
  return ((a * 18 + b) * 10 + c) * 10 + d;
}

function indexToGrid(index) {
  let n = index;
  const d = n % 10; n = Math.floor(n / 10);
  const c = n % 10; n = Math.floor(n / 10);
  const b = n % 18;
  const a = Math.floor(n / 18);
  return String.fromCharCode(65 + a, 65 + b, 48 + c, 48 + d);
}

function finishStruct(body, family) {
  return 4n * (8n * body + BigInt(family)) + 2n;
}

function payloadOf(atom, eom) {
  let n32 = 0n;
  if (atom.kind === "text") {
    let top = 0n;
    for (const ch of atom.text) top = 64n * top + BigInt(ALPHABET.indexOf(ch));
    n32 = 4n * top + 3n;
  } else if (atom.kind === "call") {
    const n28 = pack28(atom.text);
    const i2 = atom.subtype <= 3 ? 0 : 1;
    const n2 = atom.subtype <= 3 ? atom.subtype : atom.subtype - 4;
    n32 = (BigInt(n28) << 4n) + 4n * BigInt(n2) + BigInt(i2);
  } else if (atom.kind === "num") {
    const body = (BigInt(atom.role) << 26n) | (BigInt(atom.subtype) << 22n) | (BigInt(atom.value) << 5n);
    n32 = finishStruct(body, 0);
  } else if (atom.kind === "control") {
    n32 = finishStruct(BigInt(atom.subtype) << 16n, 4);
  } else if (atom.kind === "grid") {
    const data = (BigInt(atom.role) << 22n) | (BigInt(gridIndex(atom.text)) << 7n);
    n32 = finishStruct((1n << 23n) | data, 4);
  }
  return (n32 << 2n) | (eom ? 1n : 0n);
}

function renderNumber(kind, value) {
  if (kind === 0) return value < 1000 ? String(value).padStart(3, "0") : String(value);
  if (kind === 1 || kind === 2 || kind === 5) return value < 100 ? String(value).padStart(2, "0") : String(value);
  if (kind === 6) return String(value).padStart(4, "0");
  return String(value);
}

function withRole(role, field) {
  return role === 1 ? `599 ${field}` : field;
}

function renderAtom(atom) {
  if (atom.kind === "text") return atom.text.replace(/ +$/, "");
  if (atom.kind === "call") {
    const call = atom.text;
    if (atom.subtype === 0) return `CQ ${call} CQ`;
    if (atom.subtype === 1) return call;
    if (atom.subtype === 2) return `TU ${call} CQ`;
    if (atom.subtype === 3) return `${call} TU`;
    if (atom.subtype === 4) return `${call} AGN?`;
    if (atom.subtype === 5) return `TU NOW ${call}`;
  }
  if (atom.kind === "num") return withRole(atom.role, renderNumber(atom.subtype, atom.value));
  if (atom.kind === "control") return CONTROLS[atom.subtype] || "";
  if (atom.kind === "grid") return withRole(atom.role, atom.text);
  return "";
}

function bitsOf(value, pos, len) {
  return (value >> BigInt(pos)) & ((1n << BigInt(len)) - 1n);
}

function unpackBase36(value, n) {
  const chars = Array(n);
  let rest = value;
  for (let i = n - 1; i >= 0; i -= 1) {
    chars[i] = A2[Number(rest % 36n)];
    rest /= 36n;
  }
  return chars.join("");
}

function validNumber(kind, value) {
  if (kind < 0 || kind > 7 || value < 0 || value > 131071) return false;
  if (kind === 1) return value >= 1 && value <= 40;
  if (kind === 2) return value >= 1 && value <= 90;
  if (kind === 6) return value <= 9999;
  return true;
}

function unpackPayload(payload) {
  if (payload < 0n || payload >= (1n << 34n) || (payload & 2n) !== 0n) return null;
  const eom = (payload & 1n) === 1n;
  const n32 = payload >> 2n;
  if (n32 === 0n) return null;
  const i2 = Number(n32 & 3n);
  const top30 = n32 >> 2n;
  if (i2 === 0 || i2 === 1) {
    const n2 = Number((n32 >> 2n) & 3n);
    if (i2 === 1 && n2 > 1) return null;
    const call = unpack28(Number(n32 >> 4n));
    if (!call) return null;
    const text = renderAtom({ kind: "call", subtype: i2 === 0 ? n2 : n2 + 4, text: call });
    return text ? { text, sep: true, eom } : null;
  }
  if (i2 === 3) {
    let text = "";
    for (let i = 0; i < 5; i += 1) text += ALPHABET[Number((top30 >> BigInt(6 * (4 - i))) & 63n)];
    return { text, sep: false, eom };
  }
  if (i2 !== 2) return null;
  const family = Number(top30 & 7n);
  const body = top30 >> 3n;
  if (family === 0) {
    const role = Number(bitsOf(body, 26, 1));
    const subtype = Number(bitsOf(body, 22, 4));
    const value = Number(bitsOf(body, 5, 17));
    if (bitsOf(body, 0, 5) !== 0n || !validNumber(subtype, value)) return null;
    return { text: withRole(role, renderNumber(subtype, value)), sep: true, eom };
  }
  if (family === 1) {
    const role = Number(bitsOf(body, 26, 1));
    const subtype = Number(bitsOf(body, 22, 4));
    const n = Number(bitsOf(body, 21, 1)) + 2;
    const token = bitsOf(body, 5, 16);
    const limit = n === 2 ? 36 * 36 : 36 * 36 * 36;
    if (bitsOf(body, 0, 5) !== 0n || subtype > 4 || token >= BigInt(limit)) return null;
    if (n === 3 && token < 36n * 36n) return null;
    return { text: withRole(role, unpackBase36(token, n)), sep: true, eom };
  }
  if (family === 2) {
    const subtype = Number(bitsOf(body, 24, 3));
    const pair = bitsOf(body, 1, 23);
    if (bitsOf(body, 0, 1) !== 0n) return null;
    if (subtype === 0) {
      const value = Number(bitsOf(pair, 17, 6));
      const n = Number(bitsOf(pair, 16, 1)) + 2;
      const token = bitsOf(pair, 0, 16);
      const limit = n === 2 ? 36 * 36 : 36 * 36 * 36;
      if (value < 1 || value > 40 || token >= BigInt(limit) || (n === 3 && token < 36n * 36n)) return null;
      return { text: `599 ${String(value).padStart(2, "0")} ${unpackBase36(token, n)}`, sep: true, eom };
    }
    if (subtype === 1) {
      const value = Number(bitsOf(pair, 17, 6));
      const cls = Number(bitsOf(pair, 14, 3));
      const section = Number(bitsOf(pair, 7, 7));
      if (bitsOf(pair, 0, 7) !== 0n || value < 1 || value > 32 || cls > 5 || section < 1 || section > 86) return null;
      return { text: `${value}${String.fromCharCode(65 + cls)} ${SECTIONS[section]}`, sep: true, eom };
    }
    return null;
  }
  if (family === 3) {
    const role = Number(bitsOf(body, 26, 1));
    const value = Number(bitsOf(body, 12, 14));
    const minute = Number(bitsOf(body, 1, 11));
    if (bitsOf(body, 0, 1) !== 0n || minute > 1439) return null;
    const field = `${renderNumber(0, value)} ${String(Math.floor(minute / 60)).padStart(2, "0")}${String(minute % 60).padStart(2, "0")}`;
    return { text: withRole(role, field), sep: true, eom };
  }
  if (family === 4) {
    const subtype = Number(bitsOf(body, 23, 4));
    const data = bitsOf(body, 0, 23);
    if (subtype === 0) {
      const id = Number(bitsOf(data, 16, 7));
      if (bitsOf(data, 0, 16) !== 0n || id >= CONTROLS.length) return null;
      return { text: CONTROLS[id], sep: true, eom };
    }
    if (subtype === 1) {
      const role = Number(bitsOf(data, 22, 1));
      const index = Number(bitsOf(data, 7, 15));
      if (bitsOf(data, 0, 7) !== 0n || index >= 32400) return null;
      return { text: withRole(role, indexToGrid(index)), sep: true, eom };
    }
  }
  return null;
}

function normalize(input) {
  let out = "";
  let lastSpace = true;
  const folded = input.toUpperCase()
    .replaceAll("Ä", "AE")
    .replaceAll("Ö", "OE")
    .replaceAll("Ü", "UE")
    .replaceAll("ẞ", "SS")
    .replaceAll("ß", "SS");
  for (const raw of folded) {
    if (out.length >= 80) break;
    let ch = raw === "~" ? " " : raw;
    if (!ALPHABET.includes(ch)) ch = "#";
    if (ch === " ") {
      if (lastSpace) continue;
      out += " ";
      lastSpace = true;
    } else {
      out += ch;
      lastSpace = false;
    }
  }
  return out.replace(/ +$/, "");
}

function atomKey(atom) {
  return 100 * ["call", "num", "control", "grid", "text"].indexOf(atom.kind) + 2 * (atom.subtype || 0) + (atom.role || 0);
}

function consider(ipos, atom, next, dp, nexts, choices) {
  const cost = 1 + dp[next];
  if (cost > 16 || cost > dp[ipos]) return;
  if (cost === dp[ipos] && choices[ipos]) {
    const rank = atom.kind === "text" ? 1 : 0;
    const best = choices[ipos].kind === "text" ? 1 : 0;
    if (rank > best) return;
    if (rank === best) {
      if (next < nexts[ipos]) return;
      if (next === nexts[ipos] && atomKey(atom) >= atomKey(choices[ipos])) return;
    }
  }
  dp[ipos] = cost;
  nexts[ipos] = next;
  choices[ipos] = atom;
}

function offer(msg, ipos, atom, dp, nexts, choices) {
  const rendered = renderAtom(atom);
  if (!rendered) return;
  const last = ipos + rendered.length;
  if (last > msg.length || msg.slice(ipos, last) !== rendered) return;
  if (last < msg.length && msg[last] !== " ") return;
  consider(ipos, atom, last < msg.length ? last + 1 : msg.length, dp, nexts, choices);
}

function wordsFrom(msg, ipos) {
  const words = [];
  let cursor = ipos;
  while (words.length < 3 && cursor < msg.length) {
    const space = msg.indexOf(" ", cursor);
    const end = space < 0 ? msg.length : space;
    words.push(msg.slice(cursor, end));
    cursor = end + 1;
  }
  return words;
}

function tryCompact(msg, ipos, dp, nexts, choices) {
  const words = wordsFrom(msg, ipos);
  for (const word of words) {
    if (!isStandardCall(word)) continue;
    for (let action = 0; action < 6; action += 1) offer(msg, ipos, { kind: "call", subtype: action, text: word }, dp, nexts, choices);
  }
  CONTROLS.forEach((phrase, subtype) => {
    offer(msg, ipos, { kind: "control", subtype }, dp, nexts, choices);
  });
  for (const role of [0, 1]) {
    if (role === 1 && (words[0] !== "599" || words.length < 2)) continue;
    const field = words[role === 1 ? 1 : 0];
    if (!field) continue;
    if (/^\d{1,6}$/.test(field)) {
      const value = Number(field);
      if (value <= 131071) offer(msg, ipos, { kind: "num", role, subtype: 7, value }, dp, nexts, choices);
    }
    if (field.length === 4 && gridIndex(field) >= 0) offer(msg, ipos, { kind: "grid", role, text: field }, dp, nexts, choices);
  }
}

function packText(raw) {
  const msg = normalize(raw);
  if (!msg) return { text: "", payloads: [] };
  if (raw.trim().length > 80 || msg.length > 80) return { error: "long" };
  const n = msg.length;
  const dp = Array(n + 1).fill(999);
  const nexts = Array(n).fill(0);
  const choices = Array(n);
  dp[n] = 0;
  for (let ipos = n - 1; ipos >= 0; ipos -= 1) {
    const take = Math.min(5, n - ipos);
    consider(ipos, { kind: "text", text: msg.slice(ipos, ipos + take).padEnd(5, " ") }, ipos + take, dp, nexts, choices);
    if (ipos === 0 || msg[ipos - 1] === " ") tryCompact(msg, ipos, dp, nexts, choices);
  }
  if (dp[0] > 16) return { error: "long" };
  const atoms = [];
  for (let ipos = 0; ipos < n; ipos = nexts[ipos]) atoms.push(choices[ipos]);
  return { text: msg, payloads: atoms.map((atom, index) => payloadOf(atom, index === atoms.length - 1)) };
}

function messageWave(payloads, f0) {
  const tones = new Uint8Array(payloads.length * FRAME);
  payloads.forEach((payload, index) => tones.set(frameTones(payload), index * FRAME));
  return renderWave(tones, f0);
}

function tonePrefix(samples, f0) {
  return [0, 1, 2, 3].map((tone) => {
    const re = new Float64Array(samples.length + 1);
    const im = new Float64Array(samples.length + 1);
    const step = (-2 * Math.PI * (f0 + tone * 31.25)) / RATE;
    let accRe = 0;
    let accIm = 0;
    let phase = 0;
    for (let i = 0; i < samples.length; i += 1) {
      accRe += samples[i] * Math.cos(phase);
      accIm += samples[i] * Math.sin(phase);
      re[i + 1] = accRe;
      im[i + 1] = accIm;
      phase += step;
    }
    return { re, im };
  });
}

function symbolEnergy(prefix, tone, start) {
  const end = start + NSPS;
  const re = prefix[tone].re[end] - prefix[tone].re[start];
  const im = prefix[tone].im[end] - prefix[tone].im[start];
  return re * re + im * im;
}

function findFrames(samples, f0) {
  const frameSamples = FRAME * NSPS;
  if (samples.length < frameSamples) return [];
  const prefixes = [];
  for (let delta = -10; delta <= 10; delta += 5) prefixes.push({ hz: f0 + delta, prefix: tonePrefix(samples, f0 + delta) });
  const peaks = [];
  for (const item of prefixes) {
    let best = { score: 0, hits: 0, t: 0, hz: item.hz };
    for (let t = 0; t <= samples.length - frameSamples; t += 8) {
      let score = 0;
      let hits = 0;
      for (let k = 0; k < SYNC.length; k += 1) {
        const start = t + k * NSPS;
        let top = 0;
        const mine = symbolEnergy(item.prefix, SYNC[k], start);
        for (let tone = 0; tone < 4; tone += 1) top = Math.max(top, symbolEnergy(item.prefix, tone, start));
        score += mine;
        if (mine === top && mine > 0) hits += 1;
      }
      if (score > best.score) best = { score, hits, t, hz: item.hz };
    }
    if (best.hits >= 7) peaks.push(best);
  }
  peaks.sort((a, b) => b.score - a.score);
  const found = [];
  for (const peak of peaks.slice(0, 3)) {
    let refined = peak;
    const prefix = tonePrefix(samples, peak.hz);
    for (let t = Math.max(0, peak.t - 12); t <= Math.min(samples.length - frameSamples, peak.t + 12); t += 2) {
      let score = 0;
      let hits = 0;
      for (let k = 0; k < SYNC.length; k += 1) {
        const start = t + k * NSPS;
        const mine = symbolEnergy(prefix, SYNC[k], start);
        let top = 0;
        for (let tone = 0; tone < 4; tone += 1) top = Math.max(top, symbolEnergy(prefix, tone, start));
        score += mine;
        if (mine === top) hits += 1;
      }
      if (score > refined.score) refined = { score, hits, t, hz: peak.hz, prefix };
    }
    const use = refined.prefix || prefix;
    const energy = Array.from({ length: DATA }, (_, index) => {
      const start = refined.t + (SYNC.length + index) * NSPS;
      return [0, 1, 2, 3].map((tone) => symbolEnergy(use, tone, start));
    });
    const payload = decodeEnergies(energy);
    const frame = payload == null ? null : unpackPayload(payload);
    if (frame) found.push({ ...frame, hz: refined.hz, t: refined.t });
  }
  return found;
}

function perfectEnergies(tones) {
  return Array.from(tones, (tone) => [0, 1, 2, 3].map((item) => (item === tone ? 10 : 0)));
}

export function jttySelfTest() {
  const packed = packText("HELLO");
  if (packed.payloads?.length !== 1) return false;
  const tones = dataTones(packed.payloads[0]);
  const back = decodeEnergies(perfectEnergies(tones));
  const frame = back == null ? null : unpackPayload(back);
  if (!frame || frame.text !== "HELLO" || !frame.eom) return false;
  const call = packText("CQ K1ABC CQ");
  if (call.payloads?.length !== 1) return false;
  const callFrame = unpackPayload(call.payloads[0]);
  if (!callFrame || callFrame.text !== "CQ K1ABC CQ") return false;
  const wave = messageWave(packed.payloads, 1500);
  const heard = findFrames(wave, 1500);
  return heard.some((item) => item.text === "HELLO");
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
    out[i] = input[i0] * (1 - (pos - i0)) + input[i1] * (pos - i0);
  }
  return out;
}

function joinFrames(frames) {
  let out = "";
  for (let i = 0; i < frames.length; i += 1) {
    if (i > 0 && frames[i - 1].sep) out += " ";
    out += frames[i].text;
  }
  return out.replace(/\s+$/, "");
}

export function mountJtty(hooks) {
  const inSelect = $("jtty-in");
  const outSelect = $("jtty-out");
  const rxButton = $("jtty-rx");
  const sendButton = $("jtty-send");
  const stopButton = $("jtty-stop");
  const logEl = $("jtty-log");
  const level = $("jtty-level");
  const canvas = $("jtty-water");
  const paint = canvas.getContext("2d", { willReadFrequently: true });
  const callInput = $("jtty-call");
  const dxInput = $("jtty-dx");
  const exchInput = $("jtty-exch");
  const afInput = $("jtty-af");
  const gainInput = $("jtty-gain");
  const textInput = $("jtty-text");
  let rxOn = false;
  let stream = null;
  let captureCtx = null;
  let playCtx = null;
  let playSink = "";
  let sinkMode = "";
  let streamDest = null;
  let sinkEl = null;
  let keeper = null;
  let source = null;
  let toldDefault = false;
  let confirmed = false;
  let sending = false;
  let txGen = 0;
  let keyedAt = 0;
  const queue = [];
  const adif = [];
  const ring = new Float32Array(36000);
  let ringN = 0;
  let lastSearch = 0;
  const streams = [];
  const recent = [];
  let tested = false;
  try { tested = jttySelfTest(); } catch { tested = false; }

  callInput.value = localStorage.getItem("jtty-call") || "";
  dxInput.value = localStorage.getItem("jtty-dx") || "";
  exchInput.value = localStorage.getItem("jtty-exch") || "599 001";
  afInput.value = localStorage.getItem("jtty-af") || "1500";
  gainInput.value = localStorage.getItem("jtty-gain") || "40";
  $("jtty-gain-value").textContent = `${gainInput.value} %`;
  if (!tested) showTx("JTTY-Selbsttest fehlgeschlagen.");

  function audioHz() {
    return Math.max(300, Math.min(2500, Math.round(Number(afInput.value) || 1500)));
  }

  function showRx(key, vars) {
    text($("jtty-rx-status"), key, vars);
  }

  function showTx(key, vars) {
    text($("jtty-tx-status"), key, vars);
  }

  function expand(template) {
    return template
      .replaceAll("%M", callInput.value.trim())
      .replaceAll("%H", dxInput.value.trim())
      .replaceAll("%E", exchInput.value.trim());
  }

  function printLine(kind, hz, message) {
    if (logEl.querySelector(".hint")) logEl.replaceChildren();
    const line = document.createElement("p");
    line.className = kind === "TX" ? "tx" : "rx";
    line.textContent = `${kind}  ${Math.round(hz)} Hz  ${message}`;
    logEl.append(line);
    while (logEl.childElementCount > 200) logEl.firstElementChild.remove();
    logEl.scrollTop = logEl.scrollHeight;
    const call = (message.match(/\b[A-Z][A-Z0-9]{2,5}\b/g) || []).find((item) => isStandardCall(item))
      || (kind === "TX" ? normalize(callInput.value) : "");
    if (!call) return;
    const now = new Date();
    const pad = (n, width = 2) => String(n).padStart(width, "0");
    const mhz = ((hooks.frequency?.() || 0) / 1e6).toFixed(6);
    adif.push({
      call,
      date: `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}`,
      time: `${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`,
      mhz,
      comment: message.slice(0, 80),
    });
  }

  function acceptFrame(frame, when) {
    const key = `${frame.text}|${Math.round(frame.hz)}|${Math.round(when / 50)}`;
    if (recent.includes(key)) return;
    recent.push(key);
    if (recent.length > 80) recent.shift();
    let streamItem = streams.find((item) => Math.abs(item.hz - frame.hz) < 12 && when - item.last >= 1400 && when - item.last <= 6200);
    if (!streamItem) {
      streamItem = { hz: frame.hz, last: when, frames: [] };
      streams.push(streamItem);
    }
    if (streamItem.frames.some((item) => item.text === frame.text && Math.abs(item.when - when) < 500)) return;
    streamItem.last = when;
    streamItem.hz = frame.hz;
    frame.when = when;
    streamItem.frames.push(frame);
    if (frame.eom) {
      printLine("RX", frame.hz, joinFrames(streamItem.frames));
      streams.splice(streams.indexOf(streamItem), 1);
    }
  }

  function flushStreams(now) {
    for (let i = streams.length - 1; i >= 0; i -= 1) {
      if (now - streams[i].last < 5700) continue;
      printLine("RX", streams[i].hz, `${joinFrames(streams[i].frames)} …`);
      streams.splice(i, 1);
    }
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
    const hz0 = audioHz();
    for (let x = 0; x < canvas.width; x += 1) {
      const hz = (x / canvas.width) * 3000;
      const k = Math.min(bins - 1, Math.round((hz * n) / RATE));
      const lift = Math.max(0, Math.min(1, mag[k] / peak)) ** 2;
      const near = Math.abs(hz - hz0) < 16 || Math.abs(hz - (hz0 + 94)) < 16;
      row.data[x * 4] = near ? 212 : Math.round(lift * 180);
      row.data[x * 4 + 1] = near ? 168 : Math.round(16 + lift * 230);
      row.data[x * 4 + 2] = near ? 74 : Math.round(46 + lift * 200);
      row.data[x * 4 + 3] = 255;
    }
    paint.putImageData(shot, 0, 1);
    paint.putImageData(row, 0, 0);
  }

  function onSamples(block) {
    if (!rxOn) return;
    let sum = 0;
    for (let i = 0; i < block.length; i += 1) {
      sum += block[i] * block[i];
      ring[ringN % ring.length] = block[i];
      ringN += 1;
    }
    level.style.width = `${Math.max(2, Math.min(100, Math.sqrt(sum / block.length) * 280))}%`;
    drawWater(block);
    if (sending || ringN < 28320 || ringN - lastSearch < 5600) return;
    lastSearch = ringN;
    const samples = new Float32Array(28320);
    const start = ringN - samples.length;
    for (let i = 0; i < samples.length; i += 1) samples[i] = ring[(start + i) % ring.length];
    const now = Date.now();
    for (const frame of findFrames(samples, audioHz())) {
      const when = now - ((samples.length - frame.t) / RATE) * 1000;
      acceptFrame(frame, when);
    }
    flushStreams(now);
  }

  async function loadDevices() {
    const probe = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      video: false,
    });
    probe.getTracks().forEach((track) => track.stop());
    const devices = await navigator.mediaDevices.enumerateDevices();
    fill(inSelect, devices.filter((device) => device.kind === "audioinput"), "jtty-in", "Eingang");
    fill(outSelect, devices.filter((device) => device.kind === "audiooutput"), "jtty-out", "Ausgang");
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
    level.style.width = "0";
    showRx("Empfang aus.");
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
      } catch {
        /* Audioelement oder Windows-Standard. */
      }
    }
    if (typeof HTMLAudioElement !== "undefined" && typeof HTMLAudioElement.prototype.setSinkId === "function") {
      try {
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
        return "element";
      } catch {
        releaseElement();
      }
    }
    releaseElement();
    return "default";
  }

  function stopKeeper() {
    try { keeper?.stop(); } catch { /* schon zu Ende */ }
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
    try { source?.stop(); } catch { /* schon zu Ende */ }
    try { source?.disconnect(); } catch { /* schon getrennt */ }
    source = null;
  }

  async function loadPreset(announce = true) {
    if (hooks.txWanted()) return null;
    if (!hooks.connected()) {
      if (announce) showTx("JTTY-Preset wartet auf die CAT-Verbindung.");
      return null;
    }
    try {
      const failed = await hooks.prepareRadio();
      if (announce && failed == null) showTx("Zuerst das Funkgerät verbinden. Das Preset wartet.");
      else if (announce && failed?.length) showTx("Nicht übernommen: {list}.", { list: failed.map((item) => t(item)).join(", ") });
      else if (announce) showTx("DATA-USB, 062 OTHERS, 070 REAR und 072 USB sind gesetzt.");
      return failed;
    } catch (err) {
      if (announce) showTx(err?.message || "Das Funkgerät hat den JTTY-Weg nicht übernommen.");
      return null;
    }
  }

  function sleep(ms, gen) {
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, ms);
      const watch = setInterval(() => {
        if (gen !== txGen) {
          clearTimeout(timer);
          clearInterval(watch);
          resolve();
        }
      }, 40);
      setTimeout(() => clearInterval(watch), ms + 50);
    });
  }

  async function playWave(wave, gen) {
    const played = resample(wave, RATE, playCtx.sampleRate);
    const buffer = playCtx.createBuffer(1, played.length, playCtx.sampleRate);
    buffer.getChannelData(0).set(played);
    const gain = playCtx.createGain();
    gain.gain.value = Math.max(0.01, Math.min(1, Number(gainInput.value) / 100));
    gain.connect(playTarget());
    source = playCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    const lead = 0.08;
    source.start(playCtx.currentTime + lead);
    await new Promise((resolve) => { source.onended = resolve; });
    if (gen !== txGen) return;
    await sleep(80, gen);
  }

  async function runQueue() {
    sending = true;
    const gen = ++txGen;
    sendButton.hidden = false;
    text(sendButton, "Anfügen");
    stopButton.hidden = false;
    try {
      await ensureOutput();
      if (!confirmed) {
        const name = outSelect.selectedOptions[0]?.textContent || "USB-Ausgang";
        const question = t("JTTY sendet den Text und gibt den Ton über „{name}“ aus. Das Funkgerät wird auf DATA-USB gestellt. Nur mit Zulassung, Antenne und freier Frequenz. Jetzt senden?", { name });
        if (!window.confirm(question)) {
          queue.length = 0;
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
        queue.length = 0;
        showTx(err?.message || "Das Funkgerät hat den Datenweg nicht übernommen.");
        return;
      }
      if (failed == null || gen !== txGen) {
        queue.length = 0;
        if (failed == null) showTx("CAT ist getrennt. Der Sender wurde nicht getastet.");
        return;
      }
      showTx("Tuner vor dem Senden. Das Gerät gibt ein Trägersignal aus.");
      const tuned = await hooks.tuneBeforeTx?.();
      if (tuned === false || gen !== txGen) {
        queue.length = 0;
        if (tuned === false) showTx("Tuner abgebrochen. Es wurde nicht gesendet.");
        return;
      }
      hooks.setTx(true);
      keyedAt = Date.now();
      const name = outSelect.selectedOptions[0]?.textContent || "USB-Ausgang";
      showTx(failed.length
        ? "Nicht übernommen: {list}. Der Text geht trotzdem hinaus."
        : "Sendet JTTY über {name}. ALC bleibt auf null: Tonpegel und die Windows-Lautstärke des USB-CODEC.",
      failed.length ? { list: failed.map((item) => t(item)).join(", ") } : { name });
      while (queue.length && gen === txGen) {
        if (Date.now() - keyedAt > 60000) {
          queue.length = 0;
          showTx("Senden nach 60 Sekunden abgebrochen.");
          break;
        }
        const item = queue.shift();
        const packed = packText(item);
        if (packed.error || !packed.payloads?.length) {
          showTx("Mehr als 80 Zeichen. Der Text wurde nicht gesendet.");
          continue;
        }
        const wave = messageWave(packed.payloads, audioHz());
        printLine("TX", audioHz(), packed.text);
        await playWave(wave, gen);
      }
    } catch (err) {
      queue.length = 0;
      showTx(err?.message || "Audioausgang nicht bereit. Es wurde nicht gesendet.");
    } finally {
      if (gen === txGen) {
        stopSource();
        await sleep(40, gen);
        hooks.setTx(false);
        hooks.setHold(false);
        sending = false;
        text(sendButton, "Senden");
        stopButton.hidden = true;
        if ($("jtty-tx-status").dataset.i18n === "Sendet JTTY über {name}. ALC bleibt auf null: Tonpegel und die Windows-Lautstärke des USB-CODEC.") {
          showTx("Senden aus.");
        }
      }
    }
  }

  function enqueue(raw) {
    const clean = expand(raw).trim();
    if (!clean) {
      showTx("Zuerst einen Text eintragen.");
      return;
    }
    if (normalize(clean).length > 80 || clean.length > 80) {
      showTx("Mehr als 80 Zeichen. Der Text wurde nicht gesendet.");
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
    queue.push(clean);
    if (sending) {
      showTx("Text angehängt.");
      return;
    }
    runQueue();
  }

  function abort() {
    const was = sending;
    txGen += 1;
    queue.length = 0;
    hooks.cancelTune?.();
    stopSource();
    if (was) {
      hooks.setTx(false);
      hooks.setHold(false);
      sending = false;
      text(sendButton, "Senden");
      stopButton.hidden = true;
      showTx("Senden aus.");
    }
  }

  function saveAdif() {
    if (!adif.length) {
      showTx("Noch kein Log.");
      return;
    }
    const lines = ["ADIF 3.1.8", "<ADIF_VER:5>3.1.8", "<PROGRAMID:6>FT-991", "<EOH>"];
    for (const row of adif) {
      const comment = row.comment.replaceAll("<", " ");
      lines.push(`<CALL:${row.call.length}>${row.call}<MODE:4>MFSK<SUBMODE:4>JTTY<QSO_DATE:8>${row.date}<TIME_ON:6>${row.time}<FREQ:${row.mhz.length}>${row.mhz}<COMMENT:${comment.length}>${comment}<EOR>`);
    }
    const blob = new Blob([`${lines.join("\n")}\n`], { type: "text/plain" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "jtty.adi";
    link.click();
    URL.revokeObjectURL(link.href);
    showTx("ADIF gespeichert.");
  }

  DIALS.forEach(([label, hz]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    const mhz = (hz / 1e6).toFixed(3).replace(".", ",");
    button.title = `${mhz} MHz`;
    button.setAttribute("aria-label", `${label}, ${mhz} MHz`);
    button.addEventListener("click", () => hooks.setFrequency(hz));
    $("jtty-dials").append(button);
  });
  const macros = $("jtty-macros");
  MACROS.forEach(([label, template]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.title = template;
    button.addEventListener("click", () => enqueue(template));
    macros.append(button);
  });

  $("jtty-devices").addEventListener("click", () => {
    loadDevices().catch((err) => showRx(err?.message || "Audiogeräte nicht verfügbar."));
  });
  rxButton.addEventListener("click", () => { startRx(); });
  $("jtty-prepare").addEventListener("click", () => { loadPreset().catch(() => {}); });
  $("jtty-tx").addEventListener("submit", (event) => {
    event.preventDefault();
    enqueue(textInput.value);
    textInput.value = "";
  });
  stopButton.addEventListener("click", () => abort());
  $("jtty-adif").addEventListener("click", () => saveAdif());
  gainInput.addEventListener("input", () => {
    $("jtty-gain-value").textContent = `${gainInput.value} %`;
    localStorage.setItem("jtty-gain", gainInput.value);
  });
  afInput.addEventListener("change", () => localStorage.setItem("jtty-af", String(audioHz())));
  callInput.addEventListener("change", () => localStorage.setItem("jtty-call", callInput.value.trim()));
  dxInput.addEventListener("change", () => localStorage.setItem("jtty-dx", dxInput.value.trim()));
  exchInput.addEventListener("change", () => localStorage.setItem("jtty-exch", exchInput.value.trim()));
  inSelect.addEventListener("change", () => localStorage.setItem("jtty-in", inSelect.value));
  outSelect.addEventListener("change", () => {
    localStorage.setItem("jtty-out", outSelect.value);
    playSink = "";
  });
  canvas.addEventListener("click", (event) => {
    const box = canvas.getBoundingClientRect();
    const hz = Math.round(((event.clientX - box.left) / box.width) * 3000);
    afInput.value = String(Math.max(300, Math.min(2500, hz)));
    localStorage.setItem("jtty-af", afInput.value);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) abort();
  });

  return { abort, loadPreset: () => loadPreset() };
}
