import { DifficultyId } from './types';

export const TITLE_QUOTES: string[] = [
  'Carry a small light through a vast, changing sky.',
  'Not every night is gentle. Stay warm anyway.',
  'Tap softly. Even embers remember how to fly.',
  'Every storm passes. Every morning remembers.',
  'Keep the glow. The dark is only weather.',
];

export const MILESTONE_QUOTES: Record<number, { eyebrow: string; quote: string }> = {
  10: {
    eyebrow: 'Ten passed',
    quote: 'You found your rhythm. Breathe with the dark.',
  },
  25: {
    eyebrow: 'Twenty-five',
    quote: 'Look how far a trembling flame can travel.',
  },
  40: {
    eyebrow: 'Forty passed',
    quote: 'Winds tried to hurry you. Still, you stayed gentle.',
  },
  55: {
    eyebrow: 'Fifty-five',
    quote: 'Most would have turned back when the fog thickened.',
  },
  72: {
    eyebrow: 'One full turn',
    quote: 'You survived every sky and greeted the morning.',
  },
  100: {
    eyebrow: 'One hundred',
    quote: 'Somewhere, a whole horizon glows because you never stopped.',
  },
};

export const NEW_BEST_QUOTES: string[] = [
  'Further than you have ever dared before.',
  'You just outshone your own memory.',
  'A quiet new distance, written in gold.',
];

export const NEAR_MISS_WHISPERS: string[] = [
  'Close — still burning',
  'Held together',
  'Just barely spared',
  'Steady heart',
];

export const DEATH_TITLES: string[] = [
  'Your light rested.',
  'The flame grew quiet.',
  'Softly dimmed.',
  'For now, stillness.',
];

export const DEATH_QUOTES_EARLY: string[] = [
  'Even the bravest fires stumble on their first wind.',
  'Short journeys still leave sparks behind.',
  'It takes a breath to remember how to rise. Try again.',
  'No flame lights the sky on its very first try.',
];

export const DEATH_QUOTES_GENERAL: string[] = [
  'Even the smallest light matters more than it knows.',
  'It is okay to rest. Morning will wait for you.',
  'Every flame that went out once burned brighter the next time.',
  'You stayed softer than the dark that met you.',
  'Nothing you carried through the rain was wasted.',
  'You were brighter than you ever gave yourself credit for.',
  'Close your eyes a second. When you open them, rise again.',
];

export const DEATH_QUOTES_RECORD: string[] = [
  'You walked deeper into the sky than ever before.',
  'A new horizon remembers the warmth you left there.',
  'That was your brightest flight yet. Be proud of it.',
];

export const DEATH_QUOTES_HARSH: string[] = [
  'That sky was cruel, and you still made it look graceful.',
  'Fierce winds only chase the lights worth noticing.',
  'Standing inside the howl takes a quiet kind of courage.',
];

export const DEATH_QUOTES_DAWN: string[] = [
  'You touched the gold of morning before you finally let go.',
  'To fade inside the dawn is not losing. It is arriving.',
  'Morning wrapped around you and kept your warmth forever.',
];

export function pickDeathQuote(
  score: number,
  isNewBest: boolean,
  reachedDawn: boolean,
  difficulty: DifficultyId,
  weatherId: string
): { title: string; quote: string } {
  const title = DEATH_TITLES[Math.floor(Math.random() * DEATH_TITLES.length)];
  if (isNewBest && score >= 5) {
    return {
      title: 'A new horizon.',
      quote: DEATH_QUOTES_RECORD[Math.floor(Math.random() * DEATH_QUOTES_RECORD.length)],
    };
  }
  if (reachedDawn && weatherId === 'golden-dawn') {
    return {
      title: 'Held by morning.',
      quote: DEATH_QUOTES_DAWN[Math.floor(Math.random() * DEATH_QUOTES_DAWN.length)],
    };
  }
  if (score <= 3) {
    return {
      title,
      quote: DEATH_QUOTES_EARLY[Math.floor(Math.random() * DEATH_QUOTES_EARLY.length)],
    };
  }
  if (
    difficulty === 'fierce' ||
    difficulty === 'relentless' ||
    weatherId === 'thunderstorm' ||
    weatherId === 'blizzard' ||
    weatherId === 'sandstorm'
  ) {
    return {
      title,
      quote:
        Math.random() < 0.65
          ? DEATH_QUOTES_HARSH[Math.floor(Math.random() * DEATH_QUOTES_HARSH.length)]
          : DEATH_QUOTES_GENERAL[Math.floor(Math.random() * DEATH_QUOTES_GENERAL.length)],
    };
  }
  return {
    title,
    quote: DEATH_QUOTES_GENERAL[Math.floor(Math.random() * DEATH_QUOTES_GENERAL.length)],
  };
}
