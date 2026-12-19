export type GameState = 'menu' | 'play' | 'paused' | 'dead';

export type DifficultyId = 'gentle' | 'balanced' | 'fierce' | 'relentless';

export interface AudioMix {
  muted: boolean;
  music: number; // 0..1
  ambience: number; // 0..1
  sfx: number; // 0..1
}

export interface WeatherConfig {
  id: string;
  name: string;
  subtitle: string;
  topColor: [number, number, number];
  midColor: [number, number, number];
  bottomColor: [number, number, number];
  horizonGlow: [number, number, number];
  pillarTop: [number, number, number];
  pillarBottom: [number, number, number];
  accentRgb: [number, number, number];
  rain: number;      // 0..1.8
  snow: number;      // 0..1.6
  fog: number;       // 0..1.2
  wind: number;      // 0..550
  storm: number;     // 0..1
  dawn: number;      // 0..1
  aurora: number;    // 0..1
  leaves: number;    // 0..1
  dust: number;      // 0..1
  meteors: number;   // 0..1
  twilight: number;  // 0..1
  fireflies: number; // 0..1
  /** Base ambient chord frequencies (Hz) */
  chord: number[];
  /** Secondary warmer passing chord frequencies (Hz) */
  altChord: number[];
  /** Scale intervals in semitones relative to root for felt piano & chimes */
  scale: number[];
  /** Root frequency (Hz) for melody generation */
  melodyRoot: number;
  /** Mood tag for music pacing */
  tempo: 'still' | 'gentle' | 'wistful' | 'restless' | 'fierce' | 'radiant';
  /** Multiple heartfelt quotes shown when entering this weather */
  quotes: string[];
  /** Short poetic phrase shown if fallen inside this weather */
  epitaph: string;
  /** Vertical current multiplier (-1..1 bias wave strength) */
  thermalBias: number;
}

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  tagline: string;
  description: string;
  gravity: number;
  flapVelocity: number;
  baseSpeed: number;
  maxSpeedBonus: number;
  speedRampPerScore: number;
  baseGap: number;
  minGap: number;
  gapShrinkPerScore: number;
  baseSpacing: number;
  minSpacing: number;
  spacingShrinkPerScore: number;
  windMultiplier: number;
  pillarsPerWeather: number;
  movingStartScore: number;
  movingChanceBase: number;
  movingAmpMax: number;
  breathingStartScore: number;
  breathingChance: number;
  counterPairStartScore: number;
  counterPairChance: number;
  gustIntensity: number;
  stormBlackout: boolean;
  /** How forgiving the hitbox is (lower = easier, 1.0 = exact) */
  hitboxScale: number;
  /** Multiplier for display badge / emotional warmth */
  wispSpawnChance: number;
}

export interface BannerMessage {
  id: number;
  eyebrow: string;
  quote: string;
  kind: 'weather' | 'milestone' | 'record' | 'near-miss';
  durationMs: number;
}

export interface RunSummary {
  score: number;
  best: number;
  isNewBest: boolean;
  previousBest: number;
  wispsCollected: number;
  nearMisses: number;
  cyclesCompleted: number;
  weatherIndex: number;
  weatherName: string;
  weatherEpitaph: string;
  weathersVisited: number[]; // unique weather indices in order
  deathTitle: string;
  deathQuote: string;
  difficulty: DifficultyId;
  durationSec: number;
  reachedDawn: boolean;
}

export interface UiSnapshot {
  state: GameState;
  score: number;
  best: number;
  bestByDifficulty: Record<DifficultyId, number>;
  difficulty: DifficultyId;
  wispsCollected: number;
  combo: number;
  weatherIndex: number;
  weatherName: string;
  weatherProgress: number; // 0..1 inside current weather
  cycleNumber: number;
  isDarkText: boolean;
  gustWarning: number; // 0..1
  gustDirection: number; // -1 up / +1 down
  audioMix: AudioMix;
  banner: BannerMessage | null;
  summary: RunSummary | null;
  titleQuote: string;
}
