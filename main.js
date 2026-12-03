/* Puls-Beat: plain JavaScript, the documented HypeRate API and Web Audio. */
(function () {
  'use strict';

  const api = window.hyperate;
  const SIGNAL_TIMEOUT_MS = 60000;
  const LOOKAHEAD_SECONDS = 0.15;
  const DEFAULTS = {
    threshold: 100, fullVolumeAt: 140, minVolume: 8, maxVolume: 35, masterVolume: 100,
    fadeSeconds: 2, muted: false, test: false
  };

  let settings = Object.assign({}, DEFAULTS);
  let latest = null;
  let ready = false;
  let pending = [];
  let context = null;
  let master = null;
  let heartbeat = null;
  let audioFailed = false;
  let resumePending = false;
  let lastResumeAt = -Infinity;
  let audioWarning = false;
  let lastBeatAt = null;
  let nextBeatAt = null;
  let lastRate = null;
  let playing = false;
  let timer = null;
  let disposed = false;
  const sources = new Set();
  let envelope = { start: 0, target: 0, at: 0, tau: 1 };

  function number(value, fallback, min, max) {
    if (value === '' || value === null || typeof value === 'boolean') return fallback;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
  }

  function normalize(values) {
    const input = Object.assign({}, DEFAULTS, values || {});
    const maxVolume = number(input.maxVolume, DEFAULTS.maxVolume, 0, 100);
    return {
      threshold: number(input.threshold, DEFAULTS.threshold, 40, 220),
      fullVolumeAt: number(input.fullVolumeAt, DEFAULTS.fullVolumeAt, 40, 250),
      minVolume: number(input.minVolume, DEFAULTS.minVolume, 0, 100),
      maxVolume: maxVolume,
      masterVolume: number(input.masterVolume, DEFAULTS.masterVolume, 0, 200),
      fadeSeconds: number(input.fadeSeconds, DEFAULTS.fadeSeconds, 0.2, 5),
      muted: input.muted === true,
      test: input.test === true
    };
  }

  function currentBpm(now) {
    if (settings.muted) return null;
    if (settings.test) return Math.max(120, settings.threshold + 10);
    if (!latest || now < latest.at || now - latest.at >= SIGNAL_TIMEOUT_MS) return null;
    return latest.bpm;
  }

  function volumeFor(bpm) {
    if (bpm === null || bpm < settings.threshold) return 0;
    const span = settings.fullVolumeAt - settings.threshold;
    const fraction = span <= 0 ? 1 : Math.min(1, (bpm - settings.threshold) / span);
    const minimum = Math.min(settings.minVolume, settings.maxVolume);
    const pulseVolume = (minimum + fraction * (settings.maxVolume - minimum)) / 100;
    // Scale the whole pulse-driven curve; keep headroom in the synthesized buffer.
    return Math.min(1, pulseVolume * settings.masterVolume / 100);
  }

  function makeHeartbeat(audio) {
    // One original, locally synthesized lub-dub pair = one heartbeat cycle.
    // It is replayed at a fixed pitch; only the interval between cycles changes.
    const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.23), audio.sampleRate);
    const samples = buffer.getChannelData(0);
    let seed = 37521;
    let noise = 0;
    let peak = 0;
    for (let i = 0; i < samples.length; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      noise = noise * 0.975 + ((seed / 4294967296) * 2 - 1) * 0.025;
      const time = i / audio.sampleRate;
      let sample = 0;
      const starts = [0.004, 0.124];
      for (let part = 0; part < 2; part += 1) {
        const t = time - starts[part];
        const length = part === 0 ? 0.105 : 0.09;
        if (t <= 0 || t >= length) continue;
        const phase = 2 * Math.PI * (48 * t + 0.72 * (1 - Math.exp(-t / 0.025)));
        const shape = (1 - Math.exp(-t / 0.004)) * Math.exp(-t / 0.035) * Math.pow(1 - t / length, 2);
        const body = Math.sin(phase) + 0.22 * Math.sin(phase * 1.8) + noise * 0.3;
        sample += body * shape * (part === 0 ? 1 : 0.65);
      }
      samples[i] = sample;
      peak = Math.max(peak, Math.abs(sample));
    }
    if (peak > 0) {
      for (let i = 0; i < samples.length; i += 1) samples[i] *= 0.72 / peak;
    }
    return buffer;
  }

  function warnAudio() {
    if (audioWarning) return;
    audioWarning = true;
    api.log('Ton ist noch nicht verfügbar. Bitte die Sound-Berechtigung bestätigen und das Addon gegebenenfalls neu starten.');
  }

  function ensureAudio(now) {
    if (audioFailed || disposed) return false;
    if (!context) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) throw new Error('Web Audio fehlt');
        context = new AudioContext();
        master = context.createGain();
        master.gain.setValueAtTime(0, context.currentTime);
        master.connect(context.destination);
        heartbeat = makeHeartbeat(context);
        context.addEventListener('statechange', function () {
          if (disposed) return;
          stopFutureBeats();
          if (context.state === 'running') {
            audioWarning = false;
          } else if (context.state !== 'closed') {
            changeGain(0, true);
          }
        });
      } catch (error) {
        audioFailed = true;
        api.log('Web Audio konnte nicht gestartet werden. Bitte das Addon neu starten und die Sound-Berechtigung prüfen.');
        return false;
      }
    }
    if (context.state === 'closed') {
      audioFailed = true;
      warnAudio();
      return false;
    }
    if (context.state !== 'running') {
      if (resumePending && now - lastResumeAt >= 2000) warnAudio();
      if (!resumePending && (now < lastResumeAt || now - lastResumeAt >= 5000)) {
        lastResumeAt = now;
        resumePending = true;
        context.resume().then(function () {
          if (context.state !== 'running') warnAudio();
        }).catch(warnAudio).finally(function () {
          resumePending = false;
        });
      }
      return false;
    }
    return true;
  }

  function gainAt(at) {
    return envelope.target + (envelope.start - envelope.target) *
      Math.exp(-Math.max(0, at - envelope.at) / envelope.tau);
  }

  function changeGain(target, release) {
    if (!master || envelope.target === target) return;
    const at = context.currentTime;
    const value = gainAt(at);
    const tau = release ? 0.035 : settings.fadeSeconds / 3;
    master.gain.cancelScheduledValues(at);
    master.gain.setValueAtTime(value, at);
    master.gain.setTargetAtTime(target, at, tau);
    envelope = { start: value, target: target, at: at, tau: tau };
  }

  function stopFutureBeats() {
    if (!context) return;
    const now = context.currentTime;
    sources.forEach(function (item) {
      if (item.at > now) {
        try { item.node.stop(); } catch (error) { /* Already ended. */ }
        item.node.disconnect();
        sources.delete(item);
      }
    });
    playing = false;
    lastBeatAt = null;
    nextBeatAt = null;
    lastRate = null;
  }

  function scheduleBeat(at) {
    const node = context.createBufferSource();
    node.buffer = heartbeat;
    node.connect(master);
    const item = { node: node, at: at };
    sources.add(item);
    node.onended = function () {
      node.disconnect();
      sources.delete(item);
    };
    node.start(at);
  }

  function pump() {
    if (!ready || disposed) return;
    const now = Date.now();
    const bpm = currentBpm(now);
    const target = volumeFor(bpm);
    if (target <= 0) {
      changeGain(0, true);
      if (playing) stopFutureBeats();
      return;
    }
    if (!ensureAudio(now)) return;
    changeGain(target, false);

    const audioNow = context.currentTime;
    const period = 60 / bpm;
    if (!playing || lastBeatAt === null) {
      nextBeatAt = audioNow + 0.015;
    } else if (lastRate !== bpm) {
      // The newest BPM sets the next interval; there is no speed multiplier.
      nextBeatAt = lastBeatAt + period;
    }
    if (nextBeatAt < audioNow + 0.005) {
      // After a delayed timer/sleep, skip missed cycles instead of playing a burst.
      nextBeatAt = audioNow + 0.015;
    }
    lastRate = bpm;
    playing = true;

    while (nextBeatAt < audioNow + LOOKAHEAD_SECONDS) {
      scheduleBeat(nextBeatAt);
      lastBeatAt = nextBeatAt;
      nextBeatAt += period;
    }
  }

  function applySettings(values) {
    const previous = settings;
    settings = normalize(Object.assign({}, settings, values || {}));
    if (settings.test !== previous.test) {
      latest = null;
      stopFutureBeats();
      changeGain(0, true);
      if (settings.test) {
        api.log('Test: ' + Math.max(120, settings.threshold + 10) + ' BPM. Test ausschalten für echte Pulsdaten.');
      }
    }
    pump();
  }

  function handlePulse(event, at) {
    if (!event || typeof event.bpm !== 'number' || !Number.isFinite(event.bpm) ||
        event.bpm < 20 || event.bpm > 300) return;
    latest = { bpm: event.bpm, at: at };
    // Simulated events from Try it out are deliberately handled like real samples.
    pump();
  }

  api.on('heartRate', function (event) {
    const at = Date.now();
    if (!ready) pending.push({ type: 'pulse', event: event, at: at });
    else handlePulse(event, at);
  });
  api.on('settings', function (values) {
    if (!ready) pending.push({ type: 'settings', values: values });
    else applySettings(values);
  });

  function dispose() {
    disposed = true;
    if (timer !== null) clearInterval(timer);
    sources.forEach(function (item) {
      try { item.node.stop(); } catch (error) { /* Already ended. */ }
      item.node.disconnect();
    });
    sources.clear();
    if (context && context.state !== 'closed') void context.close().catch(function () {});
  }
  window.addEventListener('pagehide', dispose);

  api.settings.get().then(function (values) {
    applySettings(values);
  }).catch(function () {
    api.log('Einstellungen konnten nicht geladen werden. Standardwerte werden verwendet.');
  }).then(function () {
    if (disposed) return;
    ready = true;
    const events = pending;
    pending = [];
    events.forEach(function (item) {
      if (item.type === 'pulse') handlePulse(item.event, item.at);
      else applySettings(item.values);
    });
    pump();
    // Audio-clock scheduling keeps beats accurate between irregular sensor updates.
    timer = setInterval(pump, 50);
  });
}());
