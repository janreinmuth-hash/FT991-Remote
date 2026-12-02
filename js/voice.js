import { t, text } from "./i18n.js?v=jtty";

const RADIO = /codec|yaesu|usb audio|ft-?991/i;

function option(device) {
  const item = document.createElement("option");
  item.value = device.deviceId;
  if (device.label) item.textContent = device.label;
  else text(item, "Gerät");
  return item;
}

function fill(select, devices, kind, wantRadio) {
  const previous = select.value;
  select.replaceChildren();
  devices.filter((device) => device.kind === kind).forEach((device) => select.append(option(device)));
  const choices = [...select.options];
  const preferred = choices.find((item) => RADIO.test(item.textContent || "") === wantRadio);
  if (preferred) select.value = preferred.value;
  else if (choices.some((item) => item.value === previous)) select.value = previous;
}

async function playOn(context, node, sinkId) {
  if (sinkId && typeof context.setSinkId === "function") {
    try {
      await context.setSinkId(sinkId);
      node.connect(context.destination);
      return { mode: "context" };
    } catch {
      /* nächster Weg */
    }
  }
  if (sinkId && typeof HTMLAudioElement.prototype.setSinkId === "function") {
    try {
      const dest = context.createMediaStreamDestination();
      node.connect(dest);
      const audio = document.createElement("audio");
      audio.autoplay = true;
      audio.playsInline = true;
      audio.srcObject = dest.stream;
      audio.hidden = true;
      document.body.append(audio);
      await audio.setSinkId(sinkId);
      await audio.play();
      return { mode: "element", audio };
    } catch {
      /* Standardgerät */
    }
  }
  node.connect(context.destination);
  return { mode: "default" };
}

export function mountVoice(root, hooks) {
  const talkSel = root.querySelector("#voice-mic");
  const hearSel = root.querySelector("#voice-hear");
  const rxSel = root.querySelector("#voice-rx");
  const txSel = root.querySelector("#voice-tx");
  const gainInput = root.querySelector("#voice-gain");
  const gainValue = root.querySelector("#voice-gain-value");
  const note = root.querySelector("#voice-note");
  const toggle = root.querySelector("#voice-toggle");
  let live = false;
  let confirmed = false;
  let rxStream = null;
  let txStream = null;
  let rxCtx = null;
  let txCtx = null;
  let rxGain = null;
  let txGain = null;
  let rxRoute = null;
  let txRoute = null;
  let transmitting = false;

  function say(key, vars) {
    text(note, key, vars);
  }

  function releaseElement(route) {
    if (!route?.audio) return;
    route.audio.pause();
    route.audio.srcObject = null;
    route.audio.remove();
  }

  async function loadDevices() {
    const probe = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    probe.getTracks().forEach((track) => track.stop());
    const devices = await navigator.mediaDevices.enumerateDevices();
    fill(talkSel, devices, "audioinput", false);
    fill(rxSel, devices, "audioinput", true);
    fill(hearSel, devices, "audiooutput", false);
    fill(txSel, devices, "audiooutput", true);
    if (!talkSel.options.length || !rxSel.options.length) throw new Error("Kein Audioeingang gefunden.");
    if (talkSel.value && talkSel.value === rxSel.value) {
      say("Mikrofon und Funk-Empfang sind dasselbe Gerät. Für das Sprechen ein Headset wählen.");
    }
  }

  function setGain() {
    const level = Math.max(0, Math.min(1, Number(gainInput.value) / 100));
    gainValue.textContent = `${gainInput.value} %`;
    if (txGain) txGain.gain.value = transmitting ? level : 0;
  }

  function setTransmit(on) {
    transmitting = !!on && live;
    if (rxGain) rxGain.gain.value = transmitting ? 0 : 1;
    setGain();
  }

  async function start() {
    if (live) {
      await stop();
      return;
    }
    if (!confirmed) {
      const ok = window.confirm(t("Das Computermikrofon geht beim Senden über USB an den FT-991. Nur mit Zulassung, Antenne und freier Frequenz. Gespräch öffnen?"));
      if (!ok) return;
      confirmed = true;
    }
    if (!talkSel.options.length) await loadDevices();
    if (hooks.connected()) {
      say("Datenweg für USB-Audio wird gesetzt …");
      await hooks.prepareRadio();
    }
    rxStream = await navigator.mediaDevices.getUserMedia({
      audio: { deviceId: { exact: rxSel.value }, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      video: false,
    });
    const talk = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
    if (talkSel.value) talk.deviceId = { exact: talkSel.value };
    txStream = await navigator.mediaDevices.getUserMedia({ audio: talk, video: false });
    rxCtx = new AudioContext();
    txCtx = new AudioContext();
    rxGain = rxCtx.createGain();
    txGain = txCtx.createGain();
    txGain.gain.value = 0;
    rxCtx.createMediaStreamSource(rxStream).connect(rxGain);
    txCtx.createMediaStreamSource(txStream).connect(txGain);
    rxRoute = await playOn(rxCtx, rxGain, hearSel.value);
    txRoute = await playOn(txCtx, txGain, txSel.value);
    live = true;
    text(toggle, "Gespräch aus");
    toggle.setAttribute("aria-pressed", "true");
    const txName = txSel.selectedOptions[0]?.textContent || "USB-Ausgang";
    const hearName = hearSel.selectedOptions[0]?.textContent || "Lautsprecher";
    const warned = txRoute.mode === "default" || rxRoute.mode === "default";
    say(warned
      ? "Empfang auf „{hear}“, Mikrofon zum Sender. Der Browser konnte ein Gerät nicht direkt wählen: „USB Audio CODEC“ in Windows als Ausgang prüfen."
      : "Gespräch bereit. Empfang über „{hear}“, Mikrofon geht mit der Sendetaste an „{tx}“.",
    { hear: hearName, tx: txName });
  }

  async function stop() {
    live = false;
    transmitting = false;
    setTransmit(false);
    hooks.setTx(false);
    rxStream?.getTracks().forEach((track) => track.stop());
    txStream?.getTracks().forEach((track) => track.stop());
    releaseElement(rxRoute);
    releaseElement(txRoute);
    rxStream = null;
    txStream = null;
    rxRoute = null;
    txRoute = null;
    await rxCtx?.close().catch(() => {});
    await txCtx?.close().catch(() => {});
    rxCtx = null;
    txCtx = null;
    rxGain = null;
    txGain = null;
    text(toggle, "Gespräch ein");
    toggle.setAttribute("aria-pressed", "false");
    say("Gespräch aus. Empfang kommt vom USB-Eingang des FT-991, das Mikrofon geht nur beim Senden an den USB-Ausgang.");
  }

  gainInput.addEventListener("input", setGain);
  root.querySelector("#voice-devices").addEventListener("click", () => {
    loadDevices().then(() => {
      if (!live) say("Audiogeräte geladen. „USB Audio CODEC“ ist die Leitung zum Funkgerät.");
    }).catch((err) => say(err?.message || "Audiogeräte nicht verfügbar."));
  });
  toggle.addEventListener("click", () => {
    start().catch(async (err) => {
      await stop();
      say(err?.message || "Gespräch nicht gestartet.");
    });
  });

  return { setTransmit, stop };
}
