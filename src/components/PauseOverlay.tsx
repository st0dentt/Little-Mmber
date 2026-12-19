import { AudioMix } from '../game/types';
import { AudioSliders } from './AudioControls';

interface PauseOverlayProps {
  weatherName: string;
  score: number;
  audioMix: AudioMix;
  onResume: () => void;
  onRestart: () => void;
  onMenu: () => void;
  onChangeAudio: (partial: Partial<AudioMix>) => void;
}

export function PauseOverlay({
  weatherName,
  score,
  audioMix,
  onResume,
  onRestart,
  onMenu,
  onChangeAudio,
}: PauseOverlayProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#080716]/62 backdrop-blur-md px-6 animate-soft-in">
      <div className="w-full max-w-sm rounded-3xl bg-[#100e22]/88 border border-white/12 p-7 shadow-2xl space-y-6">
        <div className="text-center space-y-1.5">
          <h2 className="font-poetic text-4xl font-medium text-[#fff6e6]">Paused</h2>
          <p className="text-xs text-[#f3e6d0]/62 tabular-nums">
            {weatherName}
            <span className="mx-2" aria-hidden="true">·</span>
            Score {score}
          </p>
        </div>

        <div className="pt-2 border-t border-white/10">
          <AudioSliders mix={audioMix} onChange={onChangeAudio} />
        </div>

        <div className="flex flex-col gap-2.5 pt-2">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 rounded-full bg-[#ffdfa6] text-[#171124] font-medium text-sm hover:bg-[#ffebca] transition-colors cursor-pointer"
          >
            Resume
          </button>
          <div className="flex items-center justify-center gap-6 pt-2 text-xs text-[#f6ead7]/70">
            <button
              type="button"
              onClick={onRestart}
              className="hover:text-[#fff6e6] transition-colors cursor-pointer py-1"
            >
              Restart
            </button>
            <span className="opacity-30" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onMenu}
              className="hover:text-[#fff6e6] transition-colors cursor-pointer py-1"
            >
              Main menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
