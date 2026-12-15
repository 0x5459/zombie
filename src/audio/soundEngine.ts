/**
 * Zero-dependency Web Audio API procedural SFX + 4-stage Adaptive Chiptune BGM Engine.
 * Stages: 'title' | 'day' | 'dusk' | 'night' | 'boss'
 */
export type MusicMood = 'title' | 'day' | 'dusk' | 'night' | 'boss';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private bgmVolume = 0.42;
  private sfxVolume = 0.65;

  private mood: MusicMood = 'title';
  private seqStep = 0;
  private seqTimer: number | null = null;
  private unlocked = false;

  unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.bgmGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applyVolumes();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.unlocked = true;
      this.startSequencer();
    } catch {
      // Headless or audio-restricted browser environment
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = ctx.sampleRate * 1.2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private applyVolumes(): void {
    if (!this.masterGain || !this.sfxGain || !this.bgmGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.02);
    this.bgmGain.gain.setTargetAtTime(this.bgmVolume, now, 0.05);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolumes();
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setBgmVolume(v: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, v));
    this.applyVolumes();
  }

  setSfxVolume(v: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    this.applyVolumes();
  }

  getVolumes(): { bgm: number; sfx: number; muted: boolean } {
    return { bgm: this.bgmVolume, sfx: this.sfxVolume, muted: this.muted };
  }

  setMood(mood: MusicMood): void {
    if (this.mood === mood) return;
    this.mood = mood;
    if (this.unlocked) {
      this.restartSequencer();
    }
  }

  private startSequencer(): void {
    this.restartSequencer();
  }

  private restartSequencer(): void {
    if (this.seqTimer !== null) {
      window.clearInterval(this.seqTimer);
      this.seqTimer = null;
    }
    const stepMs =
      this.mood === 'boss' ? 128 : this.mood === 'night' ? 152 : this.mood === 'dusk' ? 185 : this.mood === 'day' ? 215 : 270;
    this.seqTimer = window.setInterval(() => this.tickMusic(), stepMs);
  }

  private playTone(
    dest: AudioNode,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    gainPeak: number,
    delay = 0,
  ): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(28, freqStart), now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(28, freqEnd), now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.015, duration * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(
    dest: AudioNode,
    duration: number,
    gainPeak: number,
    filterType: BiquadFilterType,
    filterFreq: number,
    delay = 0,
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainPeak, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  private midiToHz(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  private tickMusic(): void {
    if (!this.ctx || !this.bgmGain || this.muted || this.ctx.state !== 'running') return;
    const s = this.seqStep++ % 32;

    if (this.mood === 'title') {
      // Dark folk hearth arpeggio (D minor)
      const arp = [50, 57, 62, 65, 64, 62, 57, 53, 48, 55, 60, 64, 62, 60, 55, 52];
      if (s % 2 === 0) {
        const note = arp[(s / 2) % arp.length]!;
        this.playTone(this.bgmGain, 'triangle', this.midiToHz(note), this.midiToHz(note), 0.42, 0.14);
      }
      if (s % 8 === 0) {
        const bass = s < 16 ? 38 : 36;
        this.playTone(this.bgmGain, 'sine', this.midiToHz(bass), this.midiToHz(bass), 1.4, 0.16);
      }
      if (s % 4 === 0) {
        this.playNoise(this.bgmGain, 0.06, 0.022, 'bandpass', 1100); // soft campfire crackle
      }
      return;
    }

    if (this.mood === 'day') {
      // Crisp Nordic folk pluck in D Dorian
      const melody = [62, 0, 65, 67, 69, 0, 67, 65, 64, 0, 62, 60, 62, 0, 57, 0, 62, 0, 69, 72, 74, 0, 72, 69, 67, 0, 65, 64, 62, 0, 0, 0];
      const bassLine = [38, 38, 45, 45, 43, 43, 41, 41];
      const m = melody[s]!;
      if (m > 0) {
        this.playTone(this.bgmGain, 'triangle', this.midiToHz(m), this.midiToHz(m), 0.28, 0.13);
      }
      if (s % 4 === 0) {
        const b = bassLine[Math.floor(s / 4) % bassLine.length]!;
        this.playTone(this.bgmGain, 'sine', this.midiToHz(b), this.midiToHz(b), 0.65, 0.14);
      }
      return;
    }

    if (this.mood === 'dusk') {
      // Heartbeat pulse + ominous minor-second warning
      if (s % 4 === 0 || s % 4 === 1) {
        this.playTone(this.bgmGain, 'sine', 78, 46, 0.16, s % 4 === 0 ? 0.24 : 0.15);
      }
      const tense = [50, 51, 50, 57, 50, 51, 53, 51];
      if (s % 2 === 0) {
        const n = tense[(s / 2) % tense.length]!;
        this.playTone(this.bgmGain, 'square', this.midiToHz(n), this.midiToHz(n), 0.2, 0.055);
      }
      return;
    }

    if (this.mood === 'night') {
      // Driving 16-bit synth bass + war drums + eerie lead
      const bass = [38, 38, 45, 38, 41, 41, 43, 40, 38, 38, 46, 45, 43, 41, 40, 37];
      const bn = bass[s % bass.length]!;
      this.playTone(this.bgmGain, 'sawtooth', this.midiToHz(bn), this.midiToHz(bn), 0.13, 0.1);

      // Drums
      if (s % 4 === 0) this.playTone(this.bgmGain, 'sine', 120, 42, 0.12, 0.24);
      if (s % 4 === 2) this.playNoise(this.bgmGain, 0.08, 0.09, 'highpass', 1800);
      if (s % 2 === 1) this.playNoise(this.bgmGain, 0.03, 0.04, 'highpass', 4800);

      // Sparse haunted square motif
      const lead = [62, 0, 0, 65, 64, 0, 62, 0, 69, 0, 67, 0, 65, 64, 62, 0];
      const ln = lead[s % lead.length]!;
      if (ln > 0 && s >= 16) {
        this.playTone(this.bgmGain, 'square', this.midiToHz(ln), this.midiToHz(ln), 0.18, 0.055);
      }
      return;
    }

    // Boss: high-octane chiptune rock!
    const bossBass = [38, 38, 50, 38, 41, 41, 53, 41, 43, 43, 55, 43, 46, 45, 43, 40];
    const bossLead = [74, 0, 77, 76, 74, 72, 74, 0, 81, 0, 79, 77, 76, 77, 74, 0, 74, 76, 77, 81, 82, 0, 81, 79, 77, 76, 74, 72, 74, 0, 69, 0];
    this.playTone(this.bgmGain, 'sawtooth', this.midiToHz(bossBass[s % 16]!), this.midiToHz(bossBass[s % 16]!), 0.11, 0.12);
    const bl = bossLead[s]!;
    if (bl > 0) {
      this.playTone(this.bgmGain, 'square', this.midiToHz(bl), this.midiToHz(bl), 0.14, 0.085);
    }
    if (s % 2 === 0) this.playTone(this.bgmGain, 'sine', 145, 40, 0.1, 0.25);
    if (s % 4 === 2) this.playNoise(this.bgmGain, 0.09, 0.12, 'bandpass', 2200);
  }

  play(sound: string, pitch = 1.0, volume = 1.0): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const g = this.sfxGain;
    const p = Math.max(0.5, Math.min(2.2, pitch));
    const v = Math.max(0.1, Math.min(1.5, volume));

    switch (sound) {
      case 'chop':
        this.playNoise(g, 0.055, 0.22 * v, 'bandpass', 900 * p);
        this.playTone(g, 'triangle', 190 * p, 95 * p, 0.07, 0.24 * v);
        break;
      case 'tree_fall':
        this.playTone(g, 'sawtooth', 135 * p, 48, 0.22, 0.26 * v);
        this.playNoise(g, 0.24, 0.22 * v, 'lowpass', 650);
        break;
      case 'pickup_wood':
        this.playTone(g, 'triangle', 440 * p, 620 * p, 0.07, 0.16 * v);
        break;
      case 'pickup_soul':
        this.playTone(g, 'sine', 640 * p, 1180 * p, 0.14, 0.18 * v);
        break;
      case 'pickup_heal':
        this.playTone(g, 'triangle', 520, 780, 0.12, 0.2 * v);
        this.playTone(g, 'triangle', 780, 1040, 0.14, 0.16 * v, 0.07);
        break;
      case 'blade_hit':
        this.playNoise(g, 0.045, 0.14 * v, 'highpass', 1800 * p);
        this.playTone(g, 'square', 260 * p, 120 * p, 0.06, 0.11 * v);
        break;
      case 'enemy_die':
        this.playTone(g, 'sawtooth', 240 * p, 85 * p, 0.11, 0.16 * v);
        this.playTone(g, 'triangle', 420 * p, 630 * p, 0.09, 0.12 * v, 0.03);
        break;
      case 'lightning':
        this.playNoise(g, 0.12, 0.2 * v, 'bandpass', 3200);
        this.playTone(g, 'sawtooth', 1300, 260, 0.11, 0.16 * v);
        break;
      case 'frost_freeze':
        this.playTone(g, 'sine', 1100, 1650, 0.12, 0.16 * v);
        this.playNoise(g, 0.08, 0.12 * v, 'highpass', 4200);
        break;
      case 'dash':
        this.playNoise(g, 0.11, 0.18 * v, 'bandpass', 1600);
        this.playTone(g, 'triangle', 320, 140, 0.1, 0.14 * v);
        break;
      case 'perfect_dodge':
        this.playTone(g, 'sine', 520, 1320, 0.18, 0.28 * v);
        this.playTone(g, 'triangle', 880, 1760, 0.2, 0.22 * v, 0.05);
        break;
      case 'ult_cast':
        this.playTone(g, 'sawtooth', 220, 880, 0.32, 0.28 * v);
        this.playTone(g, 'square', 440, 1100, 0.35, 0.2 * v, 0.08);
        this.playNoise(g, 0.25, 0.22 * v, 'bandpass', 1200);
        break;
      case 'tower_shoot':
        this.playTone(g, 'triangle', 680 * p, 290 * p, 0.06, 0.12 * v);
        break;
      case 'mortar_fire':
        this.playTone(g, 'sine', 160, 58, 0.18, 0.26 * v);
        this.playNoise(g, 0.14, 0.18 * v, 'lowpass', 800);
        break;
      case 'explosion':
        this.playNoise(g, 0.28, 0.28 * v, 'lowpass', 520);
        this.playTone(g, 'sawtooth', 110, 36, 0.26, 0.25 * v);
        break;
      case 'spit':
        this.playTone(g, 'sine', 340, 180, 0.1, 0.14 * v);
        break;
      case 'wall_hit':
        this.playTone(g, 'triangle', 125 * p, 68, 0.09, 0.18 * v);
        break;
      case 'building_destroy':
        this.playNoise(g, 0.35, 0.3 * v, 'lowpass', 480);
        this.playTone(g, 'sawtooth', 150, 40, 0.34, 0.28 * v);
        break;
      case 'build_complete':
        this.playTone(g, 'triangle', 392, 523, 0.12, 0.22 * v);
        this.playTone(g, 'triangle', 523, 659, 0.16, 0.22 * v, 0.09);
        break;
      case 'build_upgrade':
        this.playTone(g, 'square', 392, 392, 0.1, 0.15 * v);
        this.playTone(g, 'square', 523, 523, 0.12, 0.16 * v, 0.08);
        this.playTone(g, 'square', 784, 784, 0.24, 0.18 * v, 0.16);
        break;
      case 'loot_rare':
      case 'loot_epic': {
        const notes = sound === 'loot_epic' ? [523, 659, 784, 1046] : [440, 554, 659];
        notes.forEach((n, idx) => this.playTone(g, 'triangle', n, n * 1.02, 0.18, 0.22 * v, idx * 0.07));
        break;
      }
      case 'dusk_bell':
        this.playTone(g, 'sine', 330, 326, 0.9, 0.26 * v);
        this.playTone(g, 'triangle', 660, 650, 0.55, 0.12 * v);
        break;
      case 'night_horn':
        this.playTone(g, 'sawtooth', 146, 138, 0.8, 0.22 * v);
        this.playTone(g, 'sawtooth', 220, 207, 0.75, 0.14 * v, 0.12);
        break;
      case 'boss_spawn':
      case 'boss_phase':
        this.playTone(g, 'sawtooth', 110, 73, 0.95, 0.32 * v);
        this.playTone(g, 'square', 165, 110, 0.8, 0.2 * v, 0.1);
        this.playNoise(g, 0.4, 0.22 * v, 'lowpass', 420);
        break;
      case 'boss_break':
        this.playTone(g, 'square', 587, 1174, 0.22, 0.26 * v);
        this.playNoise(g, 0.18, 0.24 * v, 'bandpass', 2400);
        break;
      case 'boss_death':
      case 'dawn_sunrise':
        [293, 370, 440, 587, 740, 880].forEach((f, idx) =>
          this.playTone(g, 'triangle', f, f, 0.55, 0.2 * v, idx * 0.09),
        );
        break;
      case 'dawn_aegis':
        [440, 659, 880, 1318].forEach((f, idx) =>
          this.playTone(g, 'sine', f, f * 1.04, 0.42, 0.24 * v, idx * 0.06),
        );
        break;
      case 'player_hit':
        this.playTone(g, 'sawtooth', 180, 70, 0.14, 0.25 * v);
        break;
      case 'player_down':
      case 'defeat':
        [293, 261, 220, 164].forEach((f, idx) =>
          this.playTone(g, 'sawtooth', f, f * 0.94, 0.3, 0.22 * v, idx * 0.14),
        );
        break;
      case 'relic_pick':
      case 'ui_open':
        this.playTone(g, 'triangle', 587, 880, 0.12, 0.16 * v);
        break;
      default:
        break;
    }
  }
}

export const soundEngine = new SoundEngine();
