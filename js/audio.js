(function () {
  "use strict";

  let ctx = null;
  let enabled = true;

  function ensureCtx() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration, type = "sine", gainVal = 0.06, delay = 0) {
    const audio = ensureCtx();
    if (!audio) return;
    try {
      const now = audio.currentTime + delay;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch (_) {
      // Ignore audio errors safely
    }
  }

  window.TTSAudio = {
    setEnabled(val) {
      enabled = Boolean(val);
    },
    isEnabled() {
      return enabled;
    },
    tap() {
      tone(520, 0.045, "triangle", 0.035);
    },
    erase() {
      tone(300, 0.05, "sine", 0.03);
    },
    hint() {
      tone(660, 0.09, "sine", 0.05, 0);
      tone(880, 0.14, "sine", 0.05, 0.07);
    },
    wordSolved() {
      tone(523.25, 0.1, "triangle", 0.055, 0);
      tone(659.25, 0.1, "triangle", 0.055, 0.07);
      tone(783.99, 0.16, "triangle", 0.06, 0.14);
    },
    error() {
      tone(220, 0.11, "sawtooth", 0.03, 0);
      tone(185, 0.14, "sawtooth", 0.028, 0.08);
    },
    win() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => tone(n, 0.22, "triangle", 0.07, idx * 0.1));
    },
  };
})();

