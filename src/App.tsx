/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  InvestigationLens,
  LayerVisibility,
  OsmBaseStyle,
  PerformanceMetrics,
  RenderMode,
  TourStep,
  WorkspaceTab,
} from './types/maritime';
import {
  INVESTIGATION_LENSES,
  buildDynamicLensFromPrompt,
  generateMaritimeFleet,
} from './data/vesselSimulation';
import { PRODUCT_TOUR_STEPS } from './data/productTour';
import { computeTemporalHistogram } from './utils/spatialAnalytics';
import { TopBar } from './components/TopBar';
import { WorkspaceToolbar } from './components/WorkspaceToolbar';
import { InvestigationLensPanel } from './components/InvestigationLensPanel';
import { MaritimeMap2D } from './components/MaritimeMap2D';
import { MaritimeGlobe3D } from './components/MaritimeGlobe3D';
import { TimePlaybackBar } from './components/TimePlaybackBar';
import { ArchitectureNotesView } from './components/ArchitectureNotesView';
import { TourOverlayCard } from './components/TourOverlayCard';

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('map');
  const [renderMode, setRenderMode] = useState<RenderMode>('2d_projection');
  const [osmBaseStyle, setOsmBaseStyle] = useState<OsmBaseStyle>('dark_nautical');
  const [fleetScale, setFleetScale] = useState<number>(240);
  const [timeHour, setTimeHour] = useState<number>(10.8); // 10:48 UTC
  const [isPlayingTime, setIsPlayingTime] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(10);

  // Guided Product Tour state
  const [tourStepIdx, setTourStepIdx] = useState<number | null>(null);
  const [isTourPaused, setIsTourPaused] = useState<boolean>(false);
  const [tourElapsedMs, setTourElapsedMs] = useState<number>(0);

  const [layers, setLayers] = useState<LayerVisibility>({
    tracks: true,
    heatmap: false,
    clusters: true,
    zones: true,
    sensors: true,
    corridors: true,
    graticule: true,
  });

  const [activeLens, setActiveLens] = useState<InvestigationLens>(
    INVESTIGATION_LENSES[0]
  );
  const [selectedVesselId, setSelectedVesselId] = useState<string | null>(
    'vsl-cur-01'
  );
  const [focusTarget, setFocusTarget] = useState<{
    center: [number, number];
    zoom: number;
    nonce: number;
  } | null>(null);

  const [showPanelIn3D, setShowPanelIn3D] = useState<boolean>(false);

  const [metrics, setMetrics] = useState<PerformanceMetrics>({
    fps: 60,
    frameMs: 1.8,
    computeMs: 0.4,
    activeVessels: 240,
    visibleClusters: 0,
    drawCalls: 2,
    rendererName: 'MapLibre GL JS (OpenStreetMap) + 2D Canvas Overlay',
    isSoftwareGl: false,
  });

  const globeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapExportCompositeRef = useRef<(() => string | null) | null>(null);

  const vessels = useMemo(
    () => generateMaritimeFleet(fleetScale),
    [fleetScale]
  );

  const histogram = useMemo(
    () => computeTemporalHistogram(vessels, 48),
    [vessels]
  );

  const matchedVessels = useMemo(() => {
    const isAllCategories = activeLens.categoryFilter === 'all';
    const isAllAnomalies = activeLens.anomalyFilter === 'all';
    if (isAllCategories && isAllAnomalies) {
      return vessels;
    }
    return vessels.filter((v) => {
      const catOk =
        isAllCategories ||
        (Array.isArray(activeLens.categoryFilter) &&
          activeLens.categoryFilter.includes(v.category));
      const anomOk =
        isAllAnomalies ||
        (Array.isArray(activeLens.anomalyFilter) &&
          activeLens.anomalyFilter.includes(v.anomalyType));
      return catOk && anomOk;
    });
  }, [vessels, activeLens]);

  const matchedVesselIds = useMemo(() => {
    if (
      activeLens.categoryFilter === 'all' &&
      activeLens.anomalyFilter === 'all'
    ) {
      return null;
    }
    return new Set(matchedVessels.map((v) => v.id));
  }, [matchedVessels, activeLens]);

  const applyTourStep = useCallback((step: TourStep) => {
    setActiveTab(step.tab);
    setRenderMode(step.renderMode);
    setTimeHour(step.timeHour);
    if (step.lensId) {
      const foundLens = INVESTIGATION_LENSES.find((l) => l.id === step.lensId);
      if (foundLens) setActiveLens(foundLens);
    }
    if (step.selectedVesselId !== undefined) {
      setSelectedVesselId(step.selectedVesselId);
    }
    if (step.layers) {
      setLayers((prev) => ({
        ...prev,
        ...step.layers,
      }));
    }
    if (step.focusCenter && step.focusZoom !== undefined) {
      setFocusTarget({
        center: step.focusCenter,
        zoom: step.focusZoom,
        nonce: Date.now(),
      });
    }
  }, []);

  const handleStartOrToggleTour = () => {
    if (tourStepIdx === null) {
      setIsPlayingTime(false);
      setIsTourPaused(false);
      setTourElapsedMs(0);
      setTourStepIdx(0);
      applyTourStep(PRODUCT_TOUR_STEPS[0]);
    } else {
      setIsTourPaused((p) => !p);
    }
  };

  const handleGoToTourStep = useCallback(
    (nextIdx: number) => {
      if (nextIdx < 0 || nextIdx >= PRODUCT_TOUR_STEPS.length) {
        setTourStepIdx(null);
        setIsTourPaused(false);
        setTourElapsedMs(0);
        return;
      }
      setTourElapsedMs(0);
      setTourStepIdx(nextIdx);
      applyTourStep(PRODUCT_TOUR_STEPS[nextIdx]);
    },
    [applyTourStep]
  );

  // Tour progression & live subtle time motion during active tour
  useEffect(() => {
    if (tourStepIdx === null || isTourPaused) return;
    const currentStep = PRODUCT_TOUR_STEPS[tourStepIdx];
    if (!currentStep) return;

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtMs = Math.min(100, now - lastTs);
      lastTs = now;

      // Gently animate vessel movement during spatial tour chapters
      if (currentStep.tab !== 'architecture') {
        setTimeHour((prev) => (prev + (dtMs / 1000) * 0.08) % 24);
      }

      setTourElapsedMs((prev) => {
        const next = prev + dtMs;
        if (next >= currentStep.durationMs) {
          if (tourStepIdx + 1 < PRODUCT_TOUR_STEPS.length) {
            handleGoToTourStep(tourStepIdx + 1);
          } else {
            setTourStepIdx(null);
            setIsTourPaused(false);
          }
          return 0;
        }
        return next;
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [tourStepIdx, isTourPaused, handleGoToTourStep]);

  // Manual temporal playback loop (when not running tour)
  useEffect(() => {
    if (!isPlayingTime) return;
    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dtSec = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const deltaHours = dtSec * 0.03 * playbackSpeed;
      setTimeHour((prev) => (prev + deltaHours) % 24);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlayingTime, playbackSpeed]);

  const handleSelectTab = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    if (tab === 'map') {
      setRenderMode('2d_projection');
    } else if (tab === 'globe') {
      setRenderMode('3d_globe');
    } else if (tab === 'investigation') {
      if (renderMode !== '2d_projection' && renderMode !== '3d_globe') {
        setRenderMode('2d_projection');
      }
      if (activeLens.id === 'lens-overview') {
        handleSelectLens(INVESTIGATION_LENSES[1]);
      }
    }
  };

  const handleChangeRenderMode = (mode: RenderMode) => {
    setRenderMode(mode);
    if (activeTab === 'map' && mode === '3d_globe') {
      setActiveTab('globe');
    } else if (activeTab === 'globe' && mode === '2d_projection') {
      setActiveTab('map');
    }
  };

  const handleToggleLayer = (key: keyof LayerVisibility) => {
    setLayers((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (key === 'heatmap' && next.heatmap) {
        next.clusters = false;
      } else if (key === 'clusters' && next.clusters) {
        next.heatmap = false;
      }
      return next;
    });
  };

  const handleSelectLens = useCallback((lens: InvestigationLens) => {
    setActiveLens(lens);
    if (lens.recommendedLayers) {
      setLayers((prev) => ({
        ...prev,
        ...lens.recommendedLayers,
      }));
    }
    setFocusTarget({
      center: lens.focusCenter,
      zoom: lens.focusZoom,
      nonce: Date.now(),
    });
  }, []);

  const handleSubmitCustomPrompt = (prompt: string) => {
    const custom = buildDynamicLensFromPrompt(prompt);
    if (custom) {
      handleSelectLens(custom);
    }
  };

  const handleExportSnapshot = () => {
    try {
      let dataUrl: string | null = null;
      if (renderMode === '2d_projection' && mapExportCompositeRef.current) {
        dataUrl = mapExportCompositeRef.current();
      } else if (renderMode === '3d_globe' && globeCanvasRef.current) {
        dataUrl = globeCanvasRef.current.toDataURL('image/png');
      }
      if (!dataUrl) return;
      const link = document.createElement('a');
      link.download = `meridian-mda-${renderMode}-${Math.round(timeHour * 100)}.png`;
      link.href = dataUrl;
      link.click();
    } catch {
      // Ignore tainted canvas errors if any cross-origin tile blocks pixel readback
    }
  };

  const handleMetricsUpdate = useCallback((m: PerformanceMetrics) => {
    setMetrics(m);
  }, []);

  const showSidePanel =
    activeTab !== 'architecture' &&
    (renderMode === '2d_projection' ||
      activeTab === 'investigation' ||
      showPanelIn3D);

  const activeTourStep =
    tourStepIdx !== null ? PRODUCT_TOUR_STEPS[tourStepIdx] : null;

  return (
    <div className="h-screen w-screen flex flex-col bg-[#070B14] text-slate-100 overflow-hidden relative">
      <TopBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onExportSnapshot={handleExportSnapshot}
      />

      {activeTab === 'architecture' ? (
        <div className="flex-1 min-h-0 flex flex-col relative">
          <ArchitectureNotesView
            metrics={metrics}
            renderMode={renderMode}
            fleetScale={fleetScale}
            onChangeFleetScale={setFleetScale}
            onSwitchAndInspect={(mode) => {
              setRenderMode(mode);
              setActiveTab(mode === '3d_globe' ? 'globe' : 'map');
            }}
          />
          <TimePlaybackBar
            timeHour={timeHour}
            onTimeChange={setTimeHour}
            isPlayingTime={isPlayingTime}
            onTogglePlayTime={() => setIsPlayingTime((p) => !p)}
            isTourActive={tourStepIdx !== null}
            isTourPaused={isTourPaused}
            onStartOrToggleTour={handleStartOrToggleTour}
            playbackSpeed={playbackSpeed}
            onChangeSpeed={setPlaybackSpeed}
            histogram={histogram}
          />
        </div>
      ) : (
        <>
          <WorkspaceToolbar
            renderMode={renderMode}
            onChangeRenderMode={handleChangeRenderMode}
            layers={layers}
            onToggleLayer={handleToggleLayer}
            fleetScale={fleetScale}
            onChangeFleetScale={setFleetScale}
          />

          {/* Main Spatial Split Stage */}
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row relative">
            {showSidePanel && (
              <InvestigationLensPanel
                vessels={vessels}
                timeHour={timeHour}
                activeLens={activeLens}
                onSelectLens={handleSelectLens}
                onSubmitCustomPrompt={handleSubmitCustomPrompt}
                matchedVessels={matchedVessels}
                selectedVesselId={selectedVesselId}
                onSelectVessel={setSelectedVesselId}
                onJumpToTime={(h) => {
                  setIsPlayingTime(false);
                  setTimeHour(h);
                }}
                onFocusVesselCoords={(lon, lat) => {
                  setFocusTarget({
                    center: [lon, lat],
                    zoom: 8.6,
                    nonce: Date.now(),
                  });
                }}
              />
            )}

            {/* Primary Spatial Viewport */}
            <main className="flex-1 min-w-0 min-h-[320px] relative">
              {renderMode === '2d_projection' ? (
                <MaritimeMap2D
                  vessels={vessels}
                  timeHour={timeHour}
                  layers={layers}
                  osmBaseStyle={osmBaseStyle}
                  onChangeOsmBaseStyle={setOsmBaseStyle}
                  matchedVesselIds={matchedVesselIds}
                  selectedVesselId={selectedVesselId}
                  onSelectVessel={setSelectedVesselId}
                  focusTarget={focusTarget}
                  onMetricsUpdate={handleMetricsUpdate}
                  exportCompositeRef={mapExportCompositeRef}
                />
              ) : (
                <MaritimeGlobe3D
                  vessels={vessels}
                  timeHour={timeHour}
                  layers={layers}
                  osmBaseStyle={osmBaseStyle}
                  onChangeOsmBaseStyle={setOsmBaseStyle}
                  matchedVesselIds={matchedVesselIds}
                  selectedVesselId={selectedVesselId}
                  onSelectVessel={setSelectedVesselId}
                  onMetricsUpdate={handleMetricsUpdate}
                  canvasRefOut={globeCanvasRef}
                />
              )}

              {/* Compact Symbology Legend */}
              <div className="pointer-events-none absolute top-3 left-3 z-20 px-3 py-2 rounded bg-[#090F1D]/90 border border-slate-800/90 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-xs bg-[#0ea5e9]" />
                  Cargo
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-xs bg-[#f97316]" />
                  Tanker
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-xs bg-[#10b981]" />
                  Fishing
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-xs bg-[#8b5cf6]" />
                  Passenger
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-xs bg-[#f59e0b]" />
                  Anomaly / AIS Gap
                </span>
              </div>

              {renderMode === '3d_globe' && activeTab === 'globe' && (
                <button
                  type="button"
                  onClick={() => setShowPanelIn3D((v) => !v)}
                  className="absolute top-3 right-3 z-20 px-3 py-1.5 rounded bg-[#090F1D] border border-slate-800 text-xs font-medium text-slate-200 hover:border-cyan-400/60 transition-colors"
                >
                  {showPanelIn3D ? 'Hide Inspector' : 'Open Inspector'}
                </button>
              )}
            </main>
          </div>

          <TimePlaybackBar
            timeHour={timeHour}
            onTimeChange={setTimeHour}
            isPlayingTime={isPlayingTime}
            onTogglePlayTime={() => setIsPlayingTime((p) => !p)}
            isTourActive={tourStepIdx !== null}
            isTourPaused={isTourPaused}
            onStartOrToggleTour={handleStartOrToggleTour}
            playbackSpeed={playbackSpeed}
            onChangeSpeed={setPlaybackSpeed}
            histogram={histogram}
          />
        </>
      )}

      {/* Guided Product Tour Overlay Card (floats cleanly at top-right above playback bar) */}
      {activeTourStep && (
        <div className="fixed right-4 top-28 z-40">
          <TourOverlayCard
            step={activeTourStep}
            totalSteps={PRODUCT_TOUR_STEPS.length}
            isPaused={isTourPaused}
            progressRatio={tourElapsedMs / activeTourStep.durationMs}
            onTogglePause={() => setIsTourPaused((p) => !p)}
            onPrev={() =>
              handleGoToTourStep(Math.max(0, (tourStepIdx ?? 0) - 1))
            }
            onNext={() => handleGoToTourStep((tourStepIdx ?? 0) + 1)}
            onExit={() => {
              setTourStepIdx(null);
              setIsTourPaused(false);
              setTourElapsedMs(0);
            }}
          />
        </div>
      )}
    </div>
  );
}
