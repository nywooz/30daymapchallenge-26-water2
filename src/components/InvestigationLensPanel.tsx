import React, { useMemo, useState } from 'react';
import { Search, Crosshair, ChevronRight, X } from 'lucide-react';
import { InvestigationLens, Vessel, VesselState } from '../types/maritime';
import {
  INVESTIGATION_LENSES,
  interpolateVesselState,
} from '../data/vesselSimulation';
import { formatCoordLatLon, getVessel24hSpeedProfile } from '../utils/spatialAnalytics';

interface InvestigationLensPanelProps {
  vessels: Vessel[];
  timeHour: number;
  activeLens: InvestigationLens;
  onSelectLens: (lens: InvestigationLens) => void;
  onSubmitCustomPrompt: (prompt: string) => void;
  matchedVessels: Vessel[];
  selectedVesselId: string | null;
  onSelectVessel: (id: string | null) => void;
  onJumpToTime: (hour: number) => void;
  onFocusVesselCoords: (lon: number, lat: number) => void;
}

export const InvestigationLensPanel: React.FC<InvestigationLensPanelProps> = ({
  vessels,
  timeHour,
  activeLens,
  onSelectLens,
  onSubmitCustomPrompt,
  matchedVessels,
  selectedVesselId,
  onSelectVessel,
  onJumpToTime,
  onFocusVesselCoords,
}) => {
  const [queryText, setQueryText] = useState('');

  const selectedVessel = useMemo(
    () => vessels.find((v) => v.id === selectedVesselId) ?? null,
    [vessels, selectedVesselId]
  );

  const selectedState: VesselState | null = useMemo(() => {
    if (!selectedVessel) return null;
    return interpolateVesselState(selectedVessel, timeHour, false);
  }, [selectedVessel, timeHour]);

  const speedProfile = useMemo(() => {
    if (!selectedVessel) return [];
    return getVessel24hSpeedProfile(selectedVessel);
  }, [selectedVessel]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryText.trim()) return;
    onSubmitCustomPrompt(queryText);
  };

  // Top surfaced vessels to show in the investigative queue (curated/anomalous first)
  const queueVessels = useMemo(() => {
    const sorted = [...matchedVessels].sort((a, b) => {
      const aAnom = a.anomalyType !== 'none' ? 0 : 1;
      const bAnom = b.anomalyType !== 'none' ? 0 : 1;
      if (aAnom !== bAnom) return aAnom - bAnom;
      return a.name.localeCompare(b.name);
    });
    return sorted.slice(0, 18);
  }, [matchedVessels]);

  return (
    <aside className="w-full lg:w-[348px] shrink-0 bg-[#0A101D] border-r border-slate-800/90 flex flex-col h-full overflow-hidden">
      {/* Adaptive Prompt Input */}
      <div className="p-4 border-b border-slate-800/80">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Adaptive Investigation Lens
          </h2>
          <span className="font-mono-tabular text-[11px] text-slate-400">
            {matchedVessels.length} tracks
          </span>
        </div>

        <form onSubmit={handleFormSubmit} className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Focus query: e.g. dark gaps, MPA, tanker..."
            className="w-full pl-8 pr-16 py-1.5 text-xs bg-[#060a13] border border-slate-700/80 rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 transition-colors"
          />
          <button
            type="submit"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2 py-0.5 text-[11px] font-medium text-cyan-300 hover:text-cyan-200 transition-colors"
          >
            Focus
          </button>
        </form>

        {/* Lens Preset Selector */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {INVESTIGATION_LENSES.map((lens) => {
            const isActive = activeLens.id === lens.id;
            return (
              <button
                key={lens.id}
                type="button"
                onClick={() => onSelectLens(lens)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-cyan-400/15 border-cyan-400/70 text-cyan-200'
                    : 'bg-[#0d1526] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                {lens.title}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Body: Contextual Brief + Selected Vessel Inspector or Queue */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-800/80">
        {/* Contextual Synthesis Brief */}
        <section className="p-4">
          <div className="text-[11px] font-medium text-cyan-300 mb-1">
            Contextual Brief · {activeLens.title}
          </div>
          <p className="text-xs leading-relaxed text-slate-300">
            {activeLens.briefSummary}
          </p>
          <p className="text-xs leading-relaxed text-slate-400 mt-2">
            {activeLens.analyticalObservation}
          </p>
        </section>

        {/* Selected Vessel Drill-Down */}
        {selectedVessel && selectedState && (
          <section className="p-4 bg-[#0d1526]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  {selectedVessel.name}
                </h3>
                <div className="font-mono-tabular text-[11px] text-slate-400 mt-0.5">
                  MMSI {selectedVessel.mmsi} · IMO {selectedVessel.imo} · {selectedVessel.flag}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectVessel(null)}
                aria-label="Close vessel inspector"
                className="p-1 text-slate-400 hover:text-slate-100 rounded transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Key Metrics Grid */}
            <div className="grid grid-cols-3 gap-3 mt-3 pt-3 border-t border-slate-800/80">
              <div>
                <div className="text-[11px] text-slate-400">Speed</div>
                <div className="font-mono-tabular text-sm font-semibold text-slate-100">
                  {selectedState.speedKnots.toFixed(1)}{' '}
                  <span className="text-[11px] font-normal text-slate-400">kts</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Course</div>
                <div className="font-mono-tabular text-sm font-semibold text-slate-100">
                  {Math.round(selectedState.headingDeg)}°
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Length</div>
                <div className="font-mono-tabular text-sm font-semibold text-slate-100">
                  {selectedVessel.lengthM}{' '}
                  <span className="text-[11px] font-normal text-slate-400">m</span>
                </div>
              </div>
            </div>

            <div className="mt-3 space-y-1 text-xs">
              <div className="flex items-center justify-between text-slate-400">
                <span>Position</span>
                <span className="font-mono-tabular text-slate-200">
                  {formatCoordLatLon(selectedState.lon, selectedState.lat)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>Destination</span>
                <span className="font-mono-tabular text-slate-200 truncate max-w-[180px]">
                  {selectedVessel.destination}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>Sensor Feed</span>
                <span className="font-mono-tabular text-slate-200">
                  {selectedState.isDark ? 'AIS Dark (Dead-Reckoned)' : selectedVessel.sensorSource}
                </span>
              </div>
            </div>

            {selectedVessel.anomalyNote && (
              <div className="mt-3 p-2.5 rounded bg-[#080d17] border border-amber-500/40 text-xs text-amber-200/90 leading-relaxed">
                <span className="font-mono-tabular text-[11px] font-semibold text-amber-300 block mb-0.5">
                  Behavioral Note · {selectedVessel.anomalyType.replace('_', ' ')}
                </span>
                {selectedVessel.anomalyNote}
              </div>
            )}

            {/* 24h Linked Speed & Gap Sparkline */}
            <div className="mt-3">
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                <span>24h Speed Profile (click to scrub)</span>
                <button
                  type="button"
                  onClick={() =>
                    onFocusVesselCoords(selectedState.lon, selectedState.lat)
                  }
                  className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200"
                >
                  <Crosshair className="w-3 h-3" />
                  Center
                </button>
              </div>
              <svg
                viewBox="0 0 280 54"
                className="w-full h-14 bg-[#070b14] border border-slate-800 rounded cursor-pointer"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = Math.max(
                    0,
                    Math.min(1, (e.clientX - rect.left) / rect.width)
                  );
                  onJumpToTime(ratio * 24);
                }}
              >
                {/* Dark gap shading */}
                {selectedVessel.anomalyWindow && (
                  <rect
                    x={(selectedVessel.anomalyWindow[0] / 24) * 280}
                    y={0}
                    width={
                      ((selectedVessel.anomalyWindow[1] -
                        selectedVessel.anomalyWindow[0]) /
                        24) *
                      280
                    }
                    height={54}
                    fill="rgba(245, 158, 11, 0.14)"
                  />
                )}
                {/* Speed polyline */}
                <polyline
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="1.6"
                  points={speedProfile
                    .map(
                      (pt) =>
                        `${(pt.hour / 24) * 280},${50 - Math.min(44, pt.speed * 1.9)}`
                    )
                    .join(' ')}
                />
                {/* Current playhead */}
                <line
                  x1={(timeHour / 24) * 280}
                  y1={0}
                  x2={(timeHour / 24) * 280}
                  y2={54}
                  stroke="#22d3ee"
                  strokeWidth="1.25"
                />
              </svg>
            </div>
          </section>
        )}

        {/* Surfaced Tracks Queue */}
        <section className="p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-medium text-slate-300">
              Surfaced Vessels
            </h3>
            <span className="font-mono-tabular text-[11px] text-slate-500">
              Top {queueVessels.length}
            </span>
          </div>

          <div className="divide-y divide-slate-800/60">
            {queueVessels.map((v) => {
              const st = interpolateVesselState(v, timeHour, false);
              const isSelected = v.id === selectedVesselId;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    onSelectVessel(v.id);
                    onFocusVesselCoords(st.lon, st.lat);
                  }}
                  className={`w-full text-left py-2.5 px-2 -mx-2 rounded flex items-center justify-between gap-2 transition-colors ${
                    isSelected
                      ? 'bg-cyan-400/10 text-slate-100'
                      : 'hover:bg-slate-800/50 text-slate-300'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate flex items-center gap-1.5">
                      <span className="truncate">{v.name}</span>
                      {v.anomalyType !== 'none' && (
                        <span className="font-mono-tabular text-[10px] text-amber-300 shrink-0">
                          · {v.anomalyType.replace('_', ' ')}
                        </span>
                      )}
                    </div>
                    <div className="font-mono-tabular text-[11px] text-slate-500 mt-0.5 truncate">
                      {v.category} · {st.speedKnots.toFixed(1)} kts · {v.destination}
                    </div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </aside>
  );
};
