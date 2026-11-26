import React from 'react';
import { LayerVisibility, RenderMode } from '../types/maritime';

interface WorkspaceToolbarProps {
  renderMode: RenderMode;
  onChangeRenderMode: (mode: RenderMode) => void;
  layers: LayerVisibility;
  onToggleLayer: (key: keyof LayerVisibility) => void;
  fleetScale: number;
  onChangeFleetScale: (count: number) => void;
}

const LAYER_ITEMS: Array<{ key: keyof LayerVisibility; label: string }> = [
  { key: 'tracks', label: 'Tracks' },
  { key: 'clusters', label: 'Clusters' },
  { key: 'heatmap', label: 'Density' },
  { key: 'zones', label: 'Zones' },
  { key: 'sensors', label: 'Sensors' },
  { key: 'corridors', label: 'Corridors' },
];

const FLEET_SCALES = [240, 650, 1500];

export const WorkspaceToolbar: React.FC<WorkspaceToolbarProps> = ({
  renderMode,
  onChangeRenderMode,
  layers,
  onToggleLayer,
  fleetScale,
  onChangeFleetScale,
}) => {
  return (
    <div className="min-h-11 shrink-0 bg-[#0A111E] border-b border-slate-800/80 px-4 py-1.5 flex flex-wrap items-center justify-between gap-3">
      {/* Projection / Render Engine Segmented Switch */}
      <div className="flex items-center gap-3">
        <div className="flex items-center p-0.5 rounded bg-[#060a13] border border-slate-800">
          <button
            type="button"
            onClick={() => onChangeRenderMode('2d_projection')}
            className={`px-3 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              renderMode === '2d_projection'
                ? 'bg-slate-800 text-cyan-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            2D OpenStreetMap
          </button>
          <button
            type="button"
            onClick={() => onChangeRenderMode('3d_globe')}
            className={`px-3 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              renderMode === '3d_globe'
                ? 'bg-slate-800 text-cyan-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            3D WebGL Globe
          </button>
        </div>

        {/* Spatial Layer Toggles */}
        <div className="flex items-center flex-wrap gap-1">
          {LAYER_ITEMS.map((item) => {
            const active = layers[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onToggleLayer(item.key)}
                title={`Toggle ${item.label} layer`}
                className={`px-2.5 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-cyan-400/10 border-cyan-400/50 text-cyan-200'
                    : 'bg-transparent border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Fleet Volume Stress Selector */}
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-[11px] text-slate-400 whitespace-nowrap">
          Fleet Volume
        </span>
        <div className="flex items-center p-0.5 rounded bg-[#060a13] border border-slate-800">
          {FLEET_SCALES.map((count) => (
            <button
              key={count}
              type="button"
              onClick={() => onChangeFleetScale(count)}
              className={`px-2 py-0.5 rounded font-mono-tabular text-[11px] transition-colors whitespace-nowrap shrink-0 ${
                fleetScale === count
                  ? 'bg-slate-800 text-cyan-300 font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {count.toLocaleString()}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
