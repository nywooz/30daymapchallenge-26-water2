import React from 'react';
import { Play, Pause, SkipBack, SkipForward, Compass } from 'lucide-react';
import { TemporalBin, formatTimeUTC } from '../utils/spatialAnalytics';

interface TimePlaybackBarProps {
  timeHour: number;
  onTimeChange: (hour: number) => void;
  isPlayingTime: boolean;
  onTogglePlayTime: () => void;
  isTourActive: boolean;
  isTourPaused: boolean;
  onStartOrToggleTour: () => void;
  playbackSpeed: number;
  onChangeSpeed: (speed: number) => void;
  histogram: TemporalBin[];
}

const SPEED_OPTIONS = [1, 10, 30, 60];

export const TimePlaybackBar: React.FC<TimePlaybackBarProps> = ({
  timeHour,
  onTimeChange,
  isPlayingTime,
  onTogglePlayTime,
  isTourActive,
  isTourPaused,
  onStartOrToggleTour,
  playbackSpeed,
  onChangeSpeed,
  histogram,
}) => {
  const maxTotal = Math.max(1, ...histogram.map((b) => b.totalActive));
  const maxAnom = Math.max(1, ...histogram.map((b) => b.anomalyCount));

  return (
    <div className="h-16 shrink-0 bg-[#090F1D] border-t border-slate-800/90 px-4 flex items-center gap-4 z-20">
      {/* Primary Product Tour Play Button + Manual Time Step/Play */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onStartOrToggleTour}
          title="Play interactive product tour of all features"
          aria-label={
            isTourActive && !isTourPaused
              ? 'Pause product tour'
              : 'Play product tour'
          }
          className="px-3.5 py-1.5 rounded bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          {isTourActive && !isTourPaused ? (
            <>
              <Pause className="w-3.5 h-3.5" />
              Pause Tour
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current" />
              {isTourActive ? 'Resume Tour' : 'Play Tour'}
            </>
          )}
        </button>

        <div className="h-5 w-px bg-slate-800 mx-1" />

        <button
          type="button"
          onClick={() => onTimeChange((timeHour - 0.5 + 24) % 24)}
          title="Step back 30 minutes"
          aria-label="Step back 30 minutes"
          className="p-1.5 rounded text-slate-300 hover:bg-slate-800 hover:text-slate-100 transition-colors"
        >
          <SkipBack className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onTogglePlayTime}
          title={isPlayingTime ? 'Pause clock playback' : 'Play 24h clock'}
          aria-label={isPlayingTime ? 'Pause clock playback' : 'Play 24h clock'}
          className={`px-2 py-1 rounded text-[11px] font-medium border inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
            isPlayingTime
              ? 'bg-cyan-400/15 border-cyan-400/60 text-cyan-200'
              : 'bg-[#060a13] border-slate-800 text-slate-300 hover:text-slate-100'
          }`}
        >
          <Compass className="w-3 h-3" />
          {isPlayingTime ? 'Running' : 'Sim'}
        </button>

        <button
          type="button"
          onClick={() => onTimeChange((timeHour + 0.5) % 24)}
          title="Step forward 30 minutes"
          aria-label="Step forward 30 minutes"
          className="p-1.5 rounded text-slate-300 hover:bg-slate-800 hover:text-slate-100 transition-colors"
        >
          <SkipForward className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* UTC Timestamp */}
      <div className="w-24 shrink-0">
        <div className="text-[10px] text-slate-400">Epoch Window</div>
        <div className="font-mono-tabular text-sm font-semibold text-cyan-300">
          {formatTimeUTC(timeHour)}
        </div>
      </div>

      {/* Linked 24h Activity & Anomaly Histogram + Range Scrubber */}
      <div className="flex-1 min-w-0 relative h-11 flex flex-col justify-end">
        <svg
          viewBox="0 0 480 28"
          preserveAspectRatio="none"
          className="w-full h-7 pointer-events-none"
        >
          {histogram.map((bin, idx) => {
            const x = (idx / histogram.length) * 480;
            const bw = 480 / histogram.length - 1.5;
            const hTotal = Math.max(2, (bin.totalActive / maxTotal) * 24);
            const hAnom = (bin.anomalyCount / maxAnom) * 18;
            return (
              <g key={bin.hourStart}>
                <rect
                  x={x}
                  y={28 - hTotal}
                  width={Math.max(2, bw)}
                  height={hTotal}
                  fill="rgba(56, 189, 248, 0.22)"
                  rx={1}
                />
                {bin.anomalyCount > 0 && (
                  <rect
                    x={x}
                    y={28 - hAnom}
                    width={Math.max(2, bw)}
                    height={hAnom}
                    fill="rgba(245, 158, 11, 0.68)"
                    rx={1}
                  />
                )}
              </g>
            );
          })}
        </svg>

        <input
          type="range"
          min={0}
          max={24}
          step={0.05}
          value={timeHour}
          onChange={(e) => onTimeChange(parseFloat(e.target.value))}
          aria-label="24-hour surveillance timeline scrubber"
          className="mda-slider w-full -mt-1.5 relative z-10"
        />

        <div className="flex justify-between font-mono-tabular text-[10px] text-slate-500 mt-0.5 pointer-events-none">
          <span>00:00</span>
          <span>06:00</span>
          <span>12:00</span>
          <span>18:00</span>
          <span>24:00 UTC</span>
        </div>
      </div>

      {/* Speed Selector */}
      <div className="hidden sm:flex items-center gap-1 p-1 rounded bg-[#060a13] border border-slate-800 shrink-0">
        {SPEED_OPTIONS.map((spd) => (
          <button
            key={spd}
            type="button"
            onClick={() => onChangeSpeed(spd)}
            className={`px-2 py-1 rounded font-mono-tabular text-[11px] transition-colors whitespace-nowrap shrink-0 ${
              playbackSpeed === spd
                ? 'bg-slate-800 text-cyan-300 font-medium'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {spd}x
          </button>
        ))}
      </div>
    </div>
  );
};
