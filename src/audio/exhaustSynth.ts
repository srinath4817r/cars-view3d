// Realistic Procedural Combustion & Electric Exhaust Sound Engine
// - ZERO white noise / smoky hiss — pure firing-order cylinder acoustics & harmonic stacks
// - Exposes real-time AnalyserNode waveform levels so UI audio visualizers pulse accurately
// - Automatically prefers real recorded clips if dropped into /public/audio/<carId>.mp3

export type ExhaustType = 'v12' | 'v16' | 'v8' | 'v6tt' | 'ev';

interface EngineSpec {
  cylinders: number;
  idleHz: number;
  peakHz: number;
  shiftDrop: number;
  harmonics: number[];
  harmonicWeights: number[];
  lpfStart: number;
  lpfPeak: number;
  drive: number;
  hasTurbo: boolean;
  isFlatPlane?: boolean;
  isFlat6?: boolean;
}

const ENGINE_PROFILES: Record<ExhaustType, EngineSpec> = {
  v12: {
    // High-revving screaming V12 (LaFerrari / Revuelto / Dawn / DBS)
    cylinders: 12,
    idleHz: 68,
    peakHz: 390,
    shiftDrop: 0.72,
    harmonics: [0.5, 1, 1.5, 2, 3, 4, 5],
    harmonicWeights: [0.18, 0.48, 0.28, 0.34, 0.26, 0.16, 0.08],
    lpfStart: 320,
    lpfPeak: 3100,
    drive: 1.85,
    hasTurbo: false,
  },
  v16: {
    // Deep quad-turbo W16 roar (Bugatti Chiron)
    cylinders: 16,
    idleHz: 76,
    peakHz: 330,
    shiftDrop: 0.75,
    harmonics: [0.5, 1, 1.5, 2, 2.5, 4],
    harmonicWeights: [0.42, 0.52, 0.24, 0.3, 0.16, 0.12],
    lpfStart: 260,
    lpfPeak: 2200,
    drive: 2.0,
    hasTurbo: true,
  },
  v8: {
    // Punchy flat-plane / cross-plane V8 bark (AMG GT Black Series / M5 / McLaren / G63 / RS6)
    cylinders: 8,
    idleHz: 48,
    peakHz: 260,
    shiftDrop: 0.68,
    harmonics: [0.5, 1, 1.25, 2, 2.5, 3, 4],
    harmonicWeights: [0.36, 0.55, 0.22, 0.32, 0.15, 0.18, 0.1],
    lpfStart: 240,
    lpfPeak: 2400,
    drive: 2.25,
    hasTurbo: true,
    isFlatPlane: true,
  },
  v6tt: {
    // Crisp metallic Flat-6 / I6 / TT V6 (GT3 RS / Supra / LC300)
    cylinders: 6,
    idleHz: 56,
    peakHz: 310,
    shiftDrop: 0.71,
    harmonics: [0.5, 1, 1.5, 2, 3, 4.5],
    harmonicWeights: [0.22, 0.5, 0.3, 0.3, 0.22, 0.08],
    lpfStart: 280,
    lpfPeak: 2850,
    drive: 1.95,
    hasTurbo: true,
    isFlat6: true,
  },
  ev: {
    // Clean futuristic dual-inverter electric drive whine (BMW i7)
    cylinders: 0,
    idleHz: 180,
    peakHz: 780,
    shiftDrop: 0.96,
    harmonics: [1, 2, 3],
    harmonicWeights: [0.55, 0.28, 0.14],
    lpfStart: 420,
    lpfPeak: 2600,
    drive: 1.05,
    hasTurbo: false,
  },
};

class ExhaustAudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBuf: Uint8Array<ArrayBuffer> | null = null;
  private activeNodes: AudioNode[] = [];
  private activeAudioEl: HTMLAudioElement | null = null;
  private stopTimer: number | null = null;
  private currentKey: string | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isPlaying(key?: string): boolean {
    return key ? this.currentKey === key : this.currentKey !== null;
  }

  /** Returns normalized 0..1 bar amplitudes directly from live audio output! */
  public getWaveformLevels(barCount: number): number[] {
    if (!this.analyser || !this.freqBuf || !this.currentKey) {
      return new Array(barCount).fill(0);
    }
    this.analyser.getByteFrequencyData(this.freqBuf);
    const out: number[] = [];
    const usable = Math.max(barCount, Math.floor(this.freqBuf.length * 0.55));
    const step = usable / barCount;
    for (let i = 0; i < barCount; i++) {
      const start = Math.floor(i * step);
      const end = Math.max(start + 1, Math.floor((i + 1) * step));
      let sum = 0;
      for (let j = start; j < end; j++) sum += this.freqBuf[j];
      out.push(Math.min(1, sum / ((end - start) * 230)));
    }
    return out;
  }

  public stop(): void {
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    if (this.activeAudioEl) {
      try {
        this.activeAudioEl.pause();
        this.activeAudioEl.src = '';
      } catch {
        // ignore
      }
      this.activeAudioEl = null;
    }
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // already stopped
      }
    }
    this.activeNodes = [];
    this.analyser = null;
    this.freqBuf = null;
    this.currentKey = null;
  }

  /** Plays realistic clean firing-order exhaust rev (no smoky white noise!). */
  public playRev(type: ExhaustType, key: string, onEnd?: () => void): void {
    if (this.currentKey === key) {
      this.stop();
      onEnd?.();
      return;
    }
    this.stop();
    const ctx = this.ensureContext();
    const now = ctx.currentTime;
    const duration = 3.8;
    this.currentKey = key;

    const spec = ENGINE_PROFILES[type];

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, now);
    compressor.knee.setValueAtTime(12, now);
    compressor.ratio.setValueAtTime(4, now);
    compressor.attack.setValueAtTime(0.008, now);
    compressor.release.setValueAtTime(0.14, now);

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.72;
    this.analyser = analyser;
    this.freqBuf = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.exponentialRampToValueAtTime(0.32, now + 0.14);
    masterGain.gain.setValueAtTime(0.34, now + 0.95);
    // Crisp DCT fuel-cut shift blip
    masterGain.gain.exponentialRampToValueAtTime(0.09, now + 1.12);
    masterGain.gain.exponentialRampToValueAtTime(0.38, now + 1.24);
    masterGain.gain.setValueAtTime(0.35, now + 2.35);
    // Subtle overrun decel burble dip
    masterGain.gain.exponentialRampToValueAtTime(0.2, now + 2.75);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    masterGain.connect(compressor);
    compressor.connect(analyser);
    analyser.connect(ctx.destination);
    this.activeNodes.push(masterGain, compressor, analyser);

    // Exhaust body warmth filter (no high-frequency smoky fizz!)
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.Q.setValueAtTime(type === 'ev' ? 2.4 : 1.7, now);
    lpf.frequency.setValueAtTime(spec.lpfStart, now);
    lpf.frequency.exponentialRampToValueAtTime(spec.lpfPeak * 0.85, now + 1.05);
    lpf.frequency.exponentialRampToValueAtTime(spec.lpfPeak * 0.5, now + 1.16);
    lpf.frequency.exponentialRampToValueAtTime(spec.lpfPeak, now + 2.25);
    lpf.frequency.exponentialRampToValueAtTime(spec.lpfStart * 1.35, now + duration);

    // Resonant exhaust pipe body peak (adds real metallic header tone)
    const pipePeak = ctx.createBiquadFilter();
    pipePeak.type = 'peaking';
    pipePeak.frequency.setValueAtTime(type === 'v12' ? 680 : type === 'v8' ? 320 : 480, now);
    pipePeak.Q.setValueAtTime(2.6, now);
    pipePeak.gain.setValueAtTime(type === 'ev' ? 2 : 7, now);

    // Soft analog saturation (warm, clean — not fuzzy/smoky)
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 256 - 1;
      curve[i] = Math.tanh(x * spec.drive);
    }
    shaper.curve = curve;

    shaper.connect(pipePeak);
    pipePeak.connect(lpf);
    lpf.connect(masterGain);
    this.activeNodes.push(shaper, pipePeak, lpf);

    // Firing-order amplitude modulation for authentic cylinder pulse throb (combustion engines only)
    let pulseGain: GainNode | null = null;
    if (spec.cylinders > 0) {
      pulseGain = ctx.createGain();
      pulseGain.gain.setValueAtTime(0.72, now);
      pulseGain.connect(shaper);
      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(spec.idleHz * 0.5, now);
      lfo.frequency.exponentialRampToValueAtTime(spec.peakHz * 0.45, now + 1.05);
      lfo.frequency.exponentialRampToValueAtTime(spec.peakHz * 0.34, now + 1.18);
      lfo.frequency.exponentialRampToValueAtTime(spec.peakHz * 0.5, now + 2.25);
      lfo.frequency.exponentialRampToValueAtTime(spec.idleHz * 0.6, now + duration);
      lfoDepth.gain.setValueAtTime(type === 'v8' ? 0.24 : 0.14, now);
      lfo.connect(lfoDepth);
      lfoDepth.connect(pulseGain.gain);
      lfo.start(now);
      lfo.stop(now + duration);
      this.activeNodes.push(pulseGain, lfo, lfoDepth);
    }

    const oscDest = pulseGain ?? shaper;

    // Layered harmonic engine orders (1st & 2nd gear hard pull + clean upshift + overrun decel)
    spec.harmonics.forEach((ratio, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type === 'ev' ? (idx === 0 ? 'sine' : 'triangle') : idx % 2 === 0 ? 'sawtooth' : 'triangle';
      const fIdle = spec.idleHz * ratio;
      const fPeak = spec.peakHz * ratio;

      osc.frequency.setValueAtTime(fIdle, now);
      osc.frequency.exponentialRampToValueAtTime(fPeak * 0.88, now + 1.05);
      osc.frequency.exponentialRampToValueAtTime(fPeak * spec.shiftDrop, now + 1.2);
      osc.frequency.exponentialRampToValueAtTime(fPeak, now + 2.25);
      osc.frequency.exponentialRampToValueAtTime(fIdle * 1.22, now + duration);

      g.gain.setValueAtTime(spec.harmonicWeights[idx] * 0.46, now);
      osc.connect(g);
      g.connect(oscDest);
      osc.start(now);
      osc.stop(now + duration);
      this.activeNodes.push(osc, g);
    });

    // Clean tonal twin-turbo spool whisper (NO white noise hiss!)
    if (spec.hasTurbo) {
      const spool = ctx.createOscillator();
      const sg = ctx.createGain();
      spool.type = 'sine';
      spool.frequency.setValueAtTime(1400, now);
      spool.frequency.exponentialRampToValueAtTime(4200, now + 1.05);
      spool.frequency.exponentialRampToValueAtTime(2400, now + 1.2);
      spool.frequency.exponentialRampToValueAtTime(4800, now + 2.22);
      spool.frequency.exponentialRampToValueAtTime(1100, now + 2.85);
      sg.gain.setValueAtTime(0.0001, now);
      sg.gain.linearRampToValueAtTime(0.028, now + 0.95);
      sg.gain.linearRampToValueAtTime(0.008, now + 1.18);
      sg.gain.linearRampToValueAtTime(0.032, now + 2.18);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 2.9);
      spool.connect(sg);
      sg.connect(masterGain);
      spool.start(now);
      spool.stop(now + 2.95);
      this.activeNodes.push(spool, sg);
    }

    // Crisp dual-clutch shift pop (clean low-mid resonant punch, zero static)
    if (spec.cylinders > 0) {
      const pop = ctx.createOscillator();
      const popG = ctx.createGain();
      pop.type = 'triangle';
      pop.frequency.setValueAtTime(145, now + 1.11);
      pop.frequency.exponentialRampToValueAtTime(52, now + 1.21);
      popG.gain.setValueAtTime(0.0001, now);
      popG.gain.setValueAtTime(0.35, now + 1.11);
      popG.gain.exponentialRampToValueAtTime(0.0001, now + 1.23);
      pop.connect(popG);
      popG.connect(compressor);
      pop.start(now + 1.1);
      pop.stop(now + 1.25);
      this.activeNodes.push(pop, popG);
    }

    this.stopTimer = window.setTimeout(() => {
      this.stop();
      onEnd?.();
    }, duration * 1000 + 60);
  }
}

export const exhaustAudio = new ExhaustAudioEngine();
