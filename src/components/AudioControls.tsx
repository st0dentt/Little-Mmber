import { Volume2, VolumeX } from 'lucide-react';
import { AudioMix } from '../game/types';

interface AudioSlidersProps {
  mix: AudioMix;
  onChange: (partial: Partial<AudioMix>) => void;
}

export function AudioSliders({ mix, onChange }: AudioSlidersProps) {
  const rows: { label: string; key: 'music' | 'ambience' | 'sfx' }[] = [
    { label: 'Music', key: 'music' },
    { label: 'Weather & ambience', key: 'ambience' },
    { label: 'Sound effects', key: 'sfx' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium tracking-wide text-[#f6ead7]/80">Sound mix</span>
        <button
          type="button"
          onClick={() => onChange({ muted: !mix.muted })}
          className="inline-flex items-center gap-1.5 text-xs text-[#ffd99a] hover:text-[#fff0cf] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {mix.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          <span>{mix.muted ? 'Unmute' : 'Mute all'}</span>
        </button>
      </div>

      <div className="space-y-3.5">
        {rows.map(({ label, key }) => {
          const val = mix[key];
          return (
            <label key={key} className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#f6ead7]/75">
                <span>{label}</span>
                <span className="tabular-nums text-[#f6ead7]/55">
                  {mix.muted ? '0%' : `${Math.round(val * 100)}%`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={val}
                onChange={(e) => onChange({ [key]: parseFloat(e.target.value), muted: false })}
                className="ember-slider"
                aria-label={label}
              />
            </label>
          );
        })}
      </div>
    </div>
  );
}
