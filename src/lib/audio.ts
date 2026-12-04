import type { SoundId } from '../types';

/**
 * Prosedyrisk ambient-lyd med Web Audio API.
 *
 * Lydene genereres i sanntid (regn = filtrert støy, bølger = langsomt
 * modulert støy osv.) og er dermed 100 % royalty-frie – ingen lydfiler,
 * ingen lisensproblemer, og appen fungerer offline uten store ressurser.
 */

interface Channel {
  gain: GainNode;
  sources: AudioScheduledSourceNode[];
  stop(): void;
}

export const SOUND_IDS: readonly SoundId[] = ['rain', 'cafe', 'waves', 'brown'] as const;

export const SOUND_META: Record<SoundId, { name: string; hint: string }> = {
  rain: { name: 'Regn', hint: 'Stille regn mot vinduet' },
  cafe: { name: 'Kafé', hint: 'Dempet kafébrum' },
  waves: { name: 'Bølger', hint: 'Bølger mot strand' },
  brown: { name: 'Brunt støy', hint: 'Dyp, jevn støy' },
};

class AmbientAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private readonly channels = new Map<SoundId, Channel>();
  private whiteBuffer: AudioBuffer | null = null;
  private brownBuffer: AudioBuffer | null = null;
  private clinkTimer: number | null = null;

  /** Må kalles fra en brukerhandling (klikk) for at nettleseren tillater lyd. */
  unlock(): void {
    if (typeof window === 'undefined') return;
    if (this.ctx == null) {
      const Ctor = window.AudioContext;
      if (Ctor == null) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.7;
      this.master.connect(this.ctx.destination);
      this.whiteBuffer = this.createNoiseBuffer('white');
      this.brownBuffer = this.createNoiseBuffer('brown');
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMasterVolume(volume: number): void {
    this.master?.gain.setTargetAtTime(Math.max(0, Math.min(1, volume)), this.now(), 0.05);
  }

  /** Slår en lyd av/på og justerer volumet (0–1). Volum 0 stopper lyden. */
  setSound(id: SoundId, volume: number): void {
    if (this.ctx == null) return;
    const v = Math.max(0, Math.min(1, volume));
    const existing = this.channels.get(id);
    if (v <= 0) {
      existing?.stop();
      this.channels.delete(id);
      if (id === 'cafe' && this.clinkTimer != null) {
        window.clearTimeout(this.clinkTimer);
        this.clinkTimer = null;
      }
      return;
    }
    if (existing != null) {
      existing.gain.gain.setTargetAtTime(v, this.now(), 0.08);
      return;
    }
    const channel = this.buildChannel(id);
    if (channel == null) return;
    channel.gain.gain.value = v;
    this.channels.set(id, channel);
  }

  stopAll(): void {
    for (const id of SOUND_IDS) this.setSound(id, 0);
  }

  /** Kort, beroligende klokkespill når en økt er ferdig. */
  playChime(): void {
    const ctx = this.ctx;
    const master = this.master;
    if (ctx == null || master == null || ctx.state === 'suspended') return;
    const t = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    gain.connect(master);
    for (const freq of [523.25, 783.99]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(gain);
      osc.start(t);
      osc.stop(t + 2);
    }
  }

  private now(): number {
    return this.ctx?.currentTime ?? 0;
  }

  private createNoiseBuffer(kind: 'white' | 'brown'): AudioBuffer {
    const ctx = this.ctx;
    if (ctx == null) throw new Error('AudioContext mangler');
    const seconds = 4;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      if (kind === 'white') {
        data[i] = white;
      } else {
        // Brunt støy: integrert hvit støy, normalisert.
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
      }
    }
    return buffer;
  }

  private loopingNoise(buffer: AudioBuffer): AudioBufferSourceNode {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.start();
    return src;
  }

  /** Sakte amplitude-modulasjon (svinger ±depth rundo kring gainens nåværende verdi). */
  private addLfo(gain: GainNode, freqHz: number, depth: number): void {
    const ctx = this.ctx!;
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = freqHz;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = depth;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    lfo.start();
    // lfo kobles automatisk fra når gain kastes; osc står i orbit til stop().
  }

  private buildChannel(id: SoundId): Channel | null {
    const ctx = this.ctx;
    const master = this.master;
    if (ctx == null || master == null) return null;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const sources: AudioScheduledSourceNode[] = [];

    if (id === 'rain') {
      const src = this.loopingNoise(this.whiteBuffer!);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 500;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 5500;
      src.connect(hp).connect(lp).connect(gain);
      this.addLfo(gain, 0.09, 0.06);
      sources.push(src);
    } else if (id === 'brown') {
      const src = this.loopingNoise(this.brownBuffer!);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      src.connect(lp).connect(gain);
      sources.push(src);
    } else if (id === 'waves') {
      const src = this.loopingNoise(this.brownBuffer!);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      const swell = ctx.createGain();
      swell.gain.value = 0.35;
      src.connect(lp).connect(swell).connect(gain);
      this.addLfo(swell, 0.1, 0.28);
      this.addLfo(swell, 0.023, 0.12);
      sources.push(src);
    } else if (id === 'cafe') {
      const src = this.loopingNoise(this.brownBuffer!);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 320;
      bp.Q.value = 0.7;
      const murmur = ctx.createGain();
      murmur.gain.value = 0.8;
      src.connect(bp).connect(murmur).connect(gain);
      this.addLfo(murmur, 0.5, 0.18);
      this.addLfo(murmur, 0.13, 0.1);
      sources.push(src);
      this.scheduleClink(gain);
    }

    gain.connect(master);
    const stop = (): void => {
      for (const s of sources) {
        try {
          s.stop();
        } catch {
          /* allerede stoppet */
        }
      }
      gain.disconnect();
    };
    return { gain, sources, stop };
  }

  /** Tilfeldige, dempede «kopper og tallerkener» for kafélyden. */
  private scheduleClink(destination: GainNode): void {
    const ctx = this.ctx;
    if (ctx == null || destination == null) return;
    const delay = 3500 + Math.random() * 9000;
    this.clinkTimer = window.setTimeout(() => {
      if (ctx.state === 'running') {
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = 1700 + Math.random() * 1400;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.05, t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
        osc.connect(g).connect(destination);
        osc.start(t);
        osc.stop(t + 0.3);
      }
      if (this.channels.has('cafe')) this.scheduleClink(destination);
    }, delay);
  }
}

export const ambientAudio = new AmbientAudio();
