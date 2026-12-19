import { useState } from 'react';
import { SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { DIFFICULTIES } from '../game/difficulties';
import { AudioMix, DifficultyId } from '../game/types';
import { AudioSliders } from './AudioControls';

interface TitleOverlayProps {
  difficulty: DifficultyId;
  bestByDifficulty: Record<DifficultyId, number>;
  titleQuote: string;
  audioMix: AudioMix;
  onSelectDifficulty: (id: DifficultyId) => void;
  onStart: () => void;
  onChangeAudio: (partial: Partial<AudioMix>) => void;
}

export function TitleOverlay({
  difficulty,
  bestByDifficulty,
  titleQuote,
  audioMix,
  onSelectDifficulty,
  onStart,
  onChangeAudio,
}: TitleOverlayProps) {
  const [showMixer, setShowMixer] = useState(false);
  const activeDiff = DIFFICULTIES.find((d) => d.id === difficulty) || DIFFICULTIES[1];
  const best = bestByDifficulty[difficulty] || 0;

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none px-6 py-6 sm:px-10 sm:py-8"
      aria-label="Title screen"
    >
      {/* Top subtle controls */}
      <div className="flex items-center justify-end gap-2 pointer-events-auto relative">
        <button
          type="button"
          onClick={() => setShowMixer((v) => !v)}
          aria-label="Audio settings"
          className="h-10 w-10 inline-flex items-center justify-center rounded-full text-[#fdf4e6]/75 hover:text-[#fdf4e6] hover:bg-white/10 transition-colors cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onChangeAudio({ muted: !audioMix.muted })}
          aria-label={audioMix.muted ? 'Unmute audio' : 'Mute audio'}
          className="h-10 w-10 inline-flex items-center justify-center rounded-full text-[#fdf4e6]/75 hover:text-[#fdf4e6] hover:bg-white/10 transition-colors cursor-pointer"
        >
          {audioMix.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        {showMixer && (
          <div className="absolute right-0 top-12 w-64 rounded-2xl bg-[#0e0c1f]/88 backdrop-blur-xl border border-white/12 p-5 shadow-2xl animate-soft-in">
            <AudioSliders mix={audioMix} onChange={onChangeAudio} />
          </div>
        )}
      </div>

      {/* Centered poetic hero */}
      <div className="flex flex-col items-center text-center max-w-xl mx-auto pointer-events-auto -mt-6 sm:-mt-8 animate-soft-in-slow">
        <h1 className="font-poetic text-[clamp(3.25rem,8vw,5.4rem)] font-medium leading-[0.98] tracking-[-0.015em] text-[#fff6e6] drop-shadow-[0_6px_28px_rgba(0,0,0,0.45)]">
          Little Ember
        </h1>
        <p
          key={titleQuote}
          className="font-poetic italic text-[clamp(1.2rem,2.4vw,1.55rem)] leading-relaxed text-[#f7ead4]/82 mt-3 min-h-[2.4rem] max-w-md animate-soft-in drop-shadow-[0_2px_12px_rgba(0,0,0,0.4)]"
        >
          {titleQuote}
        </p>

        {/* Primary Play Action */}
        <button
          type="button"
          onClick={onStart}
          className="mt-9 px-10 py-3.5 rounded-full bg-[#ffdfa6] text-[#171124] font-medium text-sm tracking-[0.04em] hover:bg-[#ffebca] active:scale-[0.98] shadow-[0_0_38px_rgba(255,196,112,0.34)] transition-all cursor-pointer whitespace-nowrap"
        >
          Play
        </button>

        {/* Clean segmented difficulty selector */}
        <div className="mt-9 w-full max-w-md">
          <div
            role="radiogroup"
            aria-label="Difficulty"
            className="inline-flex items-center gap-1 p-1 rounded-full bg-[#090817]/55 backdrop-blur-md border border-white/12"
          >
            {DIFFICULTIES.map((d) => {
              const active = d.id === difficulty;
              return (
                <button
                  key={d.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onSelectDifficulty(d.id)}
                  className={`px-3.5 sm:px-4 py-2 rounded-full text-xs font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#fff2dc]/16 text-[#fff6e6] shadow-sm'
                      : 'text-[#f3e6cf]/60 hover:text-[#f3e6cf]/90'
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[#f4e7d2]/68 min-h-[1.25rem]">
            {activeDiff.description}
          </p>

          <div className="mt-2 flex items-center justify-center gap-2 text-xs text-[#ffdca2]/78 tabular-nums">
            <span>{activeDiff.label}</span>
            <span aria-hidden="true">·</span>
            <span>{best > 0 ? `Best ${best}` : 'No flight recorded yet'}</span>
            <span aria-hidden="true">·</span>
            <span>12 skies</span>
          </div>
        </div>
      </div>

      {/* Bottom quiet control whisper */}
      <div className="flex items-center justify-center pointer-events-none">
        <p className="text-xs text-[#f6ead7]/52 tracking-wide">
          Tap, click, or press Space to rise
          <span className="mx-2 opacity-50" aria-hidden="true">·</span>
          P to pause
          <span className="mx-2 opacity-50" aria-hidden="true">·</span>
          M to mute
        </p>
      </div>
    </div>
  );
}
