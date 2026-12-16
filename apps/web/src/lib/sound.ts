/**
 * Lightweight Web Audio synthesizer for match feedback sounds.
 * No external audio files required; respects mute flag in localStorage.
 */

const STORAGE_KEY = 'wf:muted';

let ctx: AudioContext | null = null;
let mutedCache: boolean | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
  }
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
  return ctx;
}

export function isMuted(): boolean {
  if (mutedCache !== null) return mutedCache;
  if (typeof window === 'undefined') return false;
  mutedCache = window.localStorage.getItem(STORAGE_KEY) === '1';
  return mutedCache;
}

export function setMuted(muted: boolean) {
  mutedCache = muted;
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
  }
}

function tone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  delay = 0,
  endFreq?: number,
) {
  if (isMuted()) return;
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export const sfx = {
  key() {
    tone(520 + Math.random() * 80, 0.035, 'triangle', 0.025);
  },
  accept(scored: boolean) {
    if (scored) {
      tone(587.33, 0.11, 'triangle', 0.08, 0); // D5
      tone(880, 0.18, 'triangle', 0.09, 0.07); // A5
    } else {
      tone(523.25, 0.12, 'sine', 0.06, 0); // C5
      tone(659.25, 0.14, 'sine', 0.06, 0.06); // E5
    }
  },
  reject() {
    tone(190, 0.14, 'sawtooth', 0.06, 0, 120);
  },
  tick(urgent = false) {
    tone(urgent ? 880 : 620, 0.05, 'sine', urgent ? 0.055 : 0.03);
  },
  roundStart(suddenDeath: boolean) {
    if (suddenDeath) {
      tone(440, 0.1, 'sawtooth', 0.05, 0);
      tone(660, 0.14, 'sawtooth', 0.06, 0.09);
    } else {
      tone(440, 0.08, 'sine', 0.045, 0);
      tone(554.37, 0.1, 'sine', 0.045, 0.06);
    }
  },
  hpLost() {
    tone(220, 0.22, 'sawtooth', 0.07, 0, 95);
  },
  victory() {
    tone(523.25, 0.14, 'triangle', 0.08, 0);
    tone(659.25, 0.14, 'triangle', 0.08, 0.1);
    tone(783.99, 0.16, 'triangle', 0.09, 0.2);
    tone(1046.5, 0.34, 'triangle', 0.1, 0.32);
  },
  defeat() {
    tone(392, 0.18, 'triangle', 0.07, 0);
    tone(349.23, 0.18, 'triangle', 0.07, 0.14);
    tone(293.66, 0.32, 'triangle', 0.07, 0.28);
  },
};
