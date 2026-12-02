import { formatFrequency } from "./cat.js";
import { cycleMeterScale, selectedMeterCommand } from "./meter.js?v=bars";
import { lang, onLang, text } from "./i18n.js?v=jtty";

const SPANS = [1500, 3000, 6000];
const SPEEDS = [
  { label: "SLOW", smooth: 0.88 },
  { label: "MID", smooth: 0.62 },
  { label: "FAST", smooth: 0.28 },
];

function tone(value) {
  if (value > 0.82) return "#ff2d2d";
  if (value > 0.62) return "#ffe14a";
  if (value > 0.38) return "#39e7ff";
  if (value > 0.16) return "#7dff4a";
  return "#14633a";
}

export function mountScope(root) {
  const vfoEl = root.querySelector("#scope-vfo");
  const modeEl = root.querySelector("#scope-mode");
  const vfoBEl = root.querySelector("#scope-vfob");
  const spec = root.querySelector("#scope-spec");
  const fall = root.querySelector("#scope-fall");
  const spanEl = root.querySelector("#scope-span-label");
  const speedEl = root.querySelector("#scope-speed-label");
  const note = root.querySelector("#scope-note");
  const ctx2 = spec.getContext("2d");
  const fallCtx = fall.getContext("2d");

  let spanIndex = 1;
  let speedIndex = 2;
  let centered = true;
  let audioOn = false;
  let stream = null;
  let audioCtx = null;
  let analyser = null;
  let frame = 0;
  let peaks = null;
  const bins = () => new Uint8Array(analyser.frequencyBinCount);

  function paintLabels() {
    const hz = SPANS[spanIndex];
    const span = (hz / 1000).toLocaleString(lang() === "en" ? "en-GB" : "de-DE", { maximumFractionDigits: 1 });
    text(spanEl, "SPAN {span} kHz", { span });
    speedEl.textContent = SPEEDS[speedIndex].label;
  }
  paintLabels();
  onLang(paintLabels);

  function setLevel() {}

  function setSide() {}

  function setDial(dial) {
    vfoEl.textContent = `VFO-A ${formatFrequency(dial.hz)}`;
    vfoBEl.textContent = `VFO-B ${formatFrequency(dial.hzB)}`;
    modeEl.textContent = dial.mode || "—";
  }

  function viewRange() {
    const span = SPANS[spanIndex];
    if (!centered) return [0, span];
    const start = Math.max(0, 1500 - span / 2);
    return [start, start + span];
  }

  function resize() {
    const width = Math.max(320, spec.clientWidth || spec.parentElement.clientWidth || 640);
    const specH = root.classList.contains("tall") ? 280 : 168;
    const fallH = 72;
    const ratio = window.devicePixelRatio || 1;
    for (const [canvas, height] of [[spec, specH], [fall, fallH]]) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.style.height = `${height}px`;
    }
    peaks = new Float32Array(spec.width);
  }

  function drawGrid(context, width, height) {
    context.fillStyle = "#07111c";
    context.fillRect(0, 0, width, height);
    context.strokeStyle = "rgba(70, 170, 190, 0.28)";
    context.lineWidth = 1;
    for (let i = 1; i < 5; i += 1) {
      const y = (height / 5) * i;
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(width, y);
      context.stroke();
    }
  }

  function drawIdle() {
    resize();
    const width = spec.width;
    const height = spec.height;
    drawGrid(ctx2, width, height);
    const [start, end] = viewRange();
    const marker = (1500 - start) / (end - start);
    if (marker >= 0 && marker <= 1) {
      ctx2.strokeStyle = "#ff2a2a";
      ctx2.lineWidth = 2;
      ctx2.beginPath();
      ctx2.moveTo(marker * width, 0);
      ctx2.lineTo(marker * width, height);
      ctx2.stroke();
    }
    ctx2.fillStyle = "#8ea2b5";
    ctx2.font = `${12 * (window.devicePixelRatio || 1)}px sans-serif`;
    ctx2.textAlign = "center";
    ctx2.fillText("Scope aus. SCOPE startet das USB-Audio.", width / 2, height / 2);
  }

  function draw() {
    if (!audioOn || !analyser) return;
    frame = requestAnimationFrame(draw);
    const width = spec.width;
    const height = spec.height;
    if (!peaks || peaks.length !== width) peaks = new Float32Array(width);
    const data = bins();
    analyser.getByteFrequencyData(data);
    const nyquist = audioCtx.sampleRate / 2;
    const hzPerBin = nyquist / data.length;
    const [start, end] = viewRange();
    drawGrid(ctx2, width, height);
    const decay = SPEEDS[speedIndex].label === "FAST" ? 0.9 : SPEEDS[speedIndex].label === "MID" ? 0.97 : 0.99;
    ctx2.lineWidth = Math.max(1, width / 480);
    for (let x = 0; x < width; x += 1) {
      const hz = start + ((x + 0.5) / width) * (end - start);
      const index = Math.round(hz / hzPerBin);
      const value = index >= 0 && index < data.length ? data[index] / 255 : 0;
      peaks[x] = Math.max(value, peaks[x] * decay);
      const level = peaks[x];
      if (level < 0.02) continue;
      ctx2.strokeStyle = tone(level);
      ctx2.beginPath();
      ctx2.moveTo(x, height);
      ctx2.lineTo(x, height - level * (height - 8));
      ctx2.stroke();
    }
    const marker = (1500 - start) / (end - start);
    if (marker >= 0 && marker <= 1) {
      ctx2.strokeStyle = "#ff2a2a";
      ctx2.lineWidth = 2;
      ctx2.beginPath();
      ctx2.moveTo(marker * width, 0);
      ctx2.lineTo(marker * width, height);
      ctx2.stroke();
    }
    if (!fall.hidden) {
      const row = fallCtx.getImageData(0, 0, fall.width, 1);
      fallCtx.drawImage(fall, 0, 1);
      for (let x = 0; x < fall.width; x += 1) {
        const from = Math.floor((x / fall.width) * width);
        const level = peaks[from] || 0;
        const color = tone(level);
        const n = parseInt(color.slice(1), 16);
        const i = x * 4;
        row.data[i] = (n >> 16) & 255;
        row.data[i + 1] = (n >> 8) & 255;
        row.data[i + 2] = n & 255;
        row.data[i + 3] = level < 0.02 ? 0 : 220;
      }
      fallCtx.putImageData(row, 0, 0);
    }
  }

  async function startAudio() {
    if (audioOn) {
      stopAudio();
      return;
    }
    text(note, "USB-Audio wird geöffnet …");
    let live = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      video: false,
    });
    const devices = await navigator.mediaDevices.enumerateDevices();
    const codec = devices.find((device) => device.kind === "audioinput" && /codec|yaesu|usb audio|ft-?991/i.test(device.label || ""));
    const current = live.getAudioTracks()[0]?.label || "";
    if (codec && !/codec|yaesu|usb audio|ft-?991/i.test(current)) {
      live.getTracks().forEach((track) => track.stop());
      live = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: { exact: codec.deviceId },
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
        video: false,
      });
    }
    stream = live;
    audioCtx = new AudioContext();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 4096;
    analyser.smoothingTimeConstant = SPEEDS[speedIndex].smooth;
    audioCtx.createMediaStreamSource(stream).connect(analyser);
    audioOn = true;
    root.querySelector("#scope-run").setAttribute("aria-pressed", "true");
    const label = stream.getAudioTracks()[0]?.label || "Mikrofon";
    text(note, "Spektrum von „{label}“. Das ist die NF der USB-Leitung, nicht das 500-kHz-Scope im Gerät.", { label });
    resize();
    draw();
  }

  function stopAudio() {
    audioOn = false;
    cancelAnimationFrame(frame);
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    audioCtx?.close().catch(() => {});
    audioCtx = null;
    analyser = null;
    root.querySelector("#scope-run").setAttribute("aria-pressed", "false");
    text(note, "Scope aus. SCOPE öffnet die USB-Audio-Leitung des FT-991.");
    drawIdle();
  }

  root.querySelector("#scope-run").addEventListener("click", () => {
    startAudio().catch((err) => {
      stopAudio();
      text(note, err?.message || "USB-Audio nicht verfügbar.");
    });
  });
  root.querySelector("#scope-center").addEventListener("click", () => {
    centered = !centered;
    root.querySelector("#scope-center").setAttribute("aria-pressed", String(centered));
    if (!audioOn) drawIdle();
  });
  root.querySelector("#scope-3dss").addEventListener("click", () => {
    fall.hidden = !fall.hidden;
    const on = !fall.hidden;
    root.querySelector("#scope-3dss").setAttribute("aria-pressed", String(on));
    if (on) {
      resize();
      fallCtx.fillStyle = "#07111c";
      fallCtx.fillRect(0, 0, fall.width, fall.height);
    }
  });
  root.querySelector("#scope-expand").addEventListener("click", () => {
    root.classList.toggle("tall");
    const on = root.classList.contains("tall");
    root.querySelector("#scope-expand").setAttribute("aria-pressed", String(on));
    resize();
    if (!audioOn) drawIdle();
  });
  root.querySelector("#scope-span").addEventListener("click", () => {
    spanIndex = (spanIndex + 1) % SPANS.length;
    paintLabels();
    if (!audioOn) drawIdle();
  });
  root.querySelector("#scope-speed").addEventListener("click", () => {
    speedIndex = (speedIndex + 1) % SPEEDS.length;
    paintLabels();
    if (analyser) analyser.smoothingTimeConstant = SPEEDS[speedIndex].smooth;
  });
  root.querySelector("#scope-multi").addEventListener("click", () => {
    cycleMeterScale();
  });

  new ResizeObserver(() => {
    resize();
    if (!audioOn) drawIdle();
  }).observe(spec.parentElement);

  drawIdle();

  return {
    setLevel,
    setSide,
    setDial,
    sideCommand: () => selectedMeterCommand(),
    stop: stopAudio,
  };
}
