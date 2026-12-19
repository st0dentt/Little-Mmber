import { BannerMessage } from '../game/types';

interface QuoteBannerProps {
  banner: BannerMessage | null;
  isDarkText: boolean;
}

export function QuoteBanner({ banner, isDarkText }: QuoteBannerProps) {
  if (!banner) return null;

  const isNearMiss = banner.kind === 'near-miss';
  const eyebrowClass = isDarkText ? 'text-[#2b1d2c]/70' : 'text-[#ffdca0]/78';
  const quoteClass = isDarkText ? 'text-[#241724]' : 'text-[#fff7ea]';
  const lineClass = isDarkText ? 'bg-[#2b1d2c]/25' : 'bg-[#ffdca0]/35';

  return (
    <div
      key={banner.id}
      style={{ ['--quote-duration' as string]: `${banner.durationMs}ms` }}
      className={`fixed inset-x-0 z-10 flex flex-col items-center text-center px-6 pointer-events-none animate-quote-rise ${
        isNearMiss ? 'bottom-[14vh]' : 'top-[19vh] sm:top-[20vh]'
      }`}
    >
      <div className={`text-[11px] font-medium tracking-[0.14em] ${eyebrowClass}`}>
        {banner.eyebrow}
      </div>
      {!isNearMiss && <div className={`w-10 h-px my-2.5 ${lineClass}`} />}
      <p
        className={`font-poetic italic leading-snug max-w-lg text-balance drop-shadow-[0_2px_18px_rgba(0,0,0,0.42)] ${quoteClass} ${
          isNearMiss
            ? 'text-lg sm:text-xl mt-1'
            : banner.kind === 'record'
              ? 'text-[clamp(1.45rem,3vw,2rem)]'
              : 'text-[clamp(1.3rem,2.7vw,1.8rem)]'
        }`}
      >
        “{banner.quote}”
      </p>
    </div>
  );
}
