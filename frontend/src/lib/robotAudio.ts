"use client";

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctor();
  }
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

/**
 * Formant-synthesized two-syllable robotic "Waaall... EEE!" voice cue.
 * Uses a sawtooth + triangle glottal carrier routed through parallel F1/F2 vocal formant filters
 * with gentle servo vibrato to capture WALL-E's warm mechanical accent.
 */
export function playWallEVoice(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime + 0.01;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.24, now);
    master.connect(ctx.destination);

    // Subtle mechanical vibrato LFO
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(28, now);
    lfoGain.gain.setValueAtTime(6.5, now);
    lfo.connect(lfoGain);
    lfo.start(now);
    lfo.stop(now + 0.65);

    const makeSyllable = (
      start: number,
      dur: number,
      pitchCurve: Array<[number, number]>,
      f1Curve: Array<[number, number]>,
      f2Curve: Array<[number, number]>,
      peakGain: number,
    ) => {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = "sawtooth";
      osc2.type = "triangle";

      osc1.frequency.setValueAtTime(pitchCurve[0][1], start);
      osc2.frequency.setValueAtTime(pitchCurve[0][1] * 0.5, start);
      for (const [offset, hz] of pitchCurve.slice(1)) {
        osc1.frequency.exponentialRampToValueAtTime(hz, start + offset);
        osc2.frequency.exponentialRampToValueAtTime(hz * 0.5, start + offset);
      }

      lfoGain.connect(osc1.frequency);

      const mix = ctx.createGain();
      mix.gain.setValueAtTime(0.0001, start);
      mix.gain.linearRampToValueAtTime(peakGain, start + 0.035);
      mix.gain.setValueAtTime(peakGain * 0.92, start + dur * 0.72);
      mix.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      const f1 = ctx.createBiquadFilter();
      f1.type = "bandpass";
      f1.Q.setValueAtTime(5.2, start);
      f1.frequency.setValueAtTime(f1Curve[0][1], start);
      for (const [offset, hz] of f1Curve.slice(1)) {
        f1.frequency.exponentialRampToValueAtTime(hz, start + offset);
      }

      const f2 = ctx.createBiquadFilter();
      f2.type = "bandpass";
      f2.Q.setValueAtTime(6.5, start);
      f2.frequency.setValueAtTime(f2Curve[0][1], start);
      for (const [offset, hz] of f2Curve.slice(1)) {
        f2.frequency.exponentialRampToValueAtTime(hz, start + offset);
      }

      const f1Gain = ctx.createGain();
      f1Gain.gain.setValueAtTime(1.15, start);
      const f2Gain = ctx.createGain();
      f2Gain.gain.setValueAtTime(0.85, start);

      osc1.connect(mix);
      osc2.connect(mix);
      mix.connect(f1);
      mix.connect(f2);
      f1.connect(f1Gain);
      f2.connect(f2Gain);
      f1Gain.connect(master);
      f2Gain.connect(master);

      osc1.start(start);
      osc2.start(start);
      osc1.stop(start + dur + 0.03);
      osc2.stop(start + dur + 0.03);
    };

    // Syllable 1: "Waaall-" (warm rising robotic vowel wah -> aw -> l)
    makeSyllable(
      now,
      0.27,
      [
        [0, 175],
        [0.09, 238],
        [0.2, 255],
        [0.27, 215],
      ],
      [
        [0, 340],
        [0.11, 670],
        [0.27, 460],
      ],
      [
        [0, 740],
        [0.12, 1120],
        [0.27, 860],
      ],
      0.95,
    );

    // Syllable 2: "-EEE!" (bright curious ascending robot chirp)
    makeSyllable(
      now + 0.31,
      0.28,
      [
        [0, 305],
        [0.13, 445],
        [0.28, 392],
      ],
      [
        [0, 300],
        [0.28, 320],
      ],
      [
        [0, 2150],
        [0.14, 2550],
        [0.28, 2320],
      ],
      0.9,
    );
  } catch {
    // AudioContext blocked or unsupported
  }
}

/** Subtle hydraulic mechanical crunch when WALL-E compacts a row into a cube. */
export function playCrushSound(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.01;

    [0, 0.16, 0.32].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      const base = 115 - idx * 14;
      osc.frequency.setValueAtTime(base, now + offset);
      osc.frequency.exponentialRampToValueAtTime(48, now + offset + 0.11);

      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.linearRampToValueAtTime(0.11, now + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.12);

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(420, now + offset);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.14);
    });
  } catch {
    // ignore
  }
}

/** Sleek futuristic melodic chime when EVE swoops down and flies away with the cube. */
export function playEveSwoopSound(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.01;

    const notes = [
      { t: 0.0, f1: 680, f2: 1020, d: 0.18 },
      { t: 0.14, f1: 1020, f2: 1380, d: 0.22 },
      { t: 0.42, f1: 920, f2: 1860, d: 0.34 },
    ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(n.f1, now + n.t);
      osc.frequency.exponentialRampToValueAtTime(n.f2, now + n.t + n.d);

      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.linearRampToValueAtTime(0.12, now + n.t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    }
  } catch {
    // ignore
  }
}

/** Gentle upward chime when the user puts a compacted cube back into the ledger. */
export function playRestoreChime(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.01;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.16);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  } catch {
    // ignore
  }
}

/** Cute tiny metallic clink-bounce when WALL-E's waving hand drops off. */
export function playHandClinkSound(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.01;

    [
      { t: 0, f: 1180, d: 0.09, g: 0.09 },
      { t: 0.11, f: 860, d: 0.08, g: 0.065 },
      { t: 0.2, f: 980, d: 0.06, g: 0.04 },
    ].forEach((hit) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(hit.f, now + hit.t);
      osc.frequency.exponentialRampToValueAtTime(hit.f * 0.62, now + hit.t + hit.d);
      gain.gain.setValueAtTime(0.0001, now + hit.t);
      gain.gain.linearRampToValueAtTime(hit.g, now + hit.t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + hit.t + hit.d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + hit.t);
      osc.stop(now + hit.t + hit.d + 0.01);
    });
  } catch {
    // ignore
  }
}

/** Tiny playful skitter chirp when Hal the cockroach pops out. */
export function playHalChirpSound(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.01;
    [0, 0.07].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(1600 + i * 260, now + offset);
      osc.frequency.exponentialRampToValueAtTime(2200 + i * 240, now + offset + 0.045);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.linearRampToValueAtTime(0.055, now + offset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.06);
    });
  } catch {
    // ignore
  }
}
