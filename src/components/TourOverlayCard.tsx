import React from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import { TourStep } from '../types/maritime';

interface TourOverlayCardProps {
  step: TourStep;
  totalSteps: number;
  isPaused: boolean;
  progressRatio: number;
  onTogglePause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onExit: () => void;
}

export const TourOverlayCard: React.FC<TourOverlayCardProps> = ({
  step,
  totalSteps,
  isPaused,
  progressRatio,
  onTogglePause,
  onPrev,
  onNext,
  onExit,
}) => {
  return (
    <div
      role="region"
      aria-label="Guided product tour"
      className="w-[360px] max-w-[92vw] rounded-lg bg-[#090F1D]/95 border border-cyan-400/45 shadow-xl p-4 text-slate-100"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-mono-tabular text-[11px] text-cyan-300">
            Product Tour · Step {String(step.stepNumber).padStart(2, '0')} of{' '}
            {String(totalSteps).padStart(2, '0')}
          </div>
          <h3 className="font-display text-sm font-semibold text-slate-100 mt-0.5">
            {step.title}
          </h3>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {step.subtitle}
          </div>
        </div>
        <button
          type="button"
          onClick={onExit}
          aria-label="Exit product tour"
          className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-xs leading-relaxed text-slate-300 mt-2.5">
        {step.description}
      </p>

      {/* Step progress bar */}
      <div className="mt-3 h-1 w-full bg-slate-800 rounded-full overflow-hidden">
        <div
          className="h-full bg-cyan-400 transition-[width] duration-150 ease-linear"
          style={{ width: `${Math.min(100, Math.max(0, progressRatio * 100))}%` }}
        />
      </div>

      {/* Controls */}
      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onPrev}
            disabled={step.stepNumber === 1}
            className="px-2 py-1 rounded text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </button>
          <button
            type="button"
            onClick={onNext}
            className="px-2 py-1 rounded text-xs text-slate-300 hover:bg-slate-800 inline-flex items-center gap-1 transition-colors"
          >
            {step.stepNumber === totalSteps ? 'Finish' : 'Next'}
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onTogglePause}
          className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs font-medium text-cyan-300 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          {isPaused ? (
            <>
              <Play className="w-3 h-3" />
              Resume Tour
            </>
          ) : (
            <>
              <Pause className="w-3 h-3" />
              Pause Tour
            </>
          )}
        </button>
      </div>
    </div>
  );
};
