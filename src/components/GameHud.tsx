import { ArrowDown, ArrowUp, Pause, Volume2, VolumeX } from 'lucide-react';
import { AudioMix } from '../game/types';
import { WEATHER_COUNT } from '../game/weathers';

interface GameHudProps {
  score: number;
  best: number;
  wispsCollected: number;
  weatherIndex: number;
  weatherName: string;
  weatherProgress: number;
  cycleNumber: number;
  isDarkText: boolean;
  gustWarning: number;
  gustDirection: number;
  audioMix: AudioMix;
  onPause: () => void;
  onToggleMute: () => void;
}

export function GameHud({
  score,
  best,
  wispsCollected,
  weatherIndex,
  weatherName,
  weatherProgress,
  cycleNumber,
  isDarkText,
  gustWarning,
  gustDirection,
  audioMix,
  onPause,
  onToggleMute,
}: GameHudProps) {
  const textTone = isDarkText ? 'text-[#281b2a]' : 'text-[#fff6e6]';
  const mutedTone = isDarkText ? 'text-[#281b2a]/68' : 'text-[#f8ead6]/68';
  const barTrack = isDarkText ? 'bg-[#281b2a]/18' : 'bg-white/18';
  const barFill = isDarkText ? 'bg-[#281b2a]/70' : 'bg-[#ffdfa6]/88';
  const btnHover = isDarkText ? 'hover:bg-[#281b2a]/10' : 'hover:bg-white/10';

  return (
    <div className="fixed inset-x-0 top-0 z-10 flex items-start justify-between px-5 pt-5 sm:px-8 sm:pt-6 pointer-events-none">
      {/* Left: Quiet chapter thread (unboxed metadata) */}
      <div className="min-w-0 flex flex-col gap-1.5 w-36 sm:w-44">
        <div className={`flex items-center gap-1.5 text-xs ${mutedTone} truncate`}>
          <span className="truncate font-medium">{weatherName}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums shrink-0">
            {weatherIndex + 1}/{WEATHER_COUNT}
          </span>
        </div>
        <div className={`h-[2px] w-24 sm:w-28 rounded-full overflow-hidden ${barTrack}`}>
          <div
            className={`h-full rounded-full transition-all duration-300 ease-out ${barFill}`}
            style={{ width: `${Math.max(4, Math.min(100, weatherProgress * 100))}%` }}
          />
        </div>
        {gustWarning > 0.25 && (
          <div
            className={`inline-flex items-center gap-1 text-[11px] font-medium ${mutedTone} transition-opacity duration-200`}
            style={{ opacity: Math.min(1, gustWarning * 1.1) }}
          >
            {gustDirection < 0 ? (
              <ArrowUp className="w-3 h-3" />
            ) : (
              <ArrowDown className="w-3 h-3" />
            )}
            <span>{gustDirection < 0 ? 'Updraft' : 'Downdraft'}</span>
          </div>
        )}
      </div>

      {/* Center: Score anchor */}
      <div className="flex flex-col items-center">
        <div
          className={`font-poetic text-[clamp(2.8rem,6.5vw,4rem)] font-medium leading-none tabular-nums drop-shadow-[0_3px_14px_rgba(0,0,0,0.3)] ${textTone}`}
        >
          {score}
        </div>
        <div className={`mt-1 flex items-center gap-2 text-[11px] tabular-nums ${mutedTone}`}>
          {best > 0 && <span>Best {best}</span>}
          {best > 0 && wispsCollected > 0 && <span aria-hidden="true">·</span>}
          {wispsCollected > 0 && <span>{wispsCollected} sparks</span>}
          {cycleNumber > 1 && (
            <>
              <span aria-hidden="true">·</span>
              <span>Turn {cycleNumber}</span>
            </>
          )}
        </div>
      </div>

      {/* Right: Functional controls */}
      <div className="w-36 sm:w-44 flex items-center justify-end gap-1 pointer-events-auto">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMute();
          }}
          aria-label={audioMix.muted ? 'Unmute audio' : 'Mute audio'}
          className={`h-10 w-10 inline-flex items-center justify-center rounded-full transition-colors cursor-pointer ${mutedTone} ${btnHover}`}
        >
          {audioMix.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPause();
          }}
          aria-label="Pause game"
          className={`h-10 w-10 inline-flex items-center justify-center rounded-full transition-colors cursor-pointer ${mutedTone} ${btnHover}`}
        >
          <Pause className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
