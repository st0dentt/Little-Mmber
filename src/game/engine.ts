import { EmberAudio } from './audio';
import { DIFFICULTY_MAP } from './difficulties';
import {
  MILESTONE_QUOTES,
  NEAR_MISS_WHISPERS,
  NEW_BEST_QUOTES,
  pickDeathQuote,
  TITLE_QUOTES,
} from './quotes';
import {
  AudioMix,
  BannerMessage,
  DifficultyId,
  GameState,
  RunSummary,
  UiSnapshot,
} from './types';
import { getWeatherIndex, WEATHER_COUNT, WEATHERS } from './weathers';

interface Obstacle {
  x: number;
  baseGy: number;
  baseGap: number;
  width: number;
  passed: boolean;
  nearMissAwarded: boolean;
  moveAmp: number;
  moveFreq: number;
  movePhase: number;
  breathAmp: number;
  breathFreq: number;
  breathPhase: number;
  isCounterPair: boolean;
}

interface Wisp {
  x: number;
  baseY: number;
  phase: number;
  collected: boolean;
  collectAnim: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  rgb: string;
  rise?: boolean;
  glow?: boolean;
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  rgb: string;
}

interface LightningBolt {
  segments: { x1: number; y1: number; x2: number; y2: number; w: number }[];
  life: number;
  maxLife: number;
}

interface Meteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  len: number;
}

interface Leaf {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  size: number;
  phase: number;
  color: string;
}

interface Firefly {
  x: number;
  y: number;
  phase: number;
  speed: number;
  r: number;
}

interface Bird {
  x: number;
  y: number;
  speed: number;
  phase: number;
  scale: number;
}

interface CabinLight {
  x: number;
  heightFrac: number;
  width: number;
  windows: number;
  flickerPhase: number;
}

interface WeatherFxParticle {
  x: number;
  y: number;
  v: number;
  plane: number; // 0 = far, 1 = mid, 2 = near
  p: number;
}

interface TrailPoint {
  x: number;
  y: number;
  age: number;
}

interface SavedData {
  bestByDifficulty: Record<DifficultyId, number>;
  difficulty: DifficultyId;
  audioMix: AudioMix;
}

const STORAGE_KEY = 'little-ember-v3';
const DEFAULT_BEST: Record<DifficultyId, number> = {
  gentle: 0,
  balanced: 0,
  fierce: 0,
  relentless: 0,
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function wrap(value: number, size: number): number {
  if (!Number.isFinite(size) || size <= 0 || !Number.isFinite(value)) return 0;
  return ((value % size) + size) % size;
}

function rgbStr(c: [number, number, number], a = 1): string {
  const r = Math.max(0, Math.min(255, c[0] | 0));
  const g = Math.max(0, Math.min(255, c[1] | 0));
  const b = Math.max(0, Math.min(255, c[2] | 0));
  return a >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a.toFixed(3)})`;
}

export class LittleEmberEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private audio = new EmberAudio();
  private onSnapshot: (snap: UiSnapshot) => void;

  private width = 1280;
  private height = 720;
  private scale = 1;
  private dpr = 1;
  private rafId = 0;
  private lastTime = 0;
  private disposed = false;

  // Persistent state
  private bestByDifficulty: Record<DifficultyId, number> = { ...DEFAULT_BEST };
  private difficulty: DifficultyId = 'balanced';
  private audioMix: AudioMix = { muted: false, music: 0.78, ambience: 0.75, sfx: 0.8 };

  // Game state
  private state: GameState = 'menu';
  private time = 0;
  private runTime = 0;
  private deadTime = 0;
  private score = 0;
  private previousBest = 0;
  private newBestTriggered = false;
  private wispsCollected = 0;
  private nearMisses = 0;
  private combo = 0;
  private comboDecay = 0;
  private weathersVisited: number[] = [0];
  private reachedDawn = false;
  private lastWeatherIdx = 0;
  private lastNearMissBannerTime = -10;
  private shake = 0;
  private bloomFlash = 0;
  private lightningFlash = 0;
  private blackoutAlpha = 0;
  private thunderDelay = -1;
  private thunderIntensity = 1;
  private wispGlowBoost = 0;
  private titleQuoteIdx = 0;
  private titleQuoteTimer = 0;
  private gustWarning = 0;
  private gustDirection = 0;
  private windCurrentY = 0;

  // Ember physics
  private emberY = 360;
  private emberVy = 0;
  private trail: TrailPoint[] = [];

  // Entities
  private obstacles: Obstacle[] = [];
  private wisps: Wisp[] = [];
  private particles: Particle[] = [];
  private ripples: Ripple[] = [];
  private bolts: LightningBolt[] = [];
  private meteors: Meteor[] = [];
  private leaves: Leaf[] = [];
  private fireflies: Firefly[] = [];
  private birds: Bird[] = [];
  private cabins: CabinLight[] = [];
  private weatherFx: WeatherFxParticle[] = [];
  private stars: { x: number; y: number; r: number; p: number; d: number; tint: string }[] = [];
  private fogBanks: { x: number; y: number; r: number; speed: number; alpha: number }[] = [];
  private windRibbons: { x: number; y: number; len: number; speed: number; phase: number; alpha: number }[] = [];
  private ridgeOffsets: number[][] = [];
  private treeSeeds: { x: number; h: number; w: number }[] = [];

  // Blended live weather state
  private cur = {
    topColor: [...WEATHERS[0].topColor] as [number, number, number],
    midColor: [...WEATHERS[0].midColor] as [number, number, number],
    bottomColor: [...WEATHERS[0].bottomColor] as [number, number, number],
    horizonGlow: [...WEATHERS[0].horizonGlow] as [number, number, number],
    pillarTop: [...WEATHERS[0].pillarTop] as [number, number, number],
    pillarBottom: [...WEATHERS[0].pillarBottom] as [number, number, number],
    accentRgb: [...WEATHERS[0].accentRgb] as [number, number, number],
    rain: 0,
    snow: 0,
    fog: 0,
    wind: 0,
    storm: 0,
    dawn: 0,
    aurora: 0,
    leaves: 0,
    dust: 0,
    meteors: 0.08,
    twilight: 0,
    fireflies: 0.9,
    thermalBias: 0,
  };

  private bannerCounter = 0;
  private banner: BannerMessage | null = null;
  private bannerExpiresAt = 0;
  private summary: RunSummary | null = null;
  private lastUiEmit = 0;

  private boundResize: () => void;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private resizeObserver: ResizeObserver | null = null;

  constructor(canvas: HTMLCanvasElement, onSnapshot: (snap: UiSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.onSnapshot = onSnapshot;

    this.loadSaved();
    this.audio.setMix(this.audioMix);
    this.initScenery();

    this.boundResize = () => this.resize();
    this.boundKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);

    this.resize();
    this.emberY = (this.height || 720) * 0.48;

    window.addEventListener('resize', this.boundResize);
    window.addEventListener('keydown', this.boundKeyDown);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas);
    }

    this.emitSnapshot(true);
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private loadSaved(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SavedData>;
        if (parsed.bestByDifficulty) {
          this.bestByDifficulty = { ...DEFAULT_BEST, ...parsed.bestByDifficulty };
        }
        if (parsed.difficulty && DIFFICULTY_MAP[parsed.difficulty]) {
          this.difficulty = parsed.difficulty;
        }
        if (parsed.audioMix) {
          this.audioMix = { ...this.audioMix, ...parsed.audioMix };
        }
      } else {
        // Carry over legacy best score from original HTML if present
        const legacy = Number(localStorage.getItem('ember-best2') || '0');
        if (legacy > 0) this.bestByDifficulty.balanced = legacy;
      }
    } catch {
      // Ignore storage errors
    }
  }

  private save(): void {
    try {
      const data: SavedData = {
        bestByDifficulty: this.bestByDifficulty,
        difficulty: this.difficulty,
        audioMix: this.audioMix,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage errors
    }
  }

  private initScenery(): void {
    // Stars with subtle warm/cool tints
    const tints = ['#ffffff', '#fff2dc', '#dceaff', '#ffe6c4', '#eef3ff'];
    this.stars = Array.from({ length: 120 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.8,
      r: Math.random() * 1.5 + 0.35,
      p: Math.random() * Math.PI * 2,
      d: Math.random() * 0.75 + 0.18,
      tint: tints[Math.floor(Math.random() * tints.length)],
    }));

    // Parallax mountain ridge control points (3 layers)
    this.ridgeOffsets = [0, 1, 2].map((layer) =>
      Array.from({ length: 28 }, (_, i) => {
        const base = layer === 0 ? 0.18 : layer === 1 ? 0.12 : 0.065;
        return base + Math.sin(i * 0.65 + layer * 2.1) * 0.045 + Math.random() * 0.035;
      })
    );

    // Distant solitary pine trees along horizon
    this.treeSeeds = Array.from({ length: 26 }, () => ({
      x: Math.random(),
      h: 0.032 + Math.random() * 0.042,
      w: 0.012 + Math.random() * 0.01,
    }));

    // Distant glowing cabin windows (heartfelt home motif)
    this.cabins = Array.from({ length: 5 }, (_, i) => ({
      x: (i + 0.35 + Math.random() * 0.3) / 5,
      heightFrac: 0.025 + Math.random() * 0.022,
      width: 14 + Math.random() * 8,
      windows: 1 + (i % 2),
      flickerPhase: Math.random() * Math.PI * 2,
    }));

    // Weather particles pool (rain & snow share 180 slots across 3 depth planes)
    this.weatherFx = Array.from({ length: 180 }, () => {
      const plane = Math.floor(Math.random() * 3);
      return {
        x: Math.random(),
        y: Math.random(),
        v: 0.65 + plane * 0.32 + Math.random() * 0.25,
        plane,
        p: Math.random() * Math.PI * 2,
      };
    });

    // Swirling fog banks
    this.fogBanks = Array.from({ length: 8 }, (_, i) => ({
      x: Math.random() * 1.4 - 0.2,
      y: 0.12 + (i / 8) * 0.78,
      r: 0.2 + Math.random() * 0.18,
      speed: 0.012 + Math.random() * 0.02,
      alpha: 0.16 + Math.random() * 0.14,
    }));

    // Autumn leaves
    const leafColors = ['#d95e3a', '#e9893d', '#c73e3a', '#f2b14c', '#b44f3c'];
    this.leaves = Array.from({ length: 46 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: -0.15 - Math.random() * 0.2,
      vy: 0.05 + Math.random() * 0.12,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 4.5,
      size: 4 + Math.random() * 5,
      phase: Math.random() * Math.PI * 2,
      color: leafColors[Math.floor(Math.random() * leafColors.length)],
    }));

    // Fireflies / motes
    this.fireflies = Array.from({ length: 34 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.92,
      phase: Math.random() * Math.PI * 2,
      speed: 0.01 + Math.random() * 0.022,
      r: 1.5 + Math.random() * 2.2,
    }));

    // Wind ribbons
    this.windRibbons = Array.from({ length: 18 }, () => ({
      x: Math.random(),
      y: 0.08 + Math.random() * 0.84,
      len: 70 + Math.random() * 110,
      speed: 0.65 + Math.random() * 0.75,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.06 + Math.random() * 0.14,
    }));

    // Dawn gliding birds
    this.birds = Array.from({ length: 9 }, () => ({
      x: Math.random(),
      y: 0.18 + Math.random() * 0.38,
      speed: 0.03 + Math.random() * 0.025,
      phase: Math.random() * Math.PI * 2,
      scale: 0.65 + Math.random() * 0.65,
    }));
  }

  private resize(): void {
    const rawW = window.innerWidth || this.canvas.clientWidth || 0;
    const rawH = window.innerHeight || this.canvas.clientHeight || 0;
    if (rawW <= 0 || rawH <= 0 || !Number.isFinite(rawW) || !Number.isFinite(rawH)) {
      this.width = 0;
      this.height = 0;
      return;
    }
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = rawW;
    this.height = rawH;
    this.canvas.width = Math.max(1, Math.floor(this.width * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(this.height * this.dpr));
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // Responsive scale preserving comfortable vertical & mobile geometry
    this.scale = Math.max(0.64, Math.min(this.height / 720, (this.width / 400) * 1.05, 1.32));
  }

  private emberX(): number {
    return this.width * (this.width < 640 ? 0.25 : 0.28);
  }

  // ---------- Public API for React ----------

  public setDifficulty(id: DifficultyId): void {
    this.difficulty = id;
    this.save();
    this.emitSnapshot(true);
  }

  public setAudioMix(partial: Partial<AudioMix>): void {
    this.audio.unlock();
    this.audioMix = { ...this.audioMix, ...partial };
    this.audio.setMix(this.audioMix);
    this.save();
    this.emitSnapshot(true);
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.setAudioMix({ muted: !this.audioMix.muted });
  }

  public startRun(): void {
    this.audio.unlock();
    this.resetRun();
    this.state = 'play';
    this.flap(false);
    const w0 = WEATHERS[0];
    this.showBanner(
      w0.name,
      w0.quotes[Math.floor(Math.random() * w0.quotes.length)],
      'weather',
      4800
    );
    this.audio.playWeatherTransition(0);
    this.emitSnapshot(true);
  }

  public togglePause(): void {
    if (this.state === 'play') {
      this.state = 'paused';
      this.emitSnapshot(true);
    } else if (this.state === 'paused') {
      this.state = 'play';
      this.lastTime = performance.now();
      this.emitSnapshot(true);
    }
  }

  public returnToMenu(): void {
    this.state = 'menu';
    this.obstacles = [];
    this.wisps = [];
    this.trail = [];
    this.banner = null;
    this.summary = null;
    this.emberY = this.height * 0.48;
    this.emberVy = 0;
    this.emitSnapshot(true);
  }

  public handleCanvasTap(): void {
    this.audio.unlock();
    if (this.state === 'play') {
      this.flap(true);
    } else if (this.state === 'dead' && this.deadTime > 0.72) {
      this.startRun();
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('keydown', this.boundKeyDown);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.code === 'KeyM') {
      this.toggleMute();
      return;
    }
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (this.state === 'play' || this.state === 'paused') {
        e.preventDefault();
        this.togglePause();
      }
      return;
    }
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      if (e.repeat) return;
      this.audio.unlock();
      if (this.state === 'menu') {
        this.startRun();
      } else if (this.state === 'play') {
        this.flap(true);
      } else if (this.state === 'dead' && this.deadTime > 0.72) {
        this.startRun();
      }
    }
  }

  private resetRun(): void {
    this.score = 0;
    this.runTime = 0;
    this.deadTime = 0;
    this.wispsCollected = 0;
    this.nearMisses = 0;
    this.combo = 0;
    this.comboDecay = 0;
    this.weathersVisited = [0];
    this.reachedDawn = false;
    this.lastWeatherIdx = 0;
    this.previousBest = this.bestByDifficulty[this.difficulty] || 0;
    this.newBestTriggered = false;
    this.obstacles = [];
    this.wisps = [];
    this.particles = [];
    this.ripples = [];
    this.bolts = [];
    this.trail = [];
    this.banner = null;
    this.summary = null;
    this.shake = 0;
    this.bloomFlash = 0;
    this.lightningFlash = 0;
    this.blackoutAlpha = 0;
    this.thunderDelay = -1;
    this.wispGlowBoost = 0;
    this.gustWarning = 0;
    this.windCurrentY = 0;
    this.emberY = this.height * 0.46;
    this.emberVy = 0;
  }

  private flap(withBurst: boolean): void {
    const cfg = DIFFICULTY_MAP[this.difficulty];
    this.emberVy = cfg.flapVelocity * this.scale;
    this.audio.playFlap();
    if (withBurst) {
      this.burst(this.emberX() - 2 * this.scale, this.emberY + 8 * this.scale, 6, 65 * this.scale, '255,202,126', true);
    }
  }

  private showBanner(
    eyebrow: string,
    quote: string,
    kind: BannerMessage['kind'],
    durationMs = 4600
  ): void {
    this.bannerCounter++;
    this.banner = { id: this.bannerCounter, eyebrow, quote, kind, durationMs };
    this.bannerExpiresAt = performance.now() + durationMs;
    this.emitSnapshot(true);
  }

  private buzz(ms: number): void {
    try {
      navigator.vibrate?.(ms);
    } catch {
      // Ignore
    }
  }

  private burst(
    px: number,
    py: number,
    count: number,
    speed: number,
    rgb: string,
    rise = false,
    glow = false
  ): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (0.28 + Math.random() * 0.85) * speed;
      this.particles.push({
        x: px,
        y: py,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0,
        maxLife: 0.55 + Math.random() * 1.15,
        size: (1.2 + Math.random() * 2.5) * this.scale,
        rgb,
        rise,
        glow,
      });
    }
  }

  private spawnRipple(px: number, py: number, maxR: number, rgb: string): void {
    this.ripples.push({ x: px, y: py, radius: 6 * this.scale, maxRadius: maxR, alpha: 0.85, rgb });
  }

  private spawnObstacle(): void {
    const cfg = DIFFICULTY_MAP[this.difficulty];
    const wIdx = getWeatherIndex(this.score, cfg.pillarsPerWeather);
    const w = WEATHERS[wIdx];
    const last = this.obstacles.length ? this.obstacles[this.obstacles.length - 1] : null;
    const lastGy = last ? last.baseGy : this.height * 0.5;
    const s = this.scale;

    const spread = 0.36 + Math.min(this.score, 40) * 0.0045;
    const rawGy = lastGy + (Math.random() - 0.5) * this.height * spread;
    const baseGy = Math.max(this.height * 0.26, Math.min(this.height * 0.74, rawGy));

    // Gap scales gracefully with difficulty + slight mercy during Dawn
    const baseGapPx = Math.max(
      cfg.minGap * s,
      cfg.baseGap * s - this.score * cfg.gapShrinkPerScore * s
    );
    const gap = Math.min(this.height * 0.44, baseGapPx + (w.dawn > 0.7 ? 24 * s : 0));

    // Moving gate behavior
    let moveAmp = 0;
    let moveFreq = 1.45;
    let isCounterPair = false;
    let movePhase = Math.random() * Math.PI * 2;

    if (this.score >= cfg.movingStartScore && Math.random() < cfg.movingChanceBase) {
      const ramp = Math.min(1, (this.score - cfg.movingStartScore) / 22);
      moveAmp = (18 + ramp * (cfg.movingAmpMax - 18)) * s * (0.7 + Math.random() * 0.4);
      moveFreq = 1.25 + ramp * 0.85 + Math.random() * 0.35;
    }

    // Counter-oscillating pairs on harder progress
    if (
      last &&
      this.score >= cfg.counterPairStartScore &&
      Math.random() < cfg.counterPairChance &&
      last.moveAmp > 0
    ) {
      isCounterPair = true;
      moveAmp = last.moveAmp * 0.95;
      moveFreq = last.moveFreq;
      movePhase = last.movePhase + Math.PI;
    }

    // Breathing gate (expands and contracts rhythmically)
    let breathAmp = 0;
    if (this.score >= cfg.breathingStartScore && Math.random() < cfg.breathingChance) {
      breathAmp = Math.min(gap * 0.17, 24 * s);
    }

    const obstacle: Obstacle = {
      x: this.width + 72 * s,
      baseGy,
      baseGap: gap,
      width: 66 * s,
      passed: false,
      nearMissAwarded: false,
      moveAmp,
      moveFreq,
      movePhase,
      breathAmp,
      breathFreq: 1.3 + Math.random() * 0.6,
      breathPhase: Math.random() * Math.PI * 2,
      isCounterPair,
    };

    this.obstacles.push(obstacle);

    // Optional collectible Memory Wisp tucked along riskier edge or inside gap
    if (Math.random() < cfg.wispSpawnChance) {
      const offsetFrac = (Math.random() - 0.5) * 0.52;
      this.wisps.push({
        x: obstacle.x + obstacle.width * 0.5,
        baseY: Math.max(this.height * 0.16, Math.min(this.height * 0.84, baseGy + gap * offsetFrac)),
        phase: Math.random() * Math.PI * 2,
        collected: false,
        collectAnim: 0,
      });
    }
  }

  private getObstacleBounds(o: Obstacle): { centerY: number; gap: number } {
    const s = this.scale;
    const gap = Math.max(
      98 * s,
      o.baseGap + Math.sin(this.time * o.breathFreq + o.breathPhase) * o.breathAmp
    );
    const rawCenter = o.baseGy + Math.sin(this.time * o.moveFreq + o.movePhase) * o.moveAmp;
    const centerY = Math.max(gap * 0.5 + 18 * s, Math.min(this.height - gap * 0.5 - 18 * s, rawCenter));
    return { centerY, gap };
  }

  private createLightningBolt(): LightningBolt {
    const segments: LightningBolt['segments'] = [];
    const startX = this.width * (0.2 + Math.random() * 0.65);
    const fork = (x: number, y: number, angle: number, len: number, width: number, depth: number) => {
      if (depth > 3 || y > this.height * 0.92) return;
      let cx = x;
      let cy = y;
      const steps = depth === 0 ? 11 : 5;
      for (let i = 0; i < steps; i++) {
        const a = angle + (Math.random() - 0.5) * 0.85;
        const stepLen = len * (0.7 + Math.random() * 0.6);
        const nx = cx + Math.sin(a) * stepLen;
        const ny = cy + Math.cos(a) * stepLen;
        segments.push({ x1: cx, y1: cy, x2: nx, y2: ny, w: width * (1 - i / (steps + 2)) });
        if (depth < 2 && Math.random() < 0.28) {
          fork(nx, ny, a + (Math.random() < 0.5 ? -0.55 : 0.55), len * 0.72, width * 0.58, depth + 1);
        }
        cx = nx;
        cy = ny;
      }
    };
    fork(startX, -10, (Math.random() - 0.5) * 0.25, this.height * 0.08, 3.2 * this.scale, 0);
    return { segments, life: 0, maxLife: 0.42 };
  }

  private die(): void {
    if (this.state !== 'play') return;
    const cfg = DIFFICULTY_MAP[this.difficulty];
    const wIdx = getWeatherIndex(this.score, cfg.pillarsPerWeather);
    const weather = WEATHERS[wIdx];

    this.state = 'dead';
    this.deadTime = 0;
    this.shake = 0.62;
    this.bloomFlash = 0.65;
    this.audio.playFade();
    this.buzz(65);
    this.burst(this.emberX(), this.emberY, 68, 250 * this.scale, '255,204,126', true, true);
    this.burst(this.emberX(), this.emberY, 26, 120 * this.scale, '255,244,218', true, true);
    this.spawnRipple(this.emberX(), this.emberY, 175 * this.scale, '255,214,148');

    const isNewBest = this.score > this.previousBest && this.score > 0;
    if (isNewBest) {
      this.bestByDifficulty[this.difficulty] = this.score;
      this.save();
    }

    const picked = pickDeathQuote(this.score, isNewBest, this.reachedDawn, this.difficulty, weather.id);
    this.summary = {
      score: this.score,
      best: Math.max(this.bestByDifficulty[this.difficulty], this.score),
      isNewBest,
      previousBest: this.previousBest,
      wispsCollected: this.wispsCollected,
      nearMisses: this.nearMisses,
      cyclesCompleted: Math.floor(this.score / (WEATHER_COUNT * cfg.pillarsPerWeather)),
      weatherIndex: wIdx,
      weatherName: weather.name,
      weatherEpitaph: weather.epitaph,
      weathersVisited: [...this.weathersVisited],
      deathTitle: picked.title,
      deathQuote: picked.quote,
      difficulty: this.difficulty,
      durationSec: Math.round(this.runTime),
      reachedDawn: this.reachedDawn,
    };

    this.banner = null;
    this.emitSnapshot(true);
  }

  private loop = (now: number): void => {
    if (this.disposed) return;
    const rawDt = Math.min(0.036, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (this.state !== 'paused') {
      this.update(rawDt, now);
    } else {
      // Keep audio softly hushed on pause
      this.audio.update(rawDt, this.time, 'paused', this.lastWeatherIdx, this.cur, 0, 0, 0);
    }

    this.draw();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(rawDt: number, nowMs: number): void {
    // Gentle slow-motion immediately after falling for emotional weight
    const timeScale = this.state === 'dead' && this.deadTime < 0.9 ? lerp(0.28, 1, this.deadTime / 0.9) : 1;
    const dt = rawDt * timeScale;
    this.time += dt;

    // Expire banner cleanly
    if (this.banner && nowMs >= this.bannerExpiresAt) {
      this.banner = null;
      this.emitSnapshot(true);
    }

    // Rotate subtle title quote gently on menu
    if (this.state === 'menu') {
      this.titleQuoteTimer += rawDt;
      if (this.titleQuoteTimer > 7.5) {
        this.titleQuoteTimer = 0;
        this.titleQuoteIdx = (this.titleQuoteIdx + 1) % TITLE_QUOTES.length;
        this.emitSnapshot(true);
      }
    }

    const cfg = DIFFICULTY_MAP[this.difficulty];
    const targetWeatherIdx = this.state === 'menu' ? 0 : getWeatherIndex(this.score, cfg.pillarsPerWeather);
    const tw = WEATHERS[targetWeatherIdx];
    const blend = 1 - Math.exp(-rawDt * 0.95);

    const colorKeys: ('topColor' | 'midColor' | 'bottomColor' | 'horizonGlow' | 'pillarTop' | 'pillarBottom' | 'accentRgb')[] = [
      'topColor',
      'midColor',
      'bottomColor',
      'horizonGlow',
      'pillarTop',
      'pillarBottom',
      'accentRgb',
    ];
    for (const ck of colorKeys) {
      for (let i = 0; i < 3; i++) {
        this.cur[ck][i] += (tw[ck][i] - this.cur[ck][i]) * blend;
      }
    }
    const numKeys: (
      | 'rain'
      | 'snow'
      | 'fog'
      | 'wind'
      | 'storm'
      | 'dawn'
      | 'aurora'
      | 'leaves'
      | 'dust'
      | 'meteors'
      | 'twilight'
      | 'fireflies'
      | 'thermalBias'
    )[] = [
      'rain',
      'snow',
      'fog',
      'wind',
      'storm',
      'dawn',
      'aurora',
      'leaves',
      'dust',
      'meteors',
      'twilight',
      'fireflies',
      'thermalBias',
    ];
    for (const nk of numKeys) {
      this.cur[nk] += (tw[nk] - this.cur[nk]) * blend;
    }

    const s = this.scale;
    const ex = this.emberX();
    const emberR = 11 * s;

    // Gentle living wind current oscillation with gusts
    const gustWave =
      Math.sin(this.time * 0.92) * 0.55 +
      Math.sin(this.time * 2.15 + 1.3) * 0.35 +
      Math.sin(this.time * 0.37 + 0.6) * 0.45 * this.cur.thermalBias;
    const gustForce =
      this.cur.wind * cfg.windMultiplier * cfg.gustIntensity * s * gustWave;
    this.windCurrentY = gustForce;

    // Early visual & audio warning when gust intensifies
    const gustNorm = Math.abs(gustForce) / Math.max(120 * s, 380 * s);
    this.gustWarning = this.state === 'play' && gustNorm > 0.5 ? Math.min(1, (gustNorm - 0.5) * 1.9) : 0;
    this.gustDirection = gustForce < 0 ? -1 : 1;

    if (this.state === 'menu') {
      this.emberY = this.height * 0.47 + Math.sin(this.time * 1.85) * 14 * s;
      // Gentle resting embers floating up
      if (Math.random() < rawDt * 18) {
        this.particles.push({
          x: ex + (Math.random() - 0.5) * 8 * s,
          y: this.emberY + (Math.random() - 0.5) * 6 * s,
          vx: -28 * s - Math.random() * 22 * s,
          vy: -24 * s - Math.random() * 28 * s,
          life: 0,
          maxLife: 0.9 + Math.random() * 0.8,
          size: (1 + Math.random() * 1.6) * s,
          rgb: '255,196,118',
          rise: true,
        });
      }
    }

    if (this.state === 'play') {
      this.runTime += rawDt;
      this.wispGlowBoost = Math.max(0, this.wispGlowBoost - rawDt * 0.45);
      if (this.comboDecay > 0) {
        this.comboDecay -= rawDt;
        if (this.comboDecay <= 0) this.combo = 0;
      }

      // Physics with wind current
      const gravity = cfg.gravity * s;
      this.emberVy += (gravity + gustForce) * dt;
      this.emberVy = Math.max(-720 * s, Math.min(820 * s, this.emberVy));
      this.emberY += this.emberVy * dt;

      if (this.emberY < emberR) {
        this.emberY = emberR;
        if (this.emberVy < 0) this.emberVy = 0;
      }
      if (this.emberY > this.height - emberR * 0.7) {
        this.die();
      }

      // Scrolling speed climbs gracefully
      const speed = (cfg.baseSpeed + Math.min(cfg.maxSpeedBonus, this.score * cfg.speedRampPerScore)) * s;
      const spacing = Math.max(cfg.minSpacing * s, cfg.baseSpacing * s - this.score * cfg.spacingShrinkPerScore * s);

      if (!this.obstacles.length || this.obstacles[this.obstacles.length - 1].x < this.width - spacing) {
        this.spawnObstacle();
      }

      const rr = emberR * cfg.hitboxScale;

      for (let i = this.obstacles.length - 1; i >= 0; i--) {
        const o = this.obstacles[i];
        o.x -= speed * dt;
        const { centerY, gap } = this.getObstacleBounds(o);
        const topEdge = centerY - gap * 0.5;
        const botEdge = centerY + gap * 0.5;

        // Pass pillar!
        if (!o.passed && o.x + o.width < ex) {
          o.passed = true;
          this.score++;
          this.combo++;
          this.comboDecay = 5.5;
          const wIdxNow = getWeatherIndex(this.score, cfg.pillarsPerWeather);
          this.audio.playPass(this.score, wIdxNow);
          this.buzz(6);
          this.burst(ex, this.emberY, 12, 95 * s, '255,222,158', true);

          // Check Personal Best passed mid-run!
          if (!this.newBestTriggered && this.previousBest >= 3 && this.score > this.previousBest) {
            this.newBestTriggered = true;
            this.audio.playNewRecord();
            this.bloomFlash = 0.35;
            this.spawnRipple(ex, this.emberY, 210 * s, '255,232,168');
            this.burst(ex, this.emberY, 32, 190 * s, '255,236,178', true, true);
            this.showBanner(
              'New personal best',
              NEW_BEST_QUOTES[Math.floor(Math.random() * NEW_BEST_QUOTES.length)],
              'record',
              4200
            );
          }

          // Check milestone quote
          const milestone = MILESTONE_QUOTES[this.score];
          if (milestone) {
            this.showBanner(milestone.eyebrow, milestone.quote, 'milestone', 4800);
          }

          // Weather chapter transition
          if (wIdxNow !== this.lastWeatherIdx) {
            this.lastWeatherIdx = wIdxNow;
            if (!this.weathersVisited.includes(wIdxNow)) {
              this.weathersVisited.push(wIdxNow);
            }
            if (WEATHERS[wIdxNow].id === 'golden-dawn') {
              this.reachedDawn = true;
              this.bloomFlash = 0.42;
            }
            this.audio.playWeatherTransition(wIdxNow);
            const nw = WEATHERS[wIdxNow];
            const quote = nw.quotes[Math.floor(Math.random() * nw.quotes.length)];
            this.showBanner(nw.name, quote, 'weather', 5200);
          }
        }

        // Collision check & near-miss grace detection
        const insideX = ex + rr > o.x && ex - rr < o.x + o.width;
        if (insideX && this.state === 'play') {
          if (this.emberY - rr < topEdge || this.emberY + rr > botEdge) {
            this.die();
            break;
          }
          const topClear = this.emberY - rr - topEdge;
          const botClear = botEdge - (this.emberY + rr);
          const minClear = Math.min(topClear, botClear);
          if (!o.nearMissAwarded && minClear < 14 * s) {
            o.nearMissAwarded = true;
            this.nearMisses++;
            this.audio.playNearMiss();
            this.burst(ex, this.emberY + (topClear < botClear ? -8 * s : 8 * s), 9, 85 * s, '255,244,218');
            if (this.time - this.lastNearMissBannerTime > 6.5 && !this.banner) {
              this.lastNearMissBannerTime = this.time;
              this.showBanner(
                'Near miss',
                NEAR_MISS_WHISPERS[Math.floor(Math.random() * NEAR_MISS_WHISPERS.length)],
                'near-miss',
                2100
              );
            }
          }
        }

        if (o.x < -o.width - 40) {
          this.obstacles.splice(i, 1);
        }
      }

      // Update collectible Memory Wisps
      for (let i = this.wisps.length - 1; i >= 0; i--) {
        const w = this.wisps[i];
        w.x -= speed * dt;
        const wy = w.baseY + Math.sin(this.time * 3.1 + w.phase) * 12 * s;
        if (!w.collected) {
          const dist = Math.hypot(w.x - ex, wy - this.emberY);
          if (dist < 30 * s) {
            w.collected = true;
            this.wispsCollected++;
            this.wispGlowBoost = Math.min(1.4, this.wispGlowBoost + 0.65);
            this.audio.playWispCollect(targetWeatherIdx);
            this.buzz(12);
            this.spawnRipple(w.x, wy, 90 * s, '255,232,168');
            this.burst(w.x, wy, 20, 130 * s, '255,236,176', true, true);
          }
        } else {
          w.collectAnim += rawDt * 2.8;
        }
        if (w.x < -40 || w.collectAnim >= 1) {
          this.wisps.splice(i, 1);
        }
      }

      // Trail ribbon
      this.trail.unshift({ x: ex, y: this.emberY, age: 0 });
      if (this.trail.length > 26) this.trail.pop();
      for (const tp of this.trail) {
        tp.x -= speed * dt * 0.92;
        tp.age += rawDt;
      }

      // Trailing living flame sparks pulled by wind
      if (Math.random() < rawDt * (38 + (this.cur.wind / 485) * 32)) {
        this.particles.push({
          x: ex - 4 * s,
          y: this.emberY + (Math.random() - 0.5) * 6 * s,
          vx: -speed * 0.34 - Math.random() * 48 * s,
          vy: (Math.random() - 0.5) * 32 * s + gustForce * 0.08,
          life: 0,
          maxLife: 0.48 + Math.random() * 0.65,
          size: (1.0 + Math.random() * 1.9) * s,
          rgb: Math.random() < 0.35 ? '255,232,168' : '255,156,74',
          rise: true,
        });
      }
    }

    if (this.state === 'dead') {
      this.deadTime += rawDt;
    }

    // Lightning & storm blackout
    if (this.cur.storm > 0.35 && Math.random() < rawDt * (this.cur.storm * 0.42)) {
      this.lightningFlash = 0.9 + Math.random() * 0.3;
      this.thunderDelay = 0.18 + Math.random() * 0.55;
      this.thunderIntensity = 0.65 + Math.random() * 0.5;
      this.bolts.push(this.createLightningBolt());
      if (cfg.stormBlackout && this.state === 'play') {
        this.blackoutAlpha = 0.58;
      }
    }
    if (this.lightningFlash > 0) this.lightningFlash = Math.max(0, this.lightningFlash - rawDt * 2.8);
    if (this.blackoutAlpha > 0) this.blackoutAlpha = Math.max(0, this.blackoutAlpha - rawDt * 0.52);
    if (this.bloomFlash > 0) this.bloomFlash = Math.max(0, this.bloomFlash - rawDt * 1.35);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - rawDt * 1.8);
    if (this.thunderDelay >= 0) {
      this.thunderDelay -= rawDt;
      if (this.thunderDelay < 0) {
        this.audio.playThunder(this.thunderIntensity);
      }
    }

    // Lightning bolt decay
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      this.bolts[i].life += rawDt;
      if (this.bolts[i].life >= this.bolts[i].maxLife) this.bolts.splice(i, 1);
    }

    // Shooting stars / meteors
    if (this.cur.meteors > 0.05 && Math.random() < rawDt * (0.35 + this.cur.meteors * 2.4)) {
      const mx = Math.random() * this.width * 1.15;
      const my = -20 + Math.random() * this.height * 0.3;
      const spd = (380 + Math.random() * 280) * s;
      this.meteors.push({
        x: mx,
        y: my,
        vx: -spd * 0.92,
        vy: spd * 0.48,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.85,
        len: (75 + Math.random() * 85) * s,
      });
    }
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.life += dt;
      if (m.life >= m.maxLife) this.meteors.splice(i, 1);
    }

    // Rain / snow weather particles
    const snowDominant = this.cur.snow > this.cur.rain;
    for (const f of this.weatherFx) {
      if (snowDominant) {
        const windDrift = (this.cur.wind / 485) * 0.65;
        f.y += dt * (0.11 + windDrift * 0.14) * f.v;
        f.x += dt * (Math.sin(this.time * 1.1 + f.p) * 0.045 - (0.04 + windDrift * 0.62) * f.v);
      } else {
        const windTilt = (this.cur.wind / 485) * 0.55;
        f.y += dt * (1.35 + this.cur.rain * 0.35) * f.v;
        f.x += dt * (-0.16 - windTilt) * f.v;
      }
      if (f.y > 1.08) {
        f.y = -0.06;
        f.x = Math.random() * 1.3;
      }
      if (f.x < -0.1) f.x = 1.12;
      if (f.x > 1.25) f.x = -0.06;
    }

    // Autumn leaves
    if (this.cur.leaves > 0.02) {
      for (const l of this.leaves) {
        l.x += (l.vx - (this.cur.wind / 485) * 0.32) * dt;
        l.y += (l.vy + Math.sin(this.time * 2.2 + l.phase) * 0.09) * dt;
        l.rot += l.vrot * dt;
        if (l.x < -0.06) {
          l.x = 1.06;
          l.y = Math.random() * 0.9;
        }
        if (l.y > 1.06) {
          l.y = -0.06;
          l.x = Math.random() * 1.1;
        }
      }
    }

    // Fog drift
    if (this.cur.fog > 0.01) {
      for (const fb of this.fogBanks) {
        fb.x -= (fb.speed + (this.cur.wind / 485) * 0.055) * dt;
        if (fb.x < -0.45) fb.x = 1.35;
      }
    }

    // Fireflies
    if (this.cur.fireflies > 0.02) {
      for (const ff of this.fireflies) {
        ff.x -= ff.speed * dt;
        ff.y += Math.sin(this.time * 1.2 + ff.phase) * 0.015 * dt;
        if (ff.x < -0.04) {
          ff.x = 1.04;
          ff.y = Math.random() * 0.9;
        }
      }
    }

    // Wind ribbons
    for (const wr of this.windRibbons) {
      wr.x -= wr.speed * (0.45 + this.cur.wind / 380) * dt;
      if (wr.x < -0.25) {
        wr.x = 1.18;
        wr.y = 0.08 + Math.random() * 0.84;
      }
    }

    // Dawn birds
    if (this.cur.dawn > 0.35) {
      for (const b of this.birds) {
        b.x -= b.speed * dt;
        if (b.x < -0.08) {
          b.x = 1.08;
          b.y = 0.16 + Math.random() * 0.36;
        }
      }
    }

    // Spark particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.rise) p.vy -= 28 * s * dt;
      if (this.state === 'dead') {
        p.vx *= 0.985;
        p.vy *= 0.985;
      }
      if (p.life >= p.maxLife) this.particles.splice(i, 1);
    }

    // Expanding glow ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.radius += (rp.maxRadius - rp.radius) * Math.min(1, rawDt * 4.5);
      rp.alpha -= rawDt * 1.15;
      if (rp.alpha <= 0.01) this.ripples.splice(i, 1);
    }

    // Audio landscape live mixing
    const tension = this.difficulty === 'relentless' ? 1 : this.difficulty === 'fierce' ? 0.78 : 0.42;
    this.audio.update(
      rawDt,
      this.time,
      this.state,
      targetWeatherIdx,
      this.cur,
      gustForce / Math.max(1, 300 * s),
      this.combo,
      tension
    );

    // Throttled snapshot updates to React (~8Hz or immediate on events)
    if (nowMs - this.lastUiEmit > 120) {
      this.emitSnapshot(false);
    }
  }

  private emitSnapshot(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastUiEmit < 100) return;
    this.lastUiEmit = now;

    const cfg = DIFFICULTY_MAP[this.difficulty];
    const wIdx = this.state === 'menu' ? 0 : getWeatherIndex(this.score, cfg.pillarsPerWeather);
    const weather = WEATHERS[wIdx];
    const inChapter = this.score % cfg.pillarsPerWeather;

    this.onSnapshot({
      state: this.state,
      score: this.score,
      best: this.bestByDifficulty[this.difficulty] || 0,
      bestByDifficulty: { ...this.bestByDifficulty },
      difficulty: this.difficulty,
      wispsCollected: this.wispsCollected,
      combo: this.combo,
      weatherIndex: wIdx,
      weatherName: weather.name,
      weatherProgress: inChapter / cfg.pillarsPerWeather,
      cycleNumber: 1 + Math.floor(this.score / (WEATHER_COUNT * cfg.pillarsPerWeather)),
      isDarkText: this.cur.dawn > 0.72,
      gustWarning: this.gustWarning,
      gustDirection: this.gustDirection,
      audioMix: { ...this.audioMix },
      banner: this.banner,
      summary: this.summary,
      titleQuote: TITLE_QUOTES[this.titleQuoteIdx],
    });
  }

  // ---------- Rendering Pipeline ----------

  private draw(): void {
    if (this.width <= 1 || this.height <= 1) {
      this.resize();
      if (this.width <= 1 || this.height <= 1) return;
    }
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    const s = Number.isFinite(this.scale) && this.scale > 0 ? this.scale : 1;
    const ex = this.emberX();
    const ey = Number.isFinite(this.emberY) ? this.emberY : H * 0.48;
    if (!Number.isFinite(ex) || !Number.isFinite(ey)) return;

    ctx.save();

    if (this.shake > 0) {
      const mag = 11 * this.shake * this.shake;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // 1. Rich 3-stop sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, rgbStr(this.cur.topColor));
    sky.addColorStop(0.56, rgbStr(this.cur.midColor));
    sky.addColorStop(1, rgbStr(this.cur.bottomColor));
    ctx.fillStyle = sky;
    ctx.fillRect(-30, -30, W + 60, H + 60);

    // 2. Horizon atmospheric glow
    const hg = ctx.createRadialGradient(W * 0.68, H * 0.98, 0, W * 0.68, H * 0.98, H * 0.85);
    hg.addColorStop(0, rgbStr(this.cur.horizonGlow, 0.24 + this.cur.dawn * 0.65));
    hg.addColorStop(0.45, rgbStr(this.cur.horizonGlow, 0.08 + this.cur.dawn * 0.28));
    hg.addColorStop(1, rgbStr(this.cur.horizonGlow, 0));
    ctx.fillStyle = hg;
    ctx.fillRect(0, 0, W, H);

    // 3. Celestial moon (gentle presence during clear night, aurora, snow, meteors)
    const moonVis = Math.max(
      0,
      1 - this.cur.dawn * 1.4 - this.cur.fog * 0.85 - this.cur.storm * 0.95 - this.cur.dust * 0.8
    );
    if (moonVis > 0.08) {
      const mx = W * 0.78;
      const my = H * 0.2;
      const mr = 26 * s;
      const mHalo = ctx.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 5.2);
      mHalo.addColorStop(0, `rgba(255,244,220,${(0.28 * moonVis).toFixed(3)})`);
      mHalo.addColorStop(0.45, `rgba(200,220,255,${(0.08 * moonVis).toFixed(3)})`);
      mHalo.addColorStop(1, 'rgba(200,220,255,0)');
      ctx.fillStyle = mHalo;
      ctx.beginPath();
      ctx.arc(mx, my, mr * 5.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.82 * moonVis;
      ctx.fillStyle = '#fff5e0';
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
      // Subtle crescent shadow for warmth
      ctx.fillStyle = rgbStr(this.cur.topColor, 0.82);
      ctx.beginPath();
      ctx.arc(mx - mr * 0.34, my - mr * 0.14, mr * 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 4. Twinkling stars
    const starAlpha = Math.max(
      0,
      1 - this.cur.dawn * 0.95 - this.cur.fog * 0.78 - this.cur.rain * 0.55 - this.cur.dust * 0.75
    );
    if (starAlpha > 0.02) {
      for (const st of this.stars) {
        const sx = wrap(st.x * W - this.time * st.d * 10 * s, W);
        const tw = 0.3 + 0.7 * Math.abs(Math.sin(this.time * (0.7 + st.d) + st.p));
        ctx.globalAlpha = tw * starAlpha * 0.85;
        ctx.fillStyle = st.tint;
        ctx.beginPath();
        ctx.arc(sx, st.y * H, st.r * s * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // 5. Flowing Aurora Borealis ribbons
    if (this.cur.aurora > 0.02) {
      this.drawAurora(ctx, W, H, this.cur.aurora);
    }

    // 6. Shooting stars / meteors
    for (const m of this.meteors) {
      const a = 1 - m.life / m.maxLife;
      const mag = Math.hypot(m.vx, m.vy) || 1;
      const tx = m.x - (m.vx / mag) * m.len;
      const ty = m.y - (m.vy / mag) * m.len;
      const mg = ctx.createLinearGradient(m.x, m.y, tx, ty);
      mg.addColorStop(0, `rgba(255,248,224,${(a * 0.95).toFixed(3)})`);
      mg.addColorStop(0.28, `rgba(255,212,148,${(a * 0.45).toFixed(3)})`);
      mg.addColorStop(1, 'rgba(255,200,140,0)');
      ctx.strokeStyle = mg;
      ctx.lineWidth = 2.1 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }

    // 7. Dawn rising sun & sweeping god rays
    if (this.cur.dawn > 0.02) {
      this.drawDawnRays(ctx, W, H, this.cur.dawn);
    }

    // 8. Distant gliding birds during Dawn
    if (this.cur.dawn > 0.35) {
      ctx.strokeStyle = `rgba(54,30,44,${Math.min(0.65, (this.cur.dawn - 0.35) * 0.95).toFixed(3)})`;
      ctx.lineWidth = 1.6 * s;
      for (const b of this.birds) {
        const bx = b.x * W;
        const by = b.y * H + Math.sin(this.time * 2 + b.phase) * 6 * s;
        const wing = Math.sin(this.time * 7 + b.phase) * 4.5 * s * b.scale;
        const span = 8 * s * b.scale;
        ctx.beginPath();
        ctx.moveTo(bx - span, by - wing);
        ctx.quadraticCurveTo(bx - span * 0.4, by - 4 * s * b.scale, bx, by);
        ctx.quadraticCurveTo(bx + span * 0.4, by - 4 * s * b.scale, bx + span, by - wing);
        ctx.stroke();
      }
    }

    // 9. Parallax distant mountain ridges, pine silhouettes & tiny glowing homes
    this.drawParallaxLandscape(ctx, W, H, s);

    // 10. Wind-stream ribbons (gives clear readable feedback on gusts)
    if (this.cur.wind > 75 || this.gustWarning > 0.1) {
      const wAlpha = Math.min(0.45, (this.cur.wind / 485) * 0.28 + this.gustWarning * 0.2);
      ctx.strokeStyle = rgbStr(this.cur.accentRgb, wAlpha);
      ctx.lineWidth = 1.2 * s;
      ctx.lineCap = 'round';
      for (const wr of this.windRibbons) {
        const wx = wr.x * W;
        const wy = wr.y * H + Math.sin(this.time * 2.5 + wr.phase) * 8 * s;
        const slant = (this.windCurrentY / Math.max(1, 300 * s)) * 18 * s;
        ctx.globalAlpha = wr.alpha * (0.65 + this.gustWarning * 0.9);
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.quadraticCurveTo(wx + wr.len * 0.5 * s, wy - slant * 0.4, wx + wr.len * s, wy - slant);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // 11. Distant fog banks behind pillars
    if (this.cur.fog > 0.02) {
      for (let i = 0; i < 4; i++) {
        const fb = this.fogBanks[i];
        const fx = fb.x * W;
        const fy = fb.y * H;
        const fr = fb.r * Math.max(W, H) * 0.55;
        const fg = ctx.createRadialGradient(fx, fy, 0, fx, fy, fr);
        fg.addColorStop(0, `rgba(210,210,232,${(fb.alpha * this.cur.fog * 0.85).toFixed(3)})`);
        fg.addColorStop(1, 'rgba(210,210,232,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(fx - fr, fy - fr, fr * 2, fr * 2);
      }
    }

    // 12. Shadow obstacles / monolith gates
    this.drawObstacles(ctx, H, s, ex, ey);

    // 13. Branching lightning bolts
    for (const bolt of this.bolts) {
      const a = 1 - bolt.life / bolt.maxLife;
      ctx.lineCap = 'round';
      // Soft outer electric glow
      ctx.strokeStyle = `rgba(170,205,255,${(a * 0.5).toFixed(3)})`;
      for (const seg of bolt.segments) {
        ctx.lineWidth = seg.w * 3.8;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();
      }
      // Crisp bright core
      ctx.strokeStyle = `rgba(248,252,255,${a.toFixed(3)})`;
      for (const seg of bolt.segments) {
        ctx.lineWidth = seg.w;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();
      }
    }

    // 14. Collectible Memory Wisps
    for (const w of this.wisps) {
      const wy = w.baseY + Math.sin(this.time * 3.1 + w.phase) * 12 * s;
      const scaleA = w.collected ? 1 - w.collectAnim : 1;
      const pulse = 1 + Math.sin(this.time * 5.2 + w.phase) * 0.14;
      const wg = ctx.createRadialGradient(w.x, wy, 0, w.x, wy, 26 * s * pulse * (1 + w.collectAnim));
      wg.addColorStop(0, `rgba(255,250,224,${(0.95 * scaleA).toFixed(3)})`);
      wg.addColorStop(0.32, `rgba(255,212,124,${(0.5 * scaleA).toFixed(3)})`);
      wg.addColorStop(1, 'rgba(255,180,80,0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(w.x, wy, 26 * s * pulse * (1 + w.collectAnim), 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = scaleA;
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath();
      ctx.arc(w.x, wy, 3.8 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 15. Foreground weather layers (rain, snow, leaves, amber dust, fireflies)
    this.drawWeatherParticles(ctx, W, H, s);

    // 16. Foreground soft fog curtain (carved gently near ember warmth!)
    if (this.cur.fog > 0.05) {
      for (let i = 4; i < this.fogBanks.length; i++) {
        const fb = this.fogBanks[i];
        const fx = fb.x * W;
        const fy = fb.y * H;
        const fr = fb.r * Math.max(W, H) * 0.62;
        const fg = ctx.createRadialGradient(fx, fy, 0, fx, fy, fr);
        fg.addColorStop(0, `rgba(218,216,236,${(fb.alpha * this.cur.fog * 0.62).toFixed(3)})`);
        fg.addColorStop(1, 'rgba(218,216,236,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(fx - fr, fy - fr, fr * 2, fr * 2);
      }
    }

    // 17. Storm blackout veil (in Fierce/Relentless Thunderstorm)
    if (this.blackoutAlpha > 0.01 && this.state === 'play') {
      const bv = ctx.createRadialGradient(ex, ey, 45 * s, ex, ey, Math.max(W, H) * 0.52);
      bv.addColorStop(0, 'rgba(4,4,12,0)');
      bv.addColorStop(1, `rgba(4,4,12,${this.blackoutAlpha.toFixed(3)})`);
      ctx.fillStyle = bv;
      ctx.fillRect(0, 0, W, H);
    }

    // 18. Ember ribbon trail & expanding glow ripples
    this.drawTrailAndRipples(ctx, s);

    // 19. Particles (sparks & rising wishes)
    for (const p of this.particles) {
      const a = Math.max(0, 1 - p.life / p.maxLife);
      ctx.fillStyle = `rgba(${p.rgb},${(a * 0.92).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.35 + a * 0.65), 0, Math.PI * 2);
      ctx.fill();
    }

    // 20. The Living Ember itself
    if (!(this.state === 'dead' && this.deadTime > 0.18)) {
      this.drawEmber(ctx, ex, ey, s);
    }

    // 21. Subtle emotional vignette framing the sky
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.48, Math.min(W, H) * 0.34, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(5,4,14,${(0.32 - this.cur.dawn * 0.16).toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    // 22. Lightning & warm golden bloom flashes
    if (this.lightningFlash > 0.01) {
      ctx.fillStyle = `rgba(220,235,255,${Math.min(0.46, this.lightningFlash * 0.46).toFixed(3)})`;
      ctx.fillRect(-30, -30, W + 60, H + 60);
    }
    if (this.bloomFlash > 0.01) {
      ctx.fillStyle = `rgba(255,230,180,${Math.min(0.34, this.bloomFlash * 0.34).toFixed(3)})`;
      ctx.fillRect(-30, -30, W + 60, H + 60);
    }

    ctx.restore();
  }

  private drawAurora(ctx: CanvasRenderingContext2D, W: number, H: number, amount: number): void {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const bands = [
      { yBase: 0.24, amp: 32, freq: 2.3, color: '64,232,188', speed: 0.35 },
      { yBase: 0.3, amp: 42, freq: 1.7, color: '112,168,255', speed: -0.28 },
      { yBase: 0.2, amp: 24, freq: 3.1, color: '176,120,255', speed: 0.22 },
    ];
    for (const b of bands) {
      ctx.beginPath();
      const topY = H * b.yBase;
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const px = (i / steps) * W;
        const py = topY + Math.sin(i * 0.38 * b.freq + this.time * b.speed) * b.amp * this.scale;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.lineTo(W, H * 0.62);
      ctx.lineTo(0, H * 0.62);
      ctx.closePath();

      const ag = ctx.createLinearGradient(0, topY - 40 * this.scale, 0, H * 0.56);
      ag.addColorStop(0, `rgba(${b.color},0)`);
      ag.addColorStop(0.28, `rgba(${b.color},${(0.22 * amount).toFixed(3)})`);
      ag.addColorStop(0.6, `rgba(${b.color},${(0.06 * amount).toFixed(3)})`);
      ag.addColorStop(1, `rgba(${b.color},0)`);
      ctx.fillStyle = ag;
      ctx.fill();
    }
    ctx.restore();
  }

  private drawDawnRays(ctx: CanvasRenderingContext2D, W: number, H: number, amount: number): void {
    const sx = W * 0.72;
    const sy = H * 0.96;
    const sunR = Math.max(W, H) * 0.62;
    const sun = ctx.createRadialGradient(sx, sy, 0, sx, sy, sunR);
    sun.addColorStop(0, `rgba(255,244,200,${(amount * 0.85).toFixed(3)})`);
    sun.addColorStop(0.2, `rgba(255,196,120,${(amount * 0.45).toFixed(3)})`);
    sun.addColorStop(0.55, `rgba(246,138,96,${(amount * 0.16).toFixed(3)})`);
    sun.addColorStop(1, 'rgba(255,120,80,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = `rgba(255,232,175,${(amount * 0.08).toFixed(3)})`;
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate(-Math.PI * 0.92 + i * 0.24 + Math.sin(this.time * 0.18 + i) * 0.05);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-42 * this.scale, -sunR * 1.15);
      ctx.lineTo(42 * this.scale, -sunR * 1.15);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawParallaxLandscape(ctx: CanvasRenderingContext2D, W: number, H: number, s: number): void {
    const speeds = [8, 18, 34];
    const alphas = [0.24, 0.36, 0.52];
    const tints: [number, number, number][] = [
      [lerp(this.cur.pillarBottom[0], this.cur.midColor[0], 0.55), lerp(this.cur.pillarBottom[1], this.cur.midColor[1], 0.55), lerp(this.cur.pillarBottom[2], this.cur.midColor[2], 0.55)],
      [lerp(this.cur.pillarBottom[0], this.cur.bottomColor[0], 0.32), lerp(this.cur.pillarBottom[1], this.cur.bottomColor[1], 0.32), lerp(this.cur.pillarBottom[2], this.cur.bottomColor[2], 0.32)],
      [this.cur.pillarTop[0] + 6, this.cur.pillarTop[1] + 5, this.cur.pillarTop[2] + 10],
    ];

    for (let layer = 0; layer < 3; layer++) {
      const pts = this.ridgeOffsets[layer];
      const scroll = wrap(this.time * speeds[layer] * s * (this.state === 'play' ? 1.5 : 0.45), W);
      ctx.fillStyle = rgbStr(tints[layer], alphas[layer]);
      ctx.beginPath();
      ctx.moveTo(-20, H + 20);
      const count = pts.length;
      for (let rep = 0; rep <= 1; rep++) {
        for (let i = 0; i < count; i++) {
          const px = (i / (count - 1)) * W + rep * W - scroll;
          const py = H - pts[i] * H;
          ctx.lineTo(px, py);
        }
      }
      ctx.lineTo(W + 40, H + 20);
      ctx.closePath();
      ctx.fill();
    }

    // Solitary pine silhouettes on the near ridge
    const treeScroll = wrap(this.time * 34 * s * (this.state === 'play' ? 1.5 : 0.45), W);
    ctx.fillStyle = rgbStr(tints[2], 0.58);
    for (const tr of this.treeSeeds) {
      for (let rep = 0; rep <= 1; rep++) {
        const tx = tr.x * W + rep * W - treeScroll;
        if (tx < -40 || tx > W + 40) continue;
        const baseY = H - 0.048 * H;
        const th = tr.h * H;
        const tw = tr.w * W;
        ctx.beginPath();
        ctx.moveTo(tx, baseY - th);
        ctx.lineTo(tx - tw, baseY);
        ctx.lineTo(tx + tw, baseY);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Faint warm distant cabin windows ("Somewhere home is waiting")
    const cabinAlpha = Math.max(0.15, 0.9 - this.cur.dawn * 0.72 - this.cur.fog * 0.42);
    for (const c of this.cabins) {
      const cx = wrap(c.x * W - this.time * 26 * s * (this.state === 'play' ? 1.4 : 0.4), W);
      const cy = H - c.heightFrac * H - 10 * s;
      const flick = 0.72 + Math.sin(this.time * 3.1 + c.flickerPhase) * 0.22;
      if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(s) || s <= 0) continue;
      // Soft tiny glow halo around distant window
      const wg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 22 * s);
      wg.addColorStop(0, `rgba(255,204,116,${(0.32 * cabinAlpha * flick).toFixed(3)})`);
      wg.addColorStop(1, 'rgba(255,180,80,0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(cx, cy, 22 * s, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255,224,152,${(0.88 * cabinAlpha * flick).toFixed(3)})`;
      for (let wi = 0; wi < c.windows; wi++) {
        ctx.fillRect(cx + wi * 6 * s - (c.windows === 2 ? 3 * s : 1.5 * s), cy - 2 * s, 3 * s, 4 * s);
      }
    }
  }

  private drawObstacles(ctx: CanvasRenderingContext2D, H: number, s: number, ex: number, ey: number): void {
    const drawCap = (px: number, py: number, w: number, h: number, r: number, isTop: boolean) => {
      ctx.beginPath();
      if (isTop) {
        ctx.moveTo(px, py);
        ctx.lineTo(px + w, py);
        ctx.lineTo(px + w, py + h - r);
        ctx.quadraticCurveTo(px + w, py + h, px + w - r, py + h);
        ctx.lineTo(px + r, py + h);
        ctx.quadraticCurveTo(px, py + h, px, py + h - r);
      } else {
        ctx.moveTo(px, py + h);
        ctx.lineTo(px + w, py + h);
        ctx.lineTo(px + w, py + r);
        ctx.quadraticCurveTo(px + w, py, px + w - r, py);
        ctx.lineTo(px + r, py);
        ctx.quadraticCurveTo(px, py, px, py + r);
      }
      ctx.closePath();
      ctx.fill();
    };

    for (const o of this.obstacles) {
      const { centerY, gap } = this.getObstacleBounds(o);
      const top = centerY - gap * 0.5;
      const bot = centerY + gap * 0.5;

      // Dynamic warm rimlight reacting directly to ember proximity!
      const distX = Math.abs(o.x + o.width * 0.5 - ex);
      const lit = Math.max(0, 1 - distX / (290 * s));

      const og = ctx.createLinearGradient(o.x, 0, o.x + o.width, 0);
      og.addColorStop(0, rgbStr(this.cur.pillarTop));
      og.addColorStop(0.75, rgbStr(this.cur.pillarBottom));
      og.addColorStop(1, rgbStr(this.cur.pillarTop));
      ctx.fillStyle = og;
      drawCap(o.x, -40, o.width, top + 40, 15 * s, true);
      drawCap(o.x, bot, o.width, H - bot + 40, 15 * s, false);

      // Subtle glowing inner edges facing the passage & ember
      const glowA = 0.14 + lit * 0.62 + this.lightningFlash * 0.45;
      ctx.strokeStyle =
        this.lightningFlash > 0.25
          ? `rgba(218,236,255,${Math.min(0.95, glowA).toFixed(3)})`
          : `rgba(255,190,112,${Math.min(0.9, glowA).toFixed(3)})`;
      ctx.lineWidth = (1.6 + lit * 1.1) * s;

      // Facing left lip glow
      ctx.beginPath();
      ctx.moveTo(o.x + 2 * s, top - 30 * s);
      ctx.lineTo(o.x + 2 * s, top - 14 * s);
      ctx.quadraticCurveTo(o.x + 2 * s, top, o.x + 16 * s, top);
      ctx.lineTo(o.x + o.width - 14 * s, top);
      ctx.moveTo(o.x + 2 * s, bot + 30 * s);
      ctx.lineTo(o.x + 2 * s, bot + 14 * s);
      ctx.quadraticCurveTo(o.x + 2 * s, bot, o.x + 16 * s, bot);
      ctx.lineTo(o.x + o.width - 14 * s, bot);
      ctx.stroke();

      // Delicate frost cap glint during Snowfall / Blizzard
      if (this.cur.snow > 0.25) {
        ctx.fillStyle = `rgba(228,242,255,${(0.32 * Math.min(1, this.cur.snow)).toFixed(3)})`;
        ctx.beginPath();
        ctx.roundRect(o.x + 6 * s, bot + 1 * s, o.width - 12 * s, 5 * s, 3 * s);
        ctx.fill();
      }

      // Vertical proximity kiss glow directly opposite ember height
      if (lit > 0.3 && Math.abs(ey - top) < 75 * s) {
        const rg = ctx.createRadialGradient(o.x + o.width * 0.5, top, 0, o.x + o.width * 0.5, top, 42 * s);
        rg.addColorStop(0, `rgba(255,212,140,${((lit - 0.3) * 0.35).toFixed(3)})`);
        rg.addColorStop(1, 'rgba(255,180,100,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(o.x + o.width * 0.5, top, 42 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      if (lit > 0.3 && Math.abs(ey - bot) < 75 * s) {
        const rg = ctx.createRadialGradient(o.x + o.width * 0.5, bot, 0, o.x + o.width * 0.5, bot, 42 * s);
        rg.addColorStop(0, `rgba(255,212,140,${((lit - 0.3) * 0.35).toFixed(3)})`);
        rg.addColorStop(1, 'rgba(255,180,100,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(o.x + o.width * 0.5, bot, 42 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawWeatherParticles(ctx: CanvasRenderingContext2D, W: number, H: number, s: number): void {
    // Rain
    if (this.cur.rain > 0.02) {
      const count = Math.min(this.weatherFx.length, Math.floor(this.cur.rain * 96));
      const slant = 4 * s + (this.cur.wind / 485) * 10 * s;
      ctx.strokeStyle = `rgba(182,214,255,${Math.min(0.48, 0.22 + this.cur.rain * 0.14).toFixed(3)})`;
      ctx.lineWidth = 1.15 * s;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const f = this.weatherFx[i];
        const fx = f.x * W;
        const fy = f.y * H;
        const len = (13 + f.plane * 6) * s * f.v;
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx - slant * f.v, fy + len);
      }
      ctx.stroke();
    }

    // Snow
    if (this.cur.snow > 0.02) {
      const count = Math.min(this.weatherFx.length, Math.floor(this.cur.snow * 108));
      ctx.fillStyle = '#f4f8ff';
      for (let i = 0; i < count; i++) {
        const f = this.weatherFx[i];
        const r = (1.1 + f.plane * 1.15) * s * (0.7 + f.v * 0.28);
        ctx.globalAlpha = Math.min(0.92, (0.28 + f.plane * 0.22) * Math.min(1, this.cur.snow));
        ctx.beginPath();
        ctx.arc(f.x * W, f.y * H, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Tumbling Autumn Leaves
    if (this.cur.leaves > 0.02) {
      for (const l of this.leaves) {
        ctx.save();
        ctx.translate(l.x * W, l.y * H);
        ctx.rotate(l.rot);
        ctx.globalAlpha = 0.78 * this.cur.leaves;
        ctx.fillStyle = l.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, l.size * s, l.size * 0.45 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    // Amber Dust / Sandstorm particles
    if (this.cur.dust > 0.02) {
      ctx.fillStyle = 'rgba(244,186,118,0.42)';
      const count = Math.min(this.weatherFx.length, Math.floor(this.cur.dust * 90));
      for (let i = 0; i < count; i++) {
        const f = this.weatherFx[i];
        const fx = wrap(f.x * W - this.time * 180 * f.v * s, W);
        const fy = wrap(f.y * H + Math.sin(this.time * 2 + f.p) * 18 * s, H);
        ctx.globalAlpha = (0.18 + f.plane * 0.14) * this.cur.dust;
        ctx.fillRect(fx, fy, (6 + f.plane * 5) * s, 1.4 * s);
      }
      ctx.globalAlpha = 1;
    }

    // Warm floating fireflies / dawn pollen motes
    if (this.cur.fireflies > 0.02) {
      for (const ff of this.fireflies) {
        const pulse = 0.25 + 0.75 * Math.pow(Math.sin(this.time * 2.1 + ff.phase) * 0.5 + 0.5, 2);
        const alpha = pulse * this.cur.fireflies * 0.72;
        if (alpha < 0.05) continue;
        const fx = ff.x * W;
        const fy = ff.y * H;
        const fg = ctx.createRadialGradient(fx, fy, 0, fx, fy, ff.r * 4.5 * s);
        fg.addColorStop(0, `rgba(255,232,162,${alpha.toFixed(3)})`);
        fg.addColorStop(1, 'rgba(255,196,92,0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(fx, fy, ff.r * 4.5 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawTrailAndRipples(ctx: CanvasRenderingContext2D, s: number): void {
    // Soft glowing ribbon trail behind ember
    if (this.trail.length > 2) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < this.trail.length; i++) {
        const a = 1 - i / this.trail.length;
        const p0 = this.trail[i - 1];
        const p1 = this.trail[i];
        ctx.strokeStyle = `rgba(255,188,104,${(a * a * 0.42).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.8, a * 9.5 * s);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Expanding luminous ripples
    for (const rp of this.ripples) {
      ctx.strokeStyle = `rgba(${rp.rgb},${Math.max(0, rp.alpha).toFixed(3)})`;
      ctx.lineWidth = 2.0 * s;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private drawEmber(ctx: CanvasRenderingContext2D, ex: number, ey: number, s: number): void {
    const maturity = Math.min(1, this.score / 50);
    const pulse = 1 + Math.sin(this.time * (this.state === 'play' ? 7.2 : 3.2)) * 0.085;
    const haloRadius = (56 + maturity * 28 + this.wispGlowBoost * 34) * s * pulse;

    // Wide protective warm halo that parts darkness & fog
    const outer = ctx.createRadialGradient(ex, ey, 0, ex, ey, haloRadius * 1.45);
    outer.addColorStop(0, 'rgba(255,232,172,0.78)');
    outer.addColorStop(0.18, 'rgba(255,168,82,0.42)');
    outer.addColorStop(0.45, 'rgba(255,120,48,0.14)');
    outer.addColorStop(1, 'rgba(255,100,40,0)');
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.arc(ex, ey, haloRadius * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Directional teardrop flame tongue reacting to vertical velocity & wind
    ctx.save();
    ctx.translate(ex, ey);
    const tilt = Math.max(-0.65, Math.min(0.65, this.emberVy / (900 * s)));
    ctx.rotate(tilt * 0.55);

    const flameLen = (18 + Math.min(12, Math.abs(this.emberVy) / (90 * s)) + Math.sin(this.time * 18) * 2.5) * s;
    const fg = ctx.createLinearGradient(6 * s, 0, -flameLen, 0);
    fg.addColorStop(0, 'rgba(255,248,220,0.95)');
    fg.addColorStop(0.35, 'rgba(255,176,84,0.8)');
    fg.addColorStop(1, 'rgba(255,96,38,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(4 * s, -6.5 * s);
    ctx.quadraticCurveTo(-flameLen * 0.65, -4 * s, -flameLen, 0);
    ctx.quadraticCurveTo(-flameLen * 0.65, 4 * s, 4 * s, 6.5 * s);
    ctx.closePath();
    ctx.fill();

    // Warm radiant ember heart
    ctx.fillStyle = '#fff9e6';
    ctx.beginPath();
    ctx.arc(0, 0, (6.2 + maturity * 1.3) * s * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Delicate orbital warmth wisp when player has collected Memory Wisps
    if (this.wispsCollected > 0 && this.state === 'play') {
      const orbitCount = Math.min(3, this.wispsCollected);
      for (let i = 0; i < orbitCount; i++) {
        const ang = this.time * 3.1 + (i * Math.PI * 2) / orbitCount;
        const ox = Math.cos(ang) * 18 * s;
        const oy = Math.sin(ang) * 14 * s;
        ctx.fillStyle = 'rgba(255,242,196,0.85)';
        ctx.beginPath();
        ctx.arc(ox, oy, 2.0 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }
}
