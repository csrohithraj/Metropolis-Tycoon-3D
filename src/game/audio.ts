import { WeatherMode } from './types';

/**
 * Procedural Web Audio synthesizer for city ambience, rain/wind, construction, UI feedback, and milestones.
 * Zero external audio assets required.
 */
class CityAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private sfxVolume = 0.5;
  private ambientVolume = 0.35;
  private noiseBuffer: AudioBuffer | null = null;
  private windGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private currentWeather: WeatherMode = 'clear';
  private initialized = false;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => undefined);
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.initialized = true;
      this.buildAmbientBeds();
      this.applyVolumes();
    } catch {
      // Web Audio blocked or unavailable
    }
  }

  public configure(enabled: boolean, sfxVolume: number, ambientVolume: number, weather: WeatherMode): void {
    this.enabled = enabled;
    this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    this.ambientVolume = Math.max(0, Math.min(1, ambientVolume));
    this.currentWeather = weather;
    this.applyVolumes();
  }

  private buildAmbientBeds(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const len = sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 2.2;
    }
    this.noiseBuffer = buffer;

    // Gentle coastal wind / distant city rumble
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = buffer;
    windSrc.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 320;
    const windGain = this.ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.ctx.destination);
    windSrc.start();
    this.windGain = windGain;

    // Rain shimmer bed
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = buffer;
    rainSrc.loop = true;
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1850;
    rainFilter.Q.value = 0.7;
    const rainGain = this.ctx.createGain();
    rainGain.gain.value = 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(this.ctx.destination);
    rainSrc.start();
    this.rainGain = rainGain;
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const baseAmb = this.enabled ? this.ambientVolume * 0.11 : 0;
    if (this.windGain) {
      const wTarget = baseAmb * (this.currentWeather === 'storm' ? 1.6 : 0.7);
      this.windGain.gain.setTargetAtTime(wTarget, now, 0.35);
    }
    if (this.rainGain) {
      const rTarget =
        this.currentWeather === 'storm'
          ? baseAmb * 2.1
          : this.currentWeather === 'rain'
            ? baseAmb * 1.35
            : 0;
      this.rainGain.gain.setTargetAtTime(rTarget, now, 0.4);
    }
  }

  public playClick(): void {
    this.unlock();
    if (!this.enabled || !this.ctx || this.sfxVolume <= 0) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.045);
    g.gain.setValueAtTime(0.06 * this.sfxVolume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  public playRoadSnap(): void {
    this.unlock();
    if (!this.enabled || !this.ctx || this.sfxVolume <= 0) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const pitch = 210 + (Math.random() - 0.5) * 30;
    osc.frequency.setValueAtTime(pitch, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.08);
    g.gain.setValueAtTime(0.14 * this.sfxVolume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.095);
  }

  public playBuild(): void {
    this.unlock();
    if (!this.enabled || !this.ctx || this.sfxVolume <= 0) return;
    const t = this.ctx.currentTime;
    // Low thump
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145 + Math.random() * 20, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.14);
    g.gain.setValueAtTime(0.22 * this.sfxVolume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.17);

    // Subtle confirmation harmonic
    const chime = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(523.25, t + 0.04);
    cg.gain.setValueAtTime(0.08 * this.sfxVolume, t + 0.04);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    chime.connect(cg);
    cg.connect(this.ctx.destination);
    chime.start(t + 0.04);
    chime.stop(t + 0.26);
  }

  public playDemolish(): void {
    this.unlock();
    if (!this.enabled || !this.ctx || !this.noiseBuffer || this.sfxVolume <= 0) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(640, t);
    filter.frequency.exponentialRampToValueAtTime(120, t + 0.2);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28 * this.sfxVolume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    src.start(t);
    src.stop(t + 0.24);
  }

  public playError(): void {
    this.unlock();
    if (!this.enabled || !this.ctx || this.sfxVolume <= 0) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.setValueAtTime(145, t + 0.07);
    g.gain.setValueAtTime(0.07 * this.sfxVolume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  public playMilestone(): void {
    this.unlock();
    if (!this.enabled || !this.ctx || this.sfxVolume <= 0) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const base = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const t = base + i * 0.095;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.11 * this.sfxVolume, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }
}

export const cityAudio = new CityAudioEngine();
