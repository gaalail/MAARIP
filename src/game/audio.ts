// Synthesized Web Audio API sound effects for turn-based tactical combat

let audioCtx: AudioContext | null = null;
let muted = false;

export function setSoundMuted(value: boolean): void {
  muted = value;
}

export function isSoundMuted(): boolean {
  return muted;
}

function getContext(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    audioCtx = new AudioCtor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freqStart: number,
  freqEnd: number,
  durationSec: number,
  type: OscillatorType,
  gainPeak: number,
  delaySec = 0,
): void {
  const ctx = getContext();
  if (!ctx) return;
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(40, freqStart), now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.015, durationSec * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

function playNoiseBurst(durationSec: number, gainPeak: number, filterHz = 900, delaySec = 0): void {
  const ctx = getContext();
  if (!ctx) return;
  const bufferSize = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterHz;
  const gain = ctx.createGain();
  const now = ctx.currentTime + delaySec;
  gain.gain.setValueAtTime(gainPeak, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(now);
}

export function playClick(): void {
  playTone(620, 480, 0.045, 'triangle', 0.06);
}

export function playTurn(): void {
  playTone(440, 660, 0.09, 'sine', 0.05);
}

export function playAttack(kind: 'melee' | 'ranged' | 'energy' = 'melee'): void {
  if (kind === 'energy') {
    playTone(920, 210, 0.16, 'sawtooth', 0.07);
    playTone(640, 140, 0.18, 'square', 0.04, 0.02);
  } else if (kind === 'ranged') {
    playTone(720, 180, 0.12, 'triangle', 0.08);
    playNoiseBurst(0.09, 0.06, 2200);
  } else {
    playNoiseBurst(0.11, 0.1, 700);
    playTone(170, 58, 0.12, 'sawtooth', 0.09);
  }
}

export function playCrit(): void {
  playNoiseBurst(0.14, 0.12, 1600);
  playTone(220, 55, 0.16, 'sawtooth', 0.11);
  playTone(880, 1320, 0.18, 'triangle', 0.08, 0.03);
}

export function playBlock(): void {
  playTone(300, 190, 0.09, 'square', 0.06);
}

export function playBuff(): void {
  playTone(440, 554, 0.1, 'sine', 0.07, 0);
  playTone(554, 659, 0.1, 'sine', 0.07, 0.06);
  playTone(659, 880, 0.14, 'triangle', 0.08, 0.12);
}

export function playHeal(): void {
  playTone(523, 659, 0.12, 'sine', 0.07, 0);
  playTone(659, 784, 0.16, 'sine', 0.07, 0.08);
}

export function playVictory(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, idx) => {
    playTone(n, n, idx === notes.length - 1 ? 0.36 : 0.14, 'triangle', 0.09, idx * 0.11);
  });
}

export function playDefeat(): void {
  playTone(330, 293, 0.18, 'sawtooth', 0.06, 0);
  playTone(261, 196, 0.32, 'sawtooth', 0.06, 0.18);
}
