import { useEffect, useRef, useState } from 'react';
import { DeathOverlay } from './components/DeathOverlay';
import { GameHud } from './components/GameHud';
import { PauseOverlay } from './components/PauseOverlay';
import { QuoteBanner } from './components/QuoteBanner';
import { TitleOverlay } from './components/TitleOverlay';
import { LittleEmberEngine } from './game/engine';
import { TITLE_QUOTES } from './game/quotes';
import { AudioMix, DifficultyId, UiSnapshot } from './game/types';

const INITIAL_SNAPSHOT: UiSnapshot = {
  state: 'menu',
  score: 0,
  best: 0,
  bestByDifficulty: { gentle: 0, balanced: 0, fierce: 0, relentless: 0 },
  difficulty: 'balanced',
  wispsCollected: 0,
  combo: 0,
  weatherIndex: 0,
  weatherName: 'Clear Night',
  weatherProgress: 0,
  cycleNumber: 1,
  isDarkText: false,
  gustWarning: 0,
  gustDirection: 0,
  audioMix: { muted: false, music: 0.78, ambience: 0.75, sfx: 0.8 },
  banner: null,
  summary: null,
  titleQuote: TITLE_QUOTES[0],
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<LittleEmberEngine | null>(null);
  const [snap, setSnap] = useState<UiSnapshot>(INITIAL_SNAPSHOT);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new LittleEmberEngine(canvas, (nextSnap) => {
      setSnap(nextSnap);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    engineRef.current?.handleCanvasTap();
  };

  const handleSelectDifficulty = (id: DifficultyId) => {
    engineRef.current?.setDifficulty(id);
  };

  const handleChangeAudio = (partial: Partial<AudioMix>) => {
    engineRef.current?.setAudioMix(partial);
  };

  const handleStart = () => {
    engineRef.current?.startRun();
  };

  const handlePause = () => {
    engineRef.current?.togglePause();
  };

  const handleToggleMute = () => {
    engineRef.current?.toggleMute();
  };

  const handleMenu = () => {
    engineRef.current?.returnToMenu();
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b0a1a]">
      <canvas
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        className="block w-full h-full cursor-pointer touch-none"
      />

      {snap.state === 'menu' && (
        <TitleOverlay
          difficulty={snap.difficulty}
          bestByDifficulty={snap.bestByDifficulty}
          titleQuote={snap.titleQuote}
          audioMix={snap.audioMix}
          onSelectDifficulty={handleSelectDifficulty}
          onStart={handleStart}
          onChangeAudio={handleChangeAudio}
        />
      )}

      {(snap.state === 'play' || snap.state === 'paused') && (
        <GameHud
          score={snap.score}
          best={snap.best}
          wispsCollected={snap.wispsCollected}
          weatherIndex={snap.weatherIndex}
          weatherName={snap.weatherName}
          weatherProgress={snap.weatherProgress}
          cycleNumber={snap.cycleNumber}
          isDarkText={snap.isDarkText}
          gustWarning={snap.gustWarning}
          gustDirection={snap.gustDirection}
          audioMix={snap.audioMix}
          onPause={handlePause}
          onToggleMute={handleToggleMute}
        />
      )}

      {snap.state === 'play' && (
        <QuoteBanner banner={snap.banner} isDarkText={snap.isDarkText} />
      )}

      {snap.state === 'paused' && (
        <PauseOverlay
          weatherName={snap.weatherName}
          score={snap.score}
          audioMix={snap.audioMix}
          onResume={handlePause}
          onRestart={handleStart}
          onMenu={handleMenu}
          onChangeAudio={handleChangeAudio}
        />
      )}

      {snap.state === 'dead' && snap.summary && (
        <DeathOverlay
          summary={snap.summary}
          onRetry={handleStart}
          onSelectDifficulty={handleSelectDifficulty}
          onMenu={handleMenu}
        />
      )}
    </div>
  );
}
