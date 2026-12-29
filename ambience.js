/* Original procedural CASEFILE ambient score.
   Playback starts only after an explicit click because browsers restrict autoplay. */
(() => {
  const AudioEngine = window.AudioContext || window.webkitAudioContext;
  const dock = document.createElement("aside");
  dock.className = "sound-dock";
  dock.id = "soundDock";
  dock.setAttribute("aria-label", "Background music controls");
  dock.innerHTML = `
    <button class="sound-toggle" id="soundToggle" type="button" aria-pressed="false" aria-label="Play background ambience">
      <span class="sound-icon" aria-hidden="true">♫</span>
      <span class="sound-toggle-copy"><strong>CASEFILE SCORE</strong><small id="soundState">OFF · AMBIENCE</small></span>
    </button>
    <div class="sound-volume-wrap"><label for="soundVolume">VOL</label><input id="soundVolume" type="range" min="0" max="100" value="38" aria-label="Background music volume"></div>`;
  document.body.appendChild(dock);

  const toggle = dock.querySelector("#soundToggle");
  const stateLabel = dock.querySelector("#soundState");
  const volumeControl = dock.querySelector("#soundVolume");
  let context = null;
  let master = null;
  let loopTimer = null;
  let playing = false;
  let volume = 0.38;
  let step = 0;
  let suspendTimer = null;

  const motif = [220,null,261.63,null,329.63,null,293.66,null,246.94,null,196,null,246.94,null,293.66,null,174.61,null,220,null,261.63,null,329.63,null,293.66,null,246.94,null,196,null,220,null];

  function setStatus(active, message) {
    playing = active;
    dock.classList.toggle("is-playing", active);
    toggle.setAttribute("aria-pressed", String(active));
    toggle.setAttribute("aria-label", active ? "Pause background ambience" : "Play background ambience");
    stateLabel.textContent = message || (active ? "PLAYING · AMBIENCE" : "OFF · AMBIENCE");
  }

  function makeReverb(ctx) {
    const length = Math.floor(ctx.sampleRate * 2.8);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        const decay = 1 - i / length;
        data[i] = (Math.random() * 2 - 1) * decay * decay * 0.22;
      }
    }
    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    return convolver;
  }

  function initAudio() {
    if (context) return;
    context = new AudioEngine();
    master = context.createGain();
    master.gain.value = 0;
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -26;
    compressor.knee.value = 18;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.02;
    compressor.release.value = 0.35;
    master.connect(compressor);
    compressor.connect(context.destination);

    const droneFilter = context.createBiquadFilter();
    droneFilter.type = "lowpass";
    droneFilter.frequency.value = 540;
    droneFilter.Q.value = 0.45;
    const droneGain = context.createGain();
    droneGain.gain.value = 0.115;
    droneFilter.connect(droneGain);
    droneGain.connect(master);

    [[55,"sine",0.52],[82.41,"sine",0.20],[110,"triangle",0.075],[164.81,"sine",0.018]].forEach(([frequency,type,level]) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      gain.gain.value = level;
      oscillator.connect(gain);
      gain.connect(droneFilter);
      oscillator.start();
    });

    const lfo = context.createOscillator();
    const lfoGain = context.createGain();
    lfo.frequency.value = 0.105;
    lfoGain.gain.value = 0.018;
    lfo.connect(lfoGain);
    lfoGain.connect(droneGain.gain);
    lfo.start();

    const noteBus = context.createGain();
    noteBus.gain.value = 0.72;
    const reverb = makeReverb(context);
    const wet = context.createGain();
    wet.gain.value = 0.2;
    noteBus.connect(master);
    noteBus.connect(reverb);
    reverb.connect(wet);
    wet.connect(master);
    context.casefileNoteBus = noteBus;
  }

  function playNote(frequency, accent = 1) {
    if (!context || !context.casefileNoteBus || !frequency) return;
    const now = context.currentTime;
    const voice = context.createOscillator();
    const overtone = context.createOscillator();
    const envelope = context.createGain();
    const overtoneEnvelope = context.createGain();
    voice.type = "sine";
    voice.frequency.setValueAtTime(frequency, now);
    overtone.type = "triangle";
    overtone.frequency.setValueAtTime(frequency * 2.002, now);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(0.028 * accent, now + 0.72);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + 5.2);
    overtoneEnvelope.gain.setValueAtTime(0.0001, now);
    overtoneEnvelope.gain.exponentialRampToValueAtTime(0.0045 * accent, now + 0.9);
    overtoneEnvelope.gain.exponentialRampToValueAtTime(0.0001, now + 4.1);
    voice.connect(envelope);
    overtone.connect(overtoneEnvelope);
    envelope.connect(context.casefileNoteBus);
    overtoneEnvelope.connect(context.casefileNoteBus);
    voice.start(now);
    overtone.start(now);
    voice.stop(now + 5.3);
    overtone.stop(now + 4.2);
  }

  function scheduleNextNote() {
    const frequency = motif[step % motif.length];
    if (frequency) playNote(frequency, step % 8 === 4 ? 0.82 : 1);
    if (step % 8 === 0) playNote(110, 0.38);
    step++;
  }

  async function startMusic() {
    if (!AudioEngine) {
      toggle.disabled = true;
      setStatus(false, "AUDIO UNAVAILABLE");
      return;
    }
    try {
      initAudio();
      if (suspendTimer) { clearTimeout(suspendTimer); suspendTimer = null; }
      await context.resume();
      const now = context.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(volume * 0.62, now + 2.1);
      step = 0;
      scheduleNextNote();
      if (loopTimer) clearInterval(loopTimer);
      loopTimer = window.setInterval(scheduleNextNote, 2300);
      setStatus(true);
    } catch (error) {
      console.warn("CASEFILE ambience could not start:", error);
      setStatus(false, "AUDIO BLOCKED");
    }
  }

  function stopMusic() {
    if (!context || !master) { setStatus(false); return; }
    if (loopTimer) { clearInterval(loopTimer); loopTimer = null; }
    const now = context.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(0, now + 0.75);
    setStatus(false);
    if (suspendTimer) clearTimeout(suspendTimer);
    suspendTimer = window.setTimeout(() => {
      if (!playing && context) context.suspend();
    }, 850);
  }

  toggle.addEventListener("click", () => playing ? stopMusic() : startMusic());
  volumeControl.addEventListener("input", () => {
    volume = Number(volumeControl.value) / 100;
    try { localStorage.setItem("casefile-ambience-volume", String(volume)); } catch {}
    if (context && master && playing) master.gain.setTargetAtTime(volume * 0.62, context.currentTime, 0.16);
  });

  try {
    const saved = localStorage.getItem("casefile-ambience-volume");
    if (saved !== null && Number.isFinite(Number(saved))) {
      volume = Math.max(0, Math.min(1, Number(saved)));
      volumeControl.value = String(Math.round(volume * 100));
    }
  } catch {}

  if (!AudioEngine) {
    toggle.disabled = true;
    setStatus(false, "AUDIO UNAVAILABLE");
  }
})();