/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Component, ErrorInfo, ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import {
  CameraRequest,
  SportsViewport,
  ZoomRequest,
} from './components/SportsViewport';
import { SideMenuPanel, ToolDrawerId } from './components/SideMenuPanel';
import {
  LanguageToggle,
  PaletteRibbon,
  ThemeSwitcher,
  useLangPreference,
  useThemePreference,
} from './components/ThemeSystem';
import {
  AthleteId,
  CameraAngleId,
  ControlMode,
  GenderGroup,
  ViewSelection,
  VoiceCommand,
  WorkoutId,
  WorkoutStatus,
} from './types/sports';
import { getAthletesByGender } from './sports/athleteCatalog';
import { clampSpeed } from './sports/workoutRules';
import { clampReps, clampSets } from './sports/voiceCommandParser';
import { AnatomyPrototypeView } from './anatomyProto/AnatomyPrototypeView';

const IDLE_WORKOUT: WorkoutStatus = {
  active: false,
  finished: false,
  time: 0,
  duration: 1,
  repCount: 0,
  targetReps: 3,
  currentSet: 1,
  targetSets: 1,
  phaseKey: 'idle',
};

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Viewport error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-screen w-screen flex items-center justify-center bg-slate-950 text-slate-100 p-6">
          <div className="max-w-md rounded-2xl border border-rose-500/40 bg-slate-900 p-5 text-center space-y-2">
            <h1 className="text-base font-bold text-rose-200">3D Studio Error</h1>
            <p className="text-xs text-slate-300">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-2 px-4 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const { theme, setTheme, themeDef } = useThemePreference();
  const { lang, toggleLang } = useLangPreference();
  const isAr = lang === 'ar';
  const [appMode, setAppMode] = useState<'studio' | 'anatomy'>(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('mode') === 'anatomy'
        ? 'anatomy'
        : 'studio';
    }
    return 'studio';
  });

  const handleSetAppMode = useCallback((nextMode: 'studio' | 'anatomy') => {
    setAppMode(nextMode);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (nextMode === 'anatomy') url.searchParams.set('mode', 'anatomy');
      else url.searchParams.delete('mode');
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  const [railVisible, setRailVisible] = useState(true);
  const [activeDrawer, setActiveDrawer] = useState<ToolDrawerId>(null);
  const [gender, setGender] = useState<GenderGroup>('female');
  const [viewSelection, setViewSelection] = useState<ViewSelection>('all');
  const [controlMode, setControlMode] = useState<ControlMode>('rotate');
  const [activeWorkout, setActiveWorkout] = useState<WorkoutId | null>(null);
  const [workoutPlaying, setWorkoutPlaying] = useState(true);
  const [workoutVersion, setWorkoutVersion] = useState(0);
  const [workoutFollowCam, setWorkoutFollowCam] = useState(true);
  const [workoutSpeed, setWorkoutSpeed] = useState(1.0);
  const [workoutReps, setWorkoutReps] = useState(3);
  const [workoutSets, setWorkoutSets] = useState(1);
  const [workoutStatus, setWorkoutStatus] = useState<WorkoutStatus>(IDLE_WORKOUT);

  const [cameraRequest, setCameraRequest] = useState<CameraRequest | null>(null);
  const [zoomRequest, setZoomRequest] = useState<ZoomRequest | null>(null);

  const selectedAthleteMeta = useMemo(() => {
    if (viewSelection === 'all') return null;
    return getAthletesByGender(gender).find((a) => a.id === viewSelection) ?? null;
  }, [gender, viewSelection]);

  const anatomyAthleteMeta = useMemo(() => {
    return selectedAthleteMeta ?? getAthletesByGender(gender)[0] ?? null;
  }, [gender, selectedAthleteMeta]);

  const handleStartWorkout = useCallback((id: WorkoutId) => {
    setActiveWorkout(id);
    setWorkoutPlaying(true);
    setWorkoutVersion((v) => v + 1);
  }, []);

  const handleReplayWorkout = useCallback(() => {
    if (!activeWorkout) return;
    setWorkoutPlaying(true);
    setWorkoutVersion((v) => v + 1);
  }, [activeWorkout]);

  const handleStopWorkout = useCallback(() => {
    setActiveWorkout(null);
    setWorkoutPlaying(false);
    setWorkoutStatus(IDLE_WORKOUT);
    setCameraRequest((prev) => ({ id: (prev?.id ?? 0) + 1, angle: 'front' }));
  }, []);

  const handleSelectCameraAngle = useCallback((angle: CameraAngleId) => {
    setCameraRequest((prev) => ({ id: (prev?.id ?? 0) + 1, angle }));
  }, []);

  const handleZoom = useCallback((direction: 'in' | 'out') => {
    setZoomRequest((prev) => ({ id: (prev?.id ?? 0) + 1, direction }));
  }, []);

  const handleChangeSpeed = useCallback((speed: number) => {
    setWorkoutSpeed(clampSpeed(speed));
  }, []);

  const handleChangeGender = useCallback((nextGender: GenderGroup) => {
    setGender(nextGender);
    setViewSelection('all');
    setActiveWorkout(null);
    setWorkoutPlaying(false);
    setWorkoutStatus(IDLE_WORKOUT);
    setCameraRequest((prev) => ({ id: (prev?.id ?? 0) + 1, angle: 'front' }));
  }, []);

  const handleChangeGenderInAnatomy = useCallback((nextGender: GenderGroup) => {
    setGender(nextGender);
    setViewSelection((prev) => (prev === 'all' ? '01' : prev));
    setActiveWorkout(null);
    setWorkoutPlaying(false);
    setWorkoutStatus(IDLE_WORKOUT);
  }, []);

  const handleSelectAthlete = useCallback((id: AthleteId) => {
    setViewSelection(id);
  }, []);

  const handleOpenAnatomy = useCallback(() => {
    setActiveDrawer(null);
    setViewSelection((prev) => (prev === 'all' ? '01' : prev));
    handleSetAppMode('anatomy');
  }, [handleSetAppMode]);

  const handleToggleRailVisible = useCallback(() => {
    setRailVisible((prev) => {
      if (prev) setActiveDrawer(null);
      return !prev;
    });
  }, []);

  const handleExecuteVoiceCommand = useCallback(
    (cmd: VoiceCommand) => {
      if (cmd.gender) {
        setGender(cmd.gender);
        setViewSelection(cmd.athleteId ?? 'all');
      } else if (cmd.athleteId) {
        setViewSelection(cmd.athleteId);
      } else if (cmd.action === 'set_view_all') {
        setViewSelection('all');
      }

      if (cmd.speed !== undefined) {
        setWorkoutSpeed(clampSpeed(cmd.speed));
      }
      if (cmd.angle) {
        setCameraRequest((prev) => ({ id: (prev?.id ?? 0) + 1, angle: cmd.angle! }));
      }

      if (cmd.reps !== undefined) {
        setWorkoutReps(clampReps(cmd.reps));
      }
      if (cmd.sets !== undefined) {
        setWorkoutSets(clampSets(cmd.sets));
      }

      if (cmd.action === 'open_anatomy') {
        handleOpenAnatomy();
      } else if (cmd.workout) {
        setActiveWorkout(cmd.workout);
        setWorkoutPlaying(true);
        setWorkoutVersion((v) => v + 1);
      } else if (cmd.action === 'stop') {
        setActiveWorkout(null);
        setWorkoutPlaying(false);
        setWorkoutStatus(IDLE_WORKOUT);
        setCameraRequest((prev) => ({ id: (prev?.id ?? 0) + 1, angle: 'front' }));
      } else if (cmd.action === 'pause') {
        setWorkoutPlaying(false);
      } else if (cmd.action === 'resume') {
        setWorkoutPlaying(true);
      } else if (cmd.action === 'replay') {
        setWorkoutPlaying(true);
        setWorkoutVersion((v) => v + 1);
      } else if (cmd.action === 'hide_ui') {
        setActiveDrawer(null);
        setRailVisible(false);
      } else if (cmd.action === 'show_ui') {
        setRailVisible(true);
      }
    },
    [handleOpenAnatomy],
  );

  const handleWorkoutStatus = useCallback((status: WorkoutStatus) => {
    setWorkoutStatus((prev) => {
      if (
        prev.active === status.active &&
        prev.finished === status.finished &&
        prev.repCount === status.repCount &&
        prev.targetReps === status.targetReps &&
        prev.currentSet === status.currentSet &&
        prev.targetSets === status.targetSets &&
        prev.phaseKey === status.phaseKey &&
        Math.abs(prev.time - status.time) < 0.08
      ) {
        return prev;
      }
      return status;
    });
  }, []);

  // Keyboard shortcut: H toggles full UI rail visibility, Esc closes active drawer, Space toggles workout
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'h' || e.key === 'H') {
        handleToggleRailVisible();
      } else if (e.key === 'Escape') {
        setActiveDrawer(null);
      } else if (e.code === 'Space' && activeWorkout && appMode === 'studio') {
        e.preventDefault();
        setWorkoutPlaying((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeWorkout, appMode, handleToggleRailVisible]);

  if (appMode === 'anatomy') {
    return (
      <AppErrorBoundary>
        <AnatomyPrototypeView
          lang={lang}
          onToggleLang={toggleLang}
          theme={theme}
          themeDef={themeDef}
          onSelectTheme={setTheme}
          sex={gender}
          onChangeSex={handleChangeGenderInAnatomy}
          selectedAthlete={anatomyAthleteMeta}
          onSelectAthlete={handleSelectAthlete}
          onExit={() => handleSetAppMode('studio')}
        />
      </AppErrorBoundary>
    );
  }

  return (
    <AppErrorBoundary>
      <div
        className="relative h-screen w-screen overflow-hidden"
        style={{ backgroundColor: themeDef.stageBgHex }}
        dir={isAr ? 'rtl' : 'ltr'}
      >
        {/* Full-bleed unobstructed 3D athletes studio */}
        <SportsViewport
          gender={gender}
          viewSelection={viewSelection}
          drawerOpen={railVisible && activeDrawer !== null}
          controlMode={controlMode}
          activeWorkout={activeWorkout}
          workoutPlaying={workoutPlaying}
          workoutVersion={workoutVersion}
          workoutFollowCam={workoutFollowCam}
          workoutSpeed={workoutSpeed}
          workoutReps={workoutReps}
          workoutSets={workoutSets}
          stageBgHex={themeDef.stageBgHex}
          isDarkTheme={themeDef.isDark}
          lang={lang}
          cameraRequest={cameraRequest}
          zoomRequest={zoomRequest}
          onSelectAthlete={handleSelectAthlete}
          onWorkoutStatus={handleWorkoutStatus}
        />

        {/* Minimal compact corner chrome (leaves 92%+ of viewport open on desktop and mobile) */}
        <header className="fixed top-0 inset-x-0 z-30 pointer-events-none">
          <PaletteRibbon />
          <div className="flex items-center justify-between px-3 pt-2 sm:px-3.5 sm:pt-2.5">
            <div
              className="pointer-events-auto rounded-xl border px-3 py-1.5 sm:px-3.5 sm:py-2 shadow-lg flex items-center gap-2"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--topbar-bg) 76%, transparent)',
                borderColor: 'var(--topbar-border)',
                color: 'var(--topbar-text)',
              }}
            >
              <span
                className="w-2 h-5 rounded-sm shrink-0"
                style={{ backgroundColor: '#FACC15' }}
                aria-hidden="true"
              />
              <div className="leading-tight">
                <h1 className="text-xs sm:text-sm font-extrabold tracking-tight whitespace-nowrap">
                  NOUB LAB
                </h1>
                <p className="hidden sm:block text-[10px] opacity-80 whitespace-nowrap">
                  {selectedAthleteMeta
                    ? isAr
                      ? `${selectedAthleteMeta.nameAr} #${selectedAthleteMeta.id} · ${selectedAthleteMeta.sportAr}`
                      : `${selectedAthleteMeta.nameEn} #${selectedAthleteMeta.id} · ${selectedAthleteMeta.sportEn}`
                    : isAr
                      ? 'استوديو التمارين · ١٠ سيدات و١٠ رجال'
                      : '3D Athletics Studio · 10 Women & 10 Men'}
                </p>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
              <LanguageToggle lang={lang} onToggle={toggleLang} />
              <ThemeSwitcher theme={theme} lang={lang} onSelectTheme={setTheme} />
            </div>
          </div>
        </header>

        {/* Sleek glowing side icon rail + collapsible contextual drawer */}
        <SideMenuPanel
          railVisible={railVisible}
          onToggleRailVisible={handleToggleRailVisible}
          activeDrawer={activeDrawer}
          onSelectDrawer={setActiveDrawer}
          lang={lang}
          gender={gender}
          onChangeGender={handleChangeGender}
          viewSelection={viewSelection}
          onSelectView={setViewSelection}
          onOpenAnatomy={handleOpenAnatomy}
          controlMode={controlMode}
          onChangeControlMode={setControlMode}
          activeWorkout={activeWorkout}
          workoutPlaying={workoutPlaying}
          workoutFollowCam={workoutFollowCam}
          workoutSpeed={workoutSpeed}
          workoutReps={workoutReps}
          workoutSets={workoutSets}
          workoutStatus={workoutStatus}
          onStartWorkout={handleStartWorkout}
          onToggleWorkoutPlay={() => setWorkoutPlaying((prev) => !prev)}
          onReplayWorkout={handleReplayWorkout}
          onStopWorkout={handleStopWorkout}
          onToggleFollowCam={() => setWorkoutFollowCam((prev) => !prev)}
          onChangeSpeed={handleChangeSpeed}
          onChangeReps={(r) => setWorkoutReps(clampReps(r))}
          onChangeSets={(s) => setWorkoutSets(clampSets(s))}
          onExecuteVoiceCommand={handleExecuteVoiceCommand}
          onSelectCameraAngle={handleSelectCameraAngle}
          onZoom={handleZoom}
        />
      </div>
    </AppErrorBoundary>
  );
}

export default App;
