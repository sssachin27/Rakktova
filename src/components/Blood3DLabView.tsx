import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Layers,
  ShieldAlert,
} from 'lucide-react';
import { BLOOD_GROUP_MAP, MAIN_BLOOD_GROUPS, RARE_BLOOD_GROUPS } from '../data/bloodGroups';
import {
  getAntigenProfile,
  mountBlood3DScene,
  type Blood3DSceneController,
  type CameraPreset,
} from '../three/bloodCellScene';
import { canDonateTo } from '../utils/bloodLogic';

interface Blood3DLabViewProps {
  selectedGroup: string;
  onSelectGroup: (groupId: string) => void;
}

export function Blood3DLabView({ selectedGroup, onSelectGroup }: Blood3DLabViewProps) {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<Blood3DSceneController | null>(null);

  const [compareMode, setCompareMode] = useState(false);
  const [recipientGroup, setRecipientGroup] = useState('A+');
  const [explodeAmount, setExplodeAmount] = useState(0);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const profile = useMemo(() => getAntigenProfile(selectedGroup), [selectedGroup]);
  const groupInfo = BLOOD_GROUP_MAP[selectedGroup] ?? MAIN_BLOOD_GROUPS[0];
  const isSafeTransfusion = useMemo(
    () => canDonateTo(selectedGroup, recipientGroup),
    [selectedGroup, recipientGroup]
  );

  // Mount Three.js scene ONCE in an isolated ref container
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    try {
      const controller = mountBlood3DScene(mountEl, {
        bloodGroupId: selectedGroup,
        compareMode,
        recipientGroupId: recipientGroup,
        explodeAmount,
        cameraPreset,
      });
      controllerRef.current = controller;
      setWebglError(null);
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'Unable to initialize 3D WebGL view.');
    }

    return () => {
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
    // Intentionally mounted once; runtime state syncs via updateConfig below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push config changes to live Three.js controller without remounting WebGL
  useEffect(() => {
    controllerRef.current?.updateConfig({
      bloodGroupId: selectedGroup,
      compareMode,
      recipientGroupId: recipientGroup,
      explodeAmount,
      cameraPreset,
    });
  }, [selectedGroup, compareMode, recipientGroup, explodeAmount, cameraPreset]);

  // Keyboard shortcut 'H' to collapse/expand bottom control dock (Zen mode)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function handleCameraPreset(preset: CameraPreset) {
    setCameraPreset(preset);
    controllerRef.current?.setCameraPreset(preset);
  }

  return (
    <section
      aria-label="3D Erythrocyte and Surface Antigen Explorer"
      data-testid="blood-3d-viewport"
      className="relative w-full h-[calc(100vh-4rem)] min-h-[560px] bg-[#090e18] overflow-hidden select-none"
    >
      {/* Isolated WebGL Canvas Container */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center p-6 bg-slate-950 text-slate-200 z-20">
          <div className="max-w-md text-center space-y-2 border border-slate-800 rounded-xl p-6 bg-slate-900">
            <h2 className="text-base font-semibold">3D WebGL unavailable</h2>
            <p className="text-sm text-slate-400">{webglError}</p>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Spec Overlay (solid rgba surface, no backdrop-filter over WebGL) */}
      <div className="absolute top-4 left-4 z-10 max-w-sm pointer-events-auto rounded-xl bg-slate-950/90 border border-slate-800 px-4 py-3 text-slate-100 space-y-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="font-display text-sm sm:text-base font-semibold tracking-tight text-white">
            {groupInfo.label} Erythrocyte
          </h1>
          <span className="font-mono text-[11px] text-slate-400 whitespace-nowrap">
            {groupInfo.category === 'rare' ? 'Rare phenotype' : 'ABO + Rh'}
          </span>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">{profile.summary}</p>

        {/* Compact Antigen Legend (clean inline text, no pill clutter) */}
        <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-slate-400">
          {profile.hasA && <span className="text-amber-400">A-sugar</span>}
          {profile.hasB && <span className="text-sky-400">B-sugar</span>}
          {profile.hasRhD && <span className="text-rose-400">Rh(D)</span>}
          {!profile.hasHPrecursor && <span className="text-purple-300">No H-stalk</span>}
          {profile.isRhNull && <span className="text-amber-300">Zero Rh proteins</span>}
          {profile.rareMarkerLabel && !profile.isRhNull && !profile.isBombay && (
            <span className="text-teal-300">{profile.rareMarkerLabel}</span>
          )}
        </div>

        {compareMode && (
          <div
            data-testid="transfusion-verdict"
            className={`mt-2 pt-2 border-t border-slate-800 flex items-center gap-2 text-xs font-medium ${
              isSafeTransfusion ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {isSafeTransfusion ? (
              <>
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  Compatible: {selectedGroup} donor → {recipientGroup} recipient (antibodies stay clear)
                </span>
              </>
            ) : (
              <>
                <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  Incompatible: {recipientGroup} antibodies attack {selectedGroup} donor antigens
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Collapsible Unified Bottom Control Dock (<= 15% viewport height, zero side panels) */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 w-[min(1060px,95vw)] flex flex-col items-center pointer-events-none">
        <button
          type="button"
          onClick={() => setDockCollapsed((prev) => !prev)}
          aria-expanded={!dockCollapsed}
          aria-label={dockCollapsed ? 'Show 3D controls' : 'Hide 3D controls'}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium text-slate-200 bg-slate-900/95 border border-slate-700 border-b-0 rounded-t-lg hover:bg-slate-800 transition-colors"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Show controls (H)</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hide controls (H)</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full rounded-xl bg-slate-950/92 border border-slate-800 px-4 py-3 text-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
              {/* Donor Cell Selector */}
              <div className="flex items-center gap-2">
                <label
                  htmlFor="lab-donor-group"
                  className="text-[11px] font-medium text-slate-400 whitespace-nowrap"
                >
                  Donor cell
                </label>
                <select
                  id="lab-donor-group"
                  value={selectedGroup}
                  onChange={(e) => onSelectGroup(e.target.value)}
                  className="max-w-[170px] px-2.5 py-1.5 text-xs font-mono bg-slate-900 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-red-500"
                >
                  <optgroup label="Main 8 (ABO + Rh)">
                    {MAIN_BLOOD_GROUPS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Rare 17">
                    {RARE_BLOOD_GROUPS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              {/* Transfusion Compatibility Simulation Toggle + Recipient Select */}
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-200 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={compareMode}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setCompareMode(next);
                      handleCameraPreset(next ? 'compatibility' : 'overview');
                    }}
                    className="w-3.5 h-3.5 accent-red-600 rounded"
                  />
                  <span>Simulate transfusion</span>
                </label>
                {compareMode && (
                  <>
                    <span className="text-xs text-slate-500">→</span>
                    <label htmlFor="lab-recipient-group" className="sr-only">
                      Recipient blood group
                    </label>
                    <select
                      id="lab-recipient-group"
                      value={recipientGroup}
                      onChange={(e) => setRecipientGroup(e.target.value)}
                      className="px-2 py-1.5 text-xs font-mono bg-slate-900 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-red-500"
                    >
                      <optgroup label="Main 8 (ABO + Rh)">
                        {MAIN_BLOOD_GROUPS.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.shortLabel}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Rare 17">
                        {RARE_BLOOD_GROUPS.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.shortLabel}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </>
                )}
              </div>

              {/* Exploded Antigen Layer Slider */}
              <div className="flex items-center gap-2">
                <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                <label
                  htmlFor="lab-explode-slider"
                  className="text-[11px] text-slate-400 whitespace-nowrap"
                >
                  Explode
                </label>
                <input
                  id="lab-explode-slider"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={explodeAmount}
                  onChange={(e) => setExplodeAmount(Number(e.target.value))}
                  className="w-20 accent-red-600 cursor-pointer"
                />
              </div>

              {/* Camera Presets */}
              <div className="flex items-center gap-1" role="group" aria-label="Camera views">
                <Eye className="w-3.5 h-3.5 text-slate-400 mr-1 shrink-0" aria-hidden="true" />
                {(
                  [
                    { id: 'overview', label: 'Overview' },
                    { id: 'antigens', label: 'Antigens' },
                    { id: 'top', label: 'Top' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleCameraPreset(preset.id)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                      cameraPreset === preset.id
                        ? 'bg-red-600 text-white'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
