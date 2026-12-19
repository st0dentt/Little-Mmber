import { AudioMix, WeatherConfig } from './types';
import { WEATHERS } from './weathers';

export interface WeatherLevels {
  rain: number;
  snow: number;
  fog: number;
  wind: number;
  storm: number;
  dawn: number;
  aurora: number;
  dust: number;
  meteors: number;
}

/**
 * Rich procedural Web Audio soundscape for Little Ember.
 * Features stereo algorithmic convolution reverb, warm ping-pong echo,
 * evolving 5-voice chord pads, generative felt-piano melodies,
 * dual-layer rain, howling wind synced to live gusts, ember crackles,
 * aurora shimmer bells, dawn bird calls, rolling stereo thunder, and tactile SFX.
 */
export class EmberAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbReturn: GainNode | null = null;
  private delaySend: GainNode | null = null;
  private lowpassMaster: BiquadFilterNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;

  // Ambient continuous beds
  private rainHighGain: GainNode | null = null;
  private rainLowGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain2: GainNode | null = null;
  private windFilter2: BiquadFilterNode | null = null;
  private fireRumbleGain: GainNode | null = null;
  private padGain: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private padVoices: OscillatorNode[] = [];
  private padSubGain: GainNode | null = null;

  private currentWeatherIdx = -1;
  private chordPhase = 0; // toggles between chord & altChord
  private chordTimer = 0;
  private melodyTimer = 1.6;
  private crackleTimer = 0.4;
  private birdTimer = 2.8;
  private auroraTimer = 1.4;
  private heartbeatTimer = 0.9;
  private mix: AudioMix = { muted: false, music: 0.78, ambience: 0.75, sfx: 0.8 };
  private built = false;
  private lastNoteStep = 0;

  public setMix(mix: AudioMix): void {
    this.mix = { ...mix };
    this.applyMix();
  }

  public getMix(): AudioMix {
    return { ...this.mix };
  }

  public unlock(): void {
    if (!this.ctx) {
      try {
        const AudioCtx =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
      this.buildGraph();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private buildGraph(): void {
    if (!this.ctx || this.built) return;
    const ctx = this.ctx;
    this.built = true;

    // Master filter (used for hushed underwater slow-mo on death & pause)
    this.lowpassMaster = ctx.createBiquadFilter();
    this.lowpassMaster.type = 'lowpass';
    this.lowpassMaster.frequency.value = 18000;
    this.lowpassMaster.Q.value = 0.6;

    // Soft compressor prevents clipping during thunder + dense chords
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 18;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.015;
    comp.release.value = 0.25;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.mix.muted ? 0 : 0.92;

    this.lowpassMaster.connect(comp);
    comp.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    // Individual buses
    this.musicBus = ctx.createGain();
    this.ambienceBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.musicBus.connect(this.lowpassMaster);
    this.ambienceBus.connect(this.lowpassMaster);
    this.sfxBus.connect(this.lowpassMaster);

    // Lush synthetic stereo reverb (3.8s velvet night tail)
    this.reverbNode = ctx.createConvolver();
    this.reverbNode.buffer = this.createImpulseResponse(3.8, 2.35);
    this.reverbReturn = ctx.createGain();
    this.reverbReturn.gain.value = 0.56;
    this.reverbNode.connect(this.reverbReturn);
    this.reverbReturn.connect(this.lowpassMaster);

    // Warm ping-pong-like stereo delay
    this.delaySend = ctx.createGain();
    this.delaySend.gain.value = 0.34;
    const dlL = ctx.createDelay(1.2);
    const dlR = ctx.createDelay(1.2);
    dlL.delayTime.value = 0.42;
    dlR.delayTime.value = 0.63;
    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.value = 0.38;
    fbR.gain.value = 0.35;
    const lpD = ctx.createBiquadFilter();
    lpD.type = 'lowpass';
    lpD.frequency.value = 1550;
    const merger = ctx.createChannelMerger(2);

    this.delaySend.connect(lpD);
    lpD.connect(dlL);
    lpD.connect(dlR);
    dlL.connect(fbL);
    fbL.connect(dlR);
    dlR.connect(fbR);
    fbR.connect(dlL);
    dlL.connect(merger, 0, 0);
    dlR.connect(merger, 0, 1);
    merger.connect(this.lowpassMaster);

    // Create white & pink noise buffers
    const sr = ctx.sampleRate;
    const len = sr * 3;
    this.noiseBuffer = ctx.createBuffer(2, len, sr);
    this.pinkNoiseBuffer = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const w = this.noiseBuffer.getChannelData(ch);
      const p = this.pinkNoiseBuffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        w[i] = white;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        p[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
        b6 = white * 0.115926;
      }
    }

    // Rain: warm pink patter + crisp high shimmer
    const rLow = this.createNoiseLoop(this.pinkNoiseBuffer, 'bandpass', 950, 0.45);
    this.rainLowGain = rLow.gain;
    rLow.gain.connect(this.ambienceBus);

    const rHigh = this.createNoiseLoop(this.noiseBuffer, 'highpass', 3200, 0.7);
    this.rainHighGain = rHigh.gain;
    rHigh.gain.connect(this.ambienceBus);

    // Wind: dual modulated stereo howling bandpass beds
    const w1 = this.createNoiseLoop(this.pinkNoiseBuffer, 'bandpass', 420, 1.3);
    this.windFilter = w1.filter;
    this.windGain = w1.gain;
    w1.gain.connect(this.ambienceBus);

    const w2 = this.createNoiseLoop(this.pinkNoiseBuffer, 'bandpass', 820, 2.1);
    this.windFilter2 = w2.filter;
    this.windGain2 = w2.gain;
    w2.gain.connect(this.ambienceBus);

    // Cozy faint ember low warmth bed
    const fLow = this.createNoiseLoop(this.pinkNoiseBuffer, 'lowpass', 220, 0.8);
    this.fireRumbleGain = fLow.gain;
    fLow.gain.connect(this.ambienceBus);

    // Warm 5-voice evolving harmonic pad through breathing lowpass
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.value = 620;
    this.padFilter.Q.value = 0.7;

    this.padGain = ctx.createGain();
    this.padGain.gain.value = 0.0001;

    this.padFilter.connect(this.padGain);
    this.padGain.connect(this.musicBus);
    this.padGain.connect(this.reverbNode);

    const detunes = [-8, -3.5, 0, 4, 8.5];
    const types: OscillatorType[] = ['sine', 'triangle', 'sine', 'triangle', 'sawtooth'];
    for (let i = 0; i < 5; i++) {
      const osc = ctx.createOscillator();
      osc.type = types[i];
      osc.frequency.value = WEATHERS[0].chord[i % WEATHERS[0].chord.length];
      osc.detune.value = detunes[i];
      const vg = ctx.createGain();
      vg.gain.value = i === 4 ? 0.16 : 0.34;
      osc.connect(vg);
      vg.connect(this.padFilter);
      osc.start();
      this.padVoices.push(osc);
    }

    // Gentle sub-octave foundation
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.value = 55;
    this.padSubGain = ctx.createGain();
    this.padSubGain.gain.value = 0.18;
    subOsc.connect(this.padSubGain);
    this.padSubGain.connect(this.padGain);
    subOsc.start();
    this.padVoices.push(subOsc);

    this.applyMix();
  }

  private createNoiseLoop(
    buffer: AudioBuffer,
    filterType: BiquadFilterType,
    freq: number,
    q: number
  ): { filter: BiquadFilterNode; gain: GainNode } {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter);
    filter.connect(gain);
    src.start();
    return { filter, gain };
  }

  private createImpulseResponse(duration: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const sr = ctx.sampleRate;
    const length = Math.floor(sr * duration);
    const impulse = ctx.createBuffer(2, length, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        // Subtle softening so high end stays warm and silky
        data[i] = (Math.random() * 2 - 1) * env * 0.48;
      }
    }
    return impulse;
  }

  private applyMix(): void {
    if (!this.ctx || !this.masterGain || !this.musicBus || !this.ambienceBus || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.mix.muted ? 0 : 0.92, now, 0.08);
    this.musicBus.gain.setTargetAtTime(this.mix.music * 0.92, now, 0.12);
    this.ambienceBus.gain.setTargetAtTime(this.mix.ambience * 1.0, now, 0.12);
    this.sfxBus.gain.setTargetAtTime(this.mix.sfx * 0.95, now, 0.1);
  }

  public update(
    dt: number,
    time: number,
    state: 'menu' | 'play' | 'paused' | 'dead',
    weatherIdx: number,
    cur: WeatherLevels,
    gustStrength: number,
    combo: number,
    difficultyTension: number
  ): void {
    if (!this.ctx || !this.built || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const targetWeather = WEATHERS[state === 'menu' ? 0 : weatherIdx] || WEATHERS[0];

    // Smooth lowpass curtain on pause / death
    const cutoff =
      state === 'paused' ? 900 : state === 'dead' ? 680 : 14000 - cur.fog * 3800 - cur.snow * 1400;
    this.lowpassMaster?.frequency.setTargetAtTime(Math.max(550, cutoff), now, 0.35);

    // Chord progression breathing (swaps gently between primary & alt voicing every ~9s)
    this.chordTimer += dt;
    const chordChanged = weatherIdx !== this.currentWeatherIdx;
    if (chordChanged || this.chordTimer > 9.2) {
      if (chordChanged) {
        this.currentWeatherIdx = weatherIdx;
        this.chordPhase = 0;
      } else {
        this.chordPhase = 1 - this.chordPhase;
      }
      this.chordTimer = 0;
      this.retunePad(targetWeather, this.chordPhase === 1);
    }

    // Pad volume & breathing lowpass filter
    const padTarget =
      state === 'dead'
        ? 0.04
        : state === 'paused'
          ? 0.06
          : state === 'menu'
            ? 0.13
            : 0.15 + cur.dawn * 0.06 + cur.aurora * 0.05;
    this.padGain?.gain.setTargetAtTime(padTarget, now, 0.9);
    const breath =
      520 +
      Math.sin(time * 0.31) * 180 +
      cur.dawn * 420 +
      cur.aurora * 360 -
      cur.storm * 160 +
      Math.min(combo, 12) * 18;
    this.padFilter?.frequency.setTargetAtTime(Math.max(300, breath), now, 0.5);

    // Rain layers
    const rainAmt = cur.rain || 0;
    this.rainLowGain?.gain.setTargetAtTime(rainAmt * 0.18, now, 0.5);
    this.rainHighGain?.gain.setTargetAtTime(rainAmt * 0.075 + (cur.storm || 0) * 0.04, now, 0.5);

    // Wind howling dynamically synced with real gust strength!
    const windBase = (cur.wind || 0) / 485;
    const gustBoost = Math.min(1, Math.abs(gustStrength));
    const windVol =
      windBase * 0.24 + gustBoost * 0.13 + (cur.fog || 0) * 0.035 + (cur.snow || 0) * 0.045 + (cur.dust || 0) * 0.08;
    this.windGain?.gain.setTargetAtTime(windVol, now, 0.28);
    this.windGain2?.gain.setTargetAtTime(windVol * 0.48, now, 0.35);
    this.windFilter?.frequency.setTargetAtTime(
      290 + windBase * 340 + gustBoost * 280 + Math.sin(time * 0.65) * 90,
      now,
      0.3
    );
    this.windFilter2?.frequency.setTargetAtTime(
      640 + windBase * 460 + gustBoost * 360 + Math.cos(time * 0.48) * 120,
      now,
      0.35
    );

    // Subtle cozy ember warmth floor when skies are calm
    const calm = Math.max(0, 1 - rainAmt * 0.9 - (cur.storm || 0) - windBase * 0.6);
    this.fireRumbleGain?.gain.setTargetAtTime(calm * 0.055, now, 0.6);

    if (state === 'paused') return;

    // Generative felt-piano & music-box phrases
    this.melodyTimer -= dt;
    if (this.melodyTimer <= 0 && state !== 'dead') {
      this.playMelodyNote(targetWeather, cur);
      const paceMap: Record<WeatherConfig['tempo'], [number, number]> = {
        still: [2.2, 4.1],
        gentle: [1.5, 3.0],
        wistful: [1.8, 3.5],
        restless: [0.95, 2.0],
        fierce: [0.85, 1.8],
        radiant: [1.0, 2.2],
      };
      const [minT, maxT] = paceMap[targetWeather.tempo] || [1.6, 3.2];
      this.melodyTimer = minT + Math.random() * (maxT - minT);
    }

    // Subtle wood/ember micro-crackles
    this.crackleTimer -= dt;
    if (this.crackleTimer <= 0 && calm > 0.25) {
      this.playCrackle(calm);
      this.crackleTimer = 0.22 + Math.random() * 0.95;
    }

    // Aurora & snow crystalline shimmer bells
    if ((cur.aurora || 0) > 0.35 || (cur.snow || 0) > 0.55 || (cur.meteors || 0) > 0.4) {
      this.auroraTimer -= dt;
      if (this.auroraTimer <= 0) {
        this.playShimmerBell(targetWeather);
        this.auroraTimer = 1.4 + Math.random() * 2.4;
      }
    }

    // Distant gentle morning bird song in Golden Dawn
    if ((cur.dawn || 0) > 0.55 && state !== 'dead') {
      this.birdTimer -= dt;
      if (this.birdTimer <= 0) {
        this.playDawnBird();
        this.birdTimer = 2.6 + Math.random() * 3.8;
      }
    }

    // Quiet distant heartbeat pulse under fierce tension (Storm / Blizzard / Relentless)
    const tension = Math.max(cur.storm || 0, (cur.wind || 0) > 360 ? 0.65 : 0) * difficultyTension;
    if (state === 'play' && tension > 0.32) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.playHeartbeat(tension);
        this.heartbeatTimer = Math.max(0.58, 0.98 - tension * 0.26);
      }
    }
  }

  private retunePad(w: WeatherConfig, useAlt: boolean): void {
    if (!this.ctx || !this.padVoices.length) return;
    const now = this.ctx.currentTime;
    const notes = useAlt ? w.altChord : w.chord;
    for (let i = 0; i < 5; i++) {
      const f = notes[i % notes.length];
      this.padVoices[i]?.frequency.setTargetAtTime(f, now, 1.5);
    }
    // Sub octave root
    const sub = this.padVoices[5];
    if (sub) sub.frequency.setTargetAtTime(notes[0] * 0.5, now, 1.8);
  }

  private playMelodyNote(w: WeatherConfig, cur: WeatherLevels): void {
    if (!this.ctx || !this.musicBus) return;
    const scale = w.scale;
    // Gentle random walk step for expressive phrasing
    const delta = Math.floor(Math.random() * 5) - 2;
    this.lastNoteStep = Math.max(0, Math.min(scale.length * 2 - 1, this.lastNoteStep + delta));
    const octave = Math.floor(this.lastNoteStep / scale.length);
    const semi = scale[this.lastNoteStep % scale.length] + octave * 12;
    const freq = w.melodyRoot * Math.pow(2, semi / 12);

    const vol = (0.045 + Math.random() * 0.032) * (1 + (cur.dawn || 0) * 0.35);
    this.playFeltPianoNote(freq, vol, 2.8 + Math.random() * 1.4, (Math.random() - 0.5) * 0.55);

    // Occasional soft harmony third/fifth
    if (Math.random() < 0.34) {
      const hSemi = scale[(this.lastNoteStep + 2) % scale.length] + (octave === 0 ? 0 : 12);
      const hFreq = w.melodyRoot * Math.pow(2, hSemi / 12);
      setTimeout(() => {
        if (this.ctx && this.ctx.state === 'running') {
          this.playFeltPianoNote(hFreq, vol * 0.65, 2.6, (Math.random() - 0.5) * 0.65);
        }
      }, 170 + Math.random() * 140);
    }
  }

  private playFeltPianoNote(freq: number, vol: number, dur: number, panVal = 0): void {
    if (!this.ctx || !this.musicBus || !this.reverbNode || !this.delaySend) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.value = freq;
    osc2.frequency.value = freq * 2;

    const g1 = ctx.createGain();
    const g2 = ctx.createGain();
    g1.gain.value = 0.85;
    g2.gain.value = 0.14;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(freq * 4.2, now);
    lp.frequency.exponentialRampToValueAtTime(Math.max(220, freq * 1.2), now + dur * 0.7);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(vol, now + 0.028);
    env.gain.exponentialRampToValueAtTime(vol * 0.32, now + 0.35);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.85, Math.min(0.85, panVal));

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(lp);
    g2.connect(lp);
    lp.connect(env);
    env.connect(panner);
    panner.connect(this.musicBus);
    panner.connect(this.reverbNode);
    panner.connect(this.delaySend);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.1);
    osc2.stop(now + dur + 0.1);
  }

  private playShimmerBell(w: WeatherConfig): void {
    if (!this.ctx || !this.musicBus || !this.reverbNode) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const semi = w.scale[Math.floor(Math.random() * w.scale.length)];
    const freq = w.melodyRoot * 2 * Math.pow(2, semi / 12);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.026, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.4 - 0.7;
    osc.connect(env);
    env.connect(pan);
    pan.connect(this.reverbNode);
    pan.connect(this.musicBus);
    osc.start(now);
    osc.stop(now + 2.7);
  }

  private playCrackle(calm: number): void {
    if (!this.ctx || !this.ambienceBus || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 1800 + Math.random() * 2600;
    hp.Q.value = 3.2;
    const g = ctx.createGain();
    const peak = (0.015 + Math.random() * 0.02) * calm;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.025 + Math.random() * 0.02);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.ambienceBus);
    src.start(now, Math.random() * 2.5, 0.07);
  }

  private playDawnBird(): void {
    if (!this.ctx || !this.ambienceBus || !this.reverbNode) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const base = 1850 + Math.random() * 900;
    const notes = Math.random() < 0.5 ? [0, 220, 90] : [0, -180];
    notes.forEach((offset, idx) => {
      const t = now + idx * 0.14;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base + offset, t);
      osc.frequency.exponentialRampToValueAtTime(base + offset + (idx % 2 === 0 ? 280 : -140), t + 0.09);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.018, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.random() < 0.5 ? -0.6 : 0.6;
      osc.connect(g);
      g.connect(pan);
      pan.connect(this.reverbNode!);
      pan.connect(this.ambienceBus!);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }

  private playHeartbeat(tension: number): void {
    if (!this.ctx || !this.ambienceBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const vol = Math.min(0.11, 0.045 + tension * 0.06);
    [0, 0.19].forEach((delay, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const t = now + delay;
      osc.frequency.setValueAtTime(i === 0 ? 64 : 56, t);
      osc.frequency.exponentialRampToValueAtTime(34, t + 0.14);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(i === 0 ? vol : vol * 0.65, t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(g);
      g.connect(this.ambienceBus!);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  // ---------- Tactile Gameplay SFX ----------

  public playFlap(): void {
    if (!this.ctx || !this.sfxBus || !this.pinkNoiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Warm airy flame puff
    const sr = ctx.createBufferSource();
    sr.buffer = this.pinkNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.exponentialRampToValueAtTime(980, now + 0.09);
    bp.Q.value = 1.1;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.linearRampToValueAtTime(0.08, now + 0.014);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    sr.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxBus);
    sr.start(now, Math.random() * 1.5, 0.15);

    // Subtle soft upward ember sigh tone
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165 + Math.random() * 22, now);
    osc.frequency.exponentialRampToValueAtTime(248 + Math.random() * 28, now + 0.09);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, now);
    og.gain.linearRampToValueAtTime(0.032, now + 0.012);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    osc.connect(og);
    og.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playPass(score: number, weatherIdx: number): void {
    if (!this.ctx || !this.sfxBus || !this.reverbNode || !this.delaySend) return;
    const w = WEATHERS[weatherIdx] || WEATHERS[0];
    const semi = w.scale[score % w.scale.length] + 12 * (Math.floor(score / w.scale.length) % 2);
    const f = w.melodyRoot * Math.pow(2, semi / 12);
    const now = this.ctx.currentTime;

    const ring = (freq: number, vol: number, dur: number, type: OscillatorType = 'sine') => {
      if (!this.ctx || !this.sfxBus || !this.reverbNode || !this.delaySend) return;
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol, now + 0.016);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(this.sfxBus);
      g.connect(this.reverbNode);
      g.connect(this.delaySend);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    };

    ring(f, 0.13, 1.7);
    ring(f * 2, 0.04, 1.1);
    if (score % 4 === 0) {
      ring(f * 0.5, 0.055, 2.2, 'triangle');
      ring(f * 1.5, 0.04, 1.8);
    }
  }

  public playWispCollect(weatherIdx: number): void {
    if (!this.ctx || !this.sfxBus || !this.reverbNode || !this.delaySend) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const w = WEATHERS[weatherIdx] || WEATHERS[0];
    const arp = [0, 2, 4];
    arp.forEach((step, idx) => {
      const semi = w.scale[step % w.scale.length] + 12;
      const f = w.melodyRoot * Math.pow(2, semi / 12);
      const t = now + idx * 0.058;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.55);
      osc.connect(g);
      g.connect(this.sfxBus!);
      g.connect(this.reverbNode!);
      g.connect(this.delaySend!);
      osc.start(t);
      osc.stop(t + 1.6);
    });
  }

  public playNearMiss(): void {
    if (!this.ctx || !this.sfxBus || !this.reverbNode) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.25);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.048, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    osc.connect(g);
    g.connect(this.sfxBus);
    g.connect(this.reverbNode);
    osc.start(now);
    osc.stop(now + 0.58);
  }

  public playWeatherTransition(weatherIdx: number): void {
    if (!this.ctx || !this.musicBus || !this.reverbNode) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const w = WEATHERS[weatherIdx] || WEATHERS[0];
    // Warm singing-bowl swell introducing a new sky
    [w.chord[0], w.chord[2], w.melodyRoot].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.065 - i * 0.012, now + 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);
      osc.connect(g);
      g.connect(this.reverbNode!);
      g.connect(this.musicBus!);
      osc.start(now);
      osc.stop(now + 3.5);
    });
  }

  public playNewRecord(): void {
    if (!this.ctx || !this.sfxBus || !this.reverbNode) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freqs = [261.63, 329.63, 392, 493.88, 587.33];
    freqs.forEach((f, i) => {
      const t = now + i * 0.085;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.075, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
      osc.connect(g);
      g.connect(this.sfxBus!);
      g.connect(this.reverbNode!);
      osc.start(t);
      osc.stop(t + 2.9);
    });
  }

  public playThunder(intensity = 1): void {
    if (!this.ctx || !this.ambienceBus || !this.noiseBuffer || !this.reverbNode) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Initial crack
    const crack = ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(620, now);
    bp.frequency.exponentialRampToValueAtTime(110, now + 0.45);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, now);
    cg.gain.linearRampToValueAtTime(0.4 * intensity, now + 0.025);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
    crack.connect(bp);
    bp.connect(cg);
    cg.connect(this.ambienceBus);
    cg.connect(this.reverbNode);
    crack.start(now, Math.random(), 1.0);

    // Deep rolling sub-rumble
    const rumble = ctx.createBufferSource();
    rumble.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(165, now);
    lp.frequency.exponentialRampToValueAtTime(68, now + 3.2);
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.0001, now);
    rg.gain.linearRampToValueAtTime(0.68 * intensity, now + 0.14);
    rg.gain.exponentialRampToValueAtTime(0.0001, now + 3.6);
    rumble.connect(lp);
    lp.connect(rg);
    rg.connect(this.ambienceBus);
    rumble.start(now, Math.random(), 3.8);
  }

  public playFade(): void {
    if (!this.ctx || !this.sfxBus || !this.reverbNode || !this.pinkNoiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Descending poignant minor piano sigh
    const freqs = [329.63, 246.94, 220, 164.81, 110];
    freqs.forEach((f, i) => {
      const t = now + i * 0.11;
      const osc = ctx.createOscillator();
      osc.type = i < 2 ? 'triangle' : 'sine';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.095 - i * 0.012, t + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
      osc.connect(g);
      g.connect(this.sfxBus!);
      g.connect(this.reverbNode!);
      osc.start(t);
      osc.stop(t + 2.9);
    });

    // Soft ember exhale hiss
    const hiss = ctx.createBufferSource();
    hiss.buffer = this.pinkNoiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, now);
    lp.frequency.exponentialRampToValueAtTime(180, now + 1.2);
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(0.0001, now);
    hg.gain.linearRampToValueAtTime(0.18, now + 0.04);
    hg.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
    hiss.connect(lp);
    lp.connect(hg);
    hg.connect(this.sfxBus);
    hiss.start(now, Math.random(), 1.4);
  }
}
