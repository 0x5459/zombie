import { PhaseType } from '../config/constants';

class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceOscA: OscillatorNode | null = null;
  private ambienceOscB: OscillatorNode | null = null;
  private ambienceFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private currentPhase: PhaseType = 'day';

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.42;
      this.masterGain.connect(this.ctx.destination);
      this.createNoiseBuffer();
      this.startAmbience();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.2;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private startAmbience(): void {
    if (!this.ctx || !this.masterGain) return;
    this.ambienceGain = this.ctx.createGain();
    this.ambienceGain.gain.value = 0.045;

    this.ambienceFilter = this.ctx.createBiquadFilter();
    this.ambienceFilter.type = 'lowpass';
    this.ambienceFilter.frequency.value = 240;

    this.ambienceOscA = this.ctx.createOscillator();
    this.ambienceOscA.type = 'sine';
    this.ambienceOscA.frequency.value = 110;

    this.ambienceOscB = this.ctx.createOscillator();
    this.ambienceOscB.type = 'triangle';
    this.ambienceOscB.frequency.value = 165;

    this.ambienceOscA.connect(this.ambienceFilter);
    this.ambienceOscB.connect(this.ambienceFilter);
    this.ambienceFilter.connect(this.ambienceGain);
    this.ambienceGain.connect(this.masterGain);

    this.ambienceOscA.start();
    this.ambienceOscB.start();
    this.applyPhaseAmbience(this.currentPhase);
  }

  public setPhaseAmbience(phase: PhaseType): void {
    this.currentPhase = phase;
    this.applyPhaseAmbience(phase);
  }

  private applyPhaseAmbience(phase: PhaseType): void {
    if (!this.ctx || !this.ambienceOscA || !this.ambienceOscB || !this.ambienceGain || !this.ambienceFilter) return;
    const now = this.ctx.currentTime;
    if (phase === 'day') {
      this.ambienceOscA.frequency.setTargetAtTime(146.8, now, 0.8); // warm D3
      this.ambienceOscB.frequency.setTargetAtTime(220, now, 0.8); // A3
      this.ambienceFilter.frequency.setTargetAtTime(260, now, 0.8);
      this.ambienceGain.gain.setTargetAtTime(0.035, now, 0.8);
    } else if (phase === 'dusk') {
      this.ambienceOscA.frequency.setTargetAtTime(110, now, 0.5);
      this.ambienceOscB.frequency.setTargetAtTime(164.8, now, 0.5);
      this.ambienceFilter.frequency.setTargetAtTime(300, now, 0.5);
      this.ambienceGain.gain.setTargetAtTime(0.055, now, 0.5);
    } else if (phase === 'night') {
      this.ambienceOscA.frequency.setTargetAtTime(65.4, now, 0.6); // C2 brooding
      this.ambienceOscB.frequency.setTargetAtTime(92.5, now, 0.6); // tritone F#2 tension
      this.ambienceFilter.frequency.setTargetAtTime(185, now, 0.6);
      this.ambienceGain.gain.setTargetAtTime(0.075, now, 0.6);
    } else {
      // overtime boss showdown
      this.ambienceOscA.frequency.setTargetAtTime(73.4, now, 0.4);
      this.ambienceOscB.frequency.setTargetAtTime(110, now, 0.4);
      this.ambienceFilter.frequency.setTargetAtTime(340, now, 0.4);
      this.ambienceGain.gain.setTargetAtTime(0.095, now, 0.4);
    }
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType = 'triangle',
    gainVal = 0.2,
    delaySec = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + durationSec);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  private playNoise(durationSec: number, filterFreq: number, gainVal: number, filterType: BiquadFilterType = 'bandpass'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + durationSec + 0.02);
  }

  public chop(): void {
    const pitch = 175 + Math.random() * 55;
    this.playTone(pitch, pitch * 0.45, 0.085, 'triangle', 0.28);
    this.playNoise(0.065, 1100 + Math.random() * 400, 0.18, 'bandpass');
  }

  public treeFall(): void {
    this.playTone(130, 42, 0.28, 'sawtooth', 0.22);
    this.playNoise(0.26, 480, 0.26, 'lowpass');
  }

  public woodPickup(): void {
    const base = 520 + Math.random() * 140;
    this.playTone(base, base * 1.32, 0.075, 'sine', 0.14);
  }

  public padTick(progress: number): void {
    const freq = 260 + progress * 380;
    this.playTone(freq, freq * 1.12, 0.055, 'triangle', 0.13);
  }

  public padActivate(): void {
    this.playTone(330, 330, 0.12, 'triangle', 0.24, 0);
    this.playTone(440, 440, 0.14, 'triangle', 0.24, 0.07);
    this.playTone(660, 660, 0.24, 'sine', 0.28, 0.14);
  }

  public swing(rarity: number): void {
    const freq = 620 + rarity * 95;
    this.playNoise(0.1, freq, 0.16, 'bandpass');
    if (rarity >= 4) {
      this.playTone(260 + rarity * 45, 130, 0.12, 'sawtooth', 0.09);
    }
  }

  public hitZombie(): void {
    const p = 135 + Math.random() * 40;
    this.playTone(p, 58, 0.075, 'square', 0.14);
    this.playNoise(0.05, 800, 0.12, 'bandpass');
  }

  public lightning(): void {
    this.playTone(1350, 380, 0.14, 'sawtooth', 0.16);
    this.playNoise(0.11, 2800, 0.16, 'highpass');
  }

  public arrowShoot(): void {
    this.playTone(880, 360, 0.065, 'triangle', 0.1);
    this.playNoise(0.045, 2200, 0.07, 'highpass');
  }

  public trapTrigger(): void {
    this.playTone(220, 95, 0.08, 'sawtooth', 0.11);
  }

  public weaponDrop(rarity: number): void {
    const notes = rarity >= 5 ? [523, 659, 784, 1046] : rarity >= 4 ? [440, 554, 659, 880] : [392, 523, 659];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.02, 0.22, 'sine', 0.22, idx * 0.065);
    });
  }

  public weaponEquip(rarity: number): void {
    const base = 360 + rarity * 65;
    this.playTone(base, base * 1.5, 0.16, 'triangle', 0.24, 0);
    this.playTone(base * 1.5, base * 2, 0.24, 'sine', 0.26, 0.08);
  }

  public dash(): void {
    this.playNoise(0.13, 1400, 0.2, 'bandpass');
    this.playTone(340, 180, 0.11, 'sine', 0.14);
  }

  public playerHurt(): void {
    this.playTone(190, 75, 0.14, 'sawtooth', 0.24);
  }

  public playerDown(): void {
    this.playTone(240, 95, 0.35, 'sawtooth', 0.28, 0);
    this.playTone(160, 60, 0.45, 'triangle', 0.26, 0.14);
  }

  public duskWarning(): void {
    this.playTone(311, 293, 0.42, 'triangle', 0.22, 0);
    this.playTone(233, 220, 0.55, 'triangle', 0.2, 0.24);
  }

  public nightHorn(): void {
    this.playTone(116.5, 110, 0.75, 'sawtooth', 0.22, 0);
    this.playTone(87.3, 82.4, 0.9, 'triangle', 0.24, 0.12);
  }

  public dawnSunrise(): void {
    [392, 493.8, 587.3, 784].forEach((freq, i) => {
      this.playTone(freq, freq * 1.01, 0.45, 'sine', 0.2, i * 0.09);
    });
  }

  public bossRoar(): void {
    this.playTone(110, 48, 0.85, 'sawtooth', 0.34, 0);
    this.playNoise(0.65, 320, 0.28, 'lowpass');
  }

  public victory(): void {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
      this.playTone(freq, freq, 0.42, 'triangle', 0.24, i * 0.1);
    });
  }

  public defeat(): void {
    [293.66, 261.63, 220, 164.81].forEach((freq, i) => {
      this.playTone(freq, freq * 0.96, 0.4, 'sawtooth', 0.2, i * 0.16);
    });
  }
}

export const soundManager = new SoundManager();
