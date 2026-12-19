import { DIFFICULTIES, DIFFICULTY_MAP } from '../game/difficulties';
import { DifficultyId, RunSummary } from '../game/types';
import { WEATHERS } from '../game/weathers';

interface DeathOverlayProps {
  summary: RunSummary;
  onRetry: () => void;
  onSelectDifficulty: (id: DifficultyId) => void;
  onMenu: () => void;
}

export function DeathOverlay({ summary, onRetry, onSelectDifficulty, onMenu }: DeathOverlayProps) {
  const diff = DIFFICULTY_MAP[summary.difficulty];

  return (
    <div className="fixed inset-0 z-20 flex flex-col items-center justify-center px-6 py-10 bg-[#080716]/44 backdrop-blur-[3px] animate-soft-in-slow">
      <div className="w-full max-w-lg text-center flex flex-col items-center">
        <div className="text-xs font-medium tracking-[0.12em] text-[#ffdca2]/75">
          {diff.label}
          <span className="mx-2 opacity-50" aria-hidden="true">·</span>
          {summary.weatherName}
        </div>

        <h2 className="font-poetic text-[clamp(2.5rem,6vw,3.6rem)] font-medium leading-[1.05] text-[#fff6e6] mt-2.5 drop-shadow-[0_4px_20px_rgba(0,0,0,0.45)]">
          {summary.deathTitle}
        </h2>

        <p className="font-poetic italic text-[clamp(1.25rem,2.6vw,1.6rem)] leading-relaxed text-[#f7e9d2]/88 mt-3 max-w-md text-balance">
          “{summary.deathQuote}”
        </p>

        {/* Unboxed tabular metrics */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm tabular-nums text-[#fff3de]">
          <div className="flex items-baseline gap-2">
            <span className="font-poetic text-4xl font-medium">{summary.score}</span>
            <span className="text-xs text-[#f6e8d2]/60">passed</span>
          </div>
          <span className="text-white/25" aria-hidden="true">·</span>
          <div className="text-xs text-[#f6e8d2]/78">
            {summary.isNewBest ? (
              <span className="text-[#ffdfa6] font-medium">New best</span>
            ) : (
              <span>Best {summary.best}</span>
            )}
          </div>
          {summary.wispsCollected > 0 && (
            <>
              <span className="text-white/25" aria-hidden="true">·</span>
              <div className="text-xs text-[#f6e8d2]/78">
                {summary.wispsCollected} {summary.wispsCollected === 1 ? 'spark' : 'sparks'}
              </div>
            </>
          )}
          {summary.nearMisses > 0 && (
            <>
              <span className="text-white/25" aria-hidden="true">·</span>
              <div className="text-xs text-[#f6e8d2]/78">
                {summary.nearMisses} close {summary.nearMisses === 1 ? 'call' : 'calls'}
              </div>
            </>
          )}
        </div>

        {/* Minimal journey thread across the 12 skies */}
        <div className="mt-7 flex flex-col items-center gap-2">
          <div className="flex items-center gap-2" aria-label="Skies visited">
            {WEATHERS.map((w, idx) => {
              const visited = summary.weathersVisited.includes(idx);
              const fellHere = summary.weatherIndex === idx;
              return (
                <span
                  key={w.id}
                  title={w.name}
                  className={`rounded-full transition-all ${
                    fellHere
                      ? 'w-2.5 h-2.5 bg-[#ffdfa6] shadow-[0_0_10px_rgba(255,214,140,0.8)]'
                      : visited
                        ? 'w-1.5 h-1.5 bg-[#fff2dc]/70'
                        : 'w-1.5 h-1.5 bg-white/18'
                  }`}
                />
              );
            })}
          </div>
          <p className="text-xs text-[#f4e7d2]/58 italic font-poetic text-[15px]">
            {summary.weatherEpitaph}
          </p>
        </div>

        {/* Actions */}
        <div className="mt-9 flex flex-col items-center gap-4">
          <button
            type="button"
            onClick={onRetry}
            className="px-10 py-3.5 rounded-full bg-[#ffdfa6] text-[#171124] font-medium text-sm tracking-[0.03em] hover:bg-[#ffebca] active:scale-[0.98] shadow-[0_0_32px_rgba(255,196,112,0.28)] transition-all cursor-pointer whitespace-nowrap"
          >
            Play again
          </button>

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-[#f6ead7]/60">
            <div className="flex items-center gap-2">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    onSelectDifficulty(d.id);
                    onRetry();
                  }}
                  className={`py-1 transition-colors cursor-pointer whitespace-nowrap ${
                    d.id === summary.difficulty
                      ? 'text-[#ffdfa6] font-medium'
                      : 'hover:text-[#fff6e6]'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <span className="opacity-30" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onMenu}
              className="py-1 hover:text-[#fff6e6] transition-colors cursor-pointer whitespace-nowrap"
            >
              Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
