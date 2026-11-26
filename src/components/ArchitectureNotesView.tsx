import React from 'react';
import { PerformanceMetrics, RenderMode } from '../types/maritime';

interface ArchitectureNotesViewProps {
  metrics: PerformanceMetrics;
  renderMode: RenderMode;
  fleetScale: number;
  onChangeFleetScale: (count: number) => void;
  onSwitchAndInspect: (mode: RenderMode) => void;
}

export const ArchitectureNotesView: React.FC<ArchitectureNotesViewProps> = ({
  metrics,
  renderMode,
  fleetScale,
  onChangeFleetScale,
  onSwitchAndInspect,
}) => {
  return (
    <div className="flex-1 overflow-y-auto bg-[#070B14] px-6 py-8">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Header & Purpose */}
        <div className="border-b border-slate-800/80 pb-6">
          <div className="text-xs font-medium text-cyan-300 mb-1.5">
            Engineering Notes · Visualisation Architecture & Browser Profiling
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-100 tracking-tight text-balance">
            Comparing 2D Geospatial Projection and 3D WebGL Spatial Rendering for Maritime Surveillance
          </h1>
          <p className="text-sm text-slate-400 mt-2 max-w-3xl leading-relaxed">
            This prototype evaluates rendering approaches, temporal aggregation, and adaptive investigation models against multi-scale AIS, coastal radar, and satellite swath datasets.
          </p>
        </div>

        {/* Live Profiling Readout */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                01. Live Browser Profiling Snapshot
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Measured directly from the active render loop in {metrics.rendererName}.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {[240, 650, 1500].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => onChangeFleetScale(count)}
                  className={`px-3 py-1.5 rounded text-xs font-mono-tabular border transition-colors ${
                    fleetScale === count
                      ? 'bg-cyan-400/15 border-cyan-400/70 text-cyan-200'
                      : 'bg-[#0b1220] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {count.toLocaleString()} vessels
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  onSwitchAndInspect(
                    renderMode === '2d_projection' ? '3d_globe' : '2d_projection'
                  )
                }
                className="px-3 py-1.5 rounded text-xs font-medium bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors"
              >
                Open {renderMode === '2d_projection' ? '3D Globe' : '2D Map'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            <div className="p-4 rounded-lg bg-[#0b1220] border border-slate-800">
              <div className="text-xs text-slate-400">Frame Rate</div>
              <div className="font-mono-tabular text-2xl font-semibold text-slate-100 mt-1">
                {metrics.fps} <span className="text-xs font-normal text-slate-400">fps</span>
              </div>
            </div>
            <div className="p-4 rounded-lg bg-[#0b1220] border border-slate-800">
              <div className="text-xs text-slate-400">Render Frame Time</div>
              <div className="font-mono-tabular text-2xl font-semibold text-cyan-300 mt-1">
                {metrics.frameMs.toFixed(2)}{' '}
                <span className="text-xs font-normal text-slate-400">ms</span>
              </div>
            </div>
            <div className="p-4 rounded-lg bg-[#0b1220] border border-slate-800">
              <div className="text-xs text-slate-400">Spatial Compute</div>
              <div className="font-mono-tabular text-2xl font-semibold text-slate-100 mt-1">
                {metrics.computeMs.toFixed(2)}{' '}
                <span className="text-xs font-normal text-slate-400">ms</span>
              </div>
            </div>
            <div className="p-4 rounded-lg bg-[#0b1220] border border-slate-800">
              <div className="text-xs text-slate-400">Active Tracks</div>
              <div className="font-mono-tabular text-2xl font-semibold text-slate-100 mt-1">
                {metrics.activeVessels.toLocaleString()}
              </div>
            </div>
            <div className="p-4 rounded-lg bg-[#0b1220] border border-slate-800">
              <div className="text-xs text-slate-400">Draw Calls</div>
              <div className="font-mono-tabular text-2xl font-semibold text-slate-100 mt-1">
                {metrics.drawCalls}
              </div>
            </div>
          </div>
        </section>

        {/* Trade-off Comparison Table */}
        <section>
          <h2 className="font-display text-base font-semibold text-slate-100 mb-3">
            02. Visualisation Technology Trade-Offs
          </h2>
          <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#0b1220]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 bg-[#080e1a]">
                  <th className="py-3 px-4 font-medium">Approach</th>
                  <th className="py-3 px-4 font-medium">Strengths in MDA</th>
                  <th className="py-3 px-4 font-medium">Observed Constraints</th>
                  <th className="py-3 px-4 font-medium">Recommended Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-slate-300">
                <tr>
                  <td className="py-3 px-4 font-medium text-slate-100 whitespace-nowrap">
                    MapLibre GL JS + OSM + 2D Canvas
                  </td>
                  <td className="py-3 px-4 leading-relaxed">
                    Full OpenStreetMap berth-to-ocean cartography with hardware-inertial pan/zoom, paired with crisp 2D canvas dark-gap dashes and sub-2ms spatial clustering.
                  </td>
                  <td className="py-3 px-4 leading-relaxed text-slate-400">
                    Canvas overlay is CPU-bound above ~8,000 animated paths; raster OSM tiles require contrast inversion in low-light control rooms.
                  </td>
                  <td className="py-3 px-4 text-cyan-300 whitespace-nowrap">
                    Primary Tactical Analysis
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-medium text-slate-100 whitespace-nowrap">
                    Three.js WebGL2 InstancedMesh
                  </td>
                  <td className="py-3 px-4 leading-relaxed">
                    Single draw call for thousands of oriented 3D hulls; conveys LEO satellite swath cones, coastal radar domes, and elevated track depth intuitively.
                  </td>
                  <td className="py-3 px-4 leading-relaxed text-slate-400">
                    Requires software-WebGL frame pacing guards (fenceSync) and explicit disposal; 2D text labels require DOM projection overhead.
                  </td>
                  <td className="py-3 px-4 text-cyan-300 whitespace-nowrap">
                    Sensor Volumes & Orbital Context
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-medium text-slate-100 whitespace-nowrap">
                    MapLibre GL / deck.gl
                  </td>
                  <td className="py-3 px-4 leading-relaxed">
                    Vector tile pyramid streaming down to harbour berth scale; GPU-accelerated TripLayer and HexagonLayer aggregation at 100k+ AIS pings.
                  </td>
                  <td className="py-3 px-4 leading-relaxed text-slate-400">
                    Heavier bundle and tile-server dependency; less flexible for bespoke spherical orbital mechanics than raw Three.js.
                  </td>
                  <td className="py-3 px-4 text-cyan-300 whitespace-nowrap">
                    Production Multi-Zoom Fleet Scale
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Generative / Adaptive UI Rationale */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-6">
          <div className="p-5 rounded-lg bg-[#0b1220] border border-slate-800">
            <h3 className="font-display text-sm font-semibold text-slate-100 mb-2">
              03. Adaptive Investigation Lenses vs Alert Tables
            </h3>
            <p className="text-xs leading-relaxed text-slate-400">
              Conventional surveillance consoles overwhelm operators with uncontextualized alert tables and modal banners. In this prototype, selecting or typing an investigative lens reconfigures the spatial picture directly—attenuating routine traffic to 15% luminance, activating relevant sensor horizons and MPA polygons, and pairing a concise narrative brief with linked temporal scrubbing.
            </p>
          </div>
          <div className="p-5 rounded-lg bg-[#0b1220] border border-slate-800">
            <h3 className="font-display text-sm font-semibold text-slate-100 mb-2">
              04. Performance Discipline & Zero-GC Loop
            </h3>
            <p className="text-xs leading-relaxed text-slate-400">
              Both renderers pre-allocate vector/matrix scratch buffers and cache interpolated fleet trajectories per scale tier. On software-rasterized WebGL sessions, Three.js automatically steps down pixel ratio, disables multi-pass antialiasing, and schedules frames via <span className="font-mono-tabular text-slate-300">gl.fenceSync</span> rather than starving the React UI thread.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
