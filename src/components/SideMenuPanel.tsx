import React from 'react';
import {
  Camera,
  Dumbbell,
  Eye,
  EyeOff,
  Mic,
  Minus,
  Move,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Shirt,
  Square,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AthleteId,
  CameraAngleId,
  ControlMode,
  GenderGroup,
  OutfitId,
  ViewSelection,
  VoiceCommand,
  WorkoutId,
  WorkoutStatus,
} from '../types/sports';
import { getAthletesByGender } from '../sports/athleteCatalog';
import { OUTFIT_CATALOG } from '../sports/outfitCatalog';
import {
  CAMERA_ANGLES,
  formatRepProgress,
  getWorkoutPhaseLabel,
  SPEED_OPTIONS,
  WORKOUT_CATALOG,
} from '../sports/workoutRules';
import { VoiceCommandDrawer } from './VoiceCommandDrawer';

export type ToolDrawerId = 'designs' | 'outfits' | 'workouts' | 'voice' | 'camera' | null;

interface SideMenuPanelProps {
  railVisible: boolean;
  onToggleRailVisible: () => void;
  activeDrawer: ToolDrawerId;
  onSelectDrawer: (drawer: ToolDrawerId) => void;
  lang: 'ar' | 'en';
  gender: GenderGroup;
  onChangeGender: (gender: GenderGroup) => void;
  viewSelection: ViewSelection;
  onSelectView: (selection: ViewSelection) => void;
  outfitsByAthlete: Record<AthleteId, OutfitId>;
  onChangeOutfit: (outfitId: OutfitId) => void;
  onApplyOutfitToAll: (outfitId: OutfitId) => void;
  controlMode: ControlMode;
  onChangeControlMode: (mode: ControlMode) => void;
  activeWorkout: WorkoutId | null;
  workoutPlaying: boolean;
  workoutFollowCam: boolean;
  workoutSpeed: number;
  workoutReps: number;
  workoutSets: number;
  workoutStatus: WorkoutStatus;
  onStartWorkout: (id: WorkoutId) => void;
  onToggleWorkoutPlay: () => void;
  onReplayWorkout: () => void;
  onStopWorkout: () => void;
  onToggleFollowCam: () => void;
  onChangeSpeed: (speed: number) => void;
  onChangeReps: (reps: number) => void;
  onChangeSets: (sets: number) => void;
  onExecuteVoiceCommand: (cmd: VoiceCommand) => void;
  onSelectCameraAngle: (angle: CameraAngleId) => void;
  onZoom: (direction: 'in' | 'out') => void;
}

const panelSurfaceStyle: React.CSSProperties = {
  backgroundColor: 'color-mix(in srgb, var(--topbar-bg) 88%, transparent)',
  borderColor: 'var(--topbar-border)',
  color: 'var(--topbar-text)',
};

const iconBtnBase: React.CSSProperties = {
  backgroundColor: 'color-mix(in srgb, var(--topbar-bg) 72%, transparent)',
  borderColor: 'var(--topbar-border)',
  color: 'var(--topbar-text)',
};

const iconBtnActive: React.CSSProperties = {
  backgroundColor: '#FACC15',
  borderColor: '#FEF08A',
  color: '#03263B',
  boxShadow: '0 0 16px rgba(250, 204, 21, 0.58), 0 0 4px rgba(254, 240, 138, 0.75)',
};

const iconBtnHintGlow: React.CSSProperties = {
  backgroundColor: 'color-mix(in srgb, var(--topbar-bg) 78%, transparent)',
  borderColor: '#FACC15',
  color: '#FDE047',
  boxShadow: '0 0 10px rgba(250, 204, 21, 0.35)',
};

export const SideMenuPanel: React.FC<SideMenuPanelProps> = ({
  railVisible,
  onToggleRailVisible,
  activeDrawer,
  onSelectDrawer,
  lang,
  gender,
  onChangeGender,
  viewSelection,
  onSelectView,
  outfitsByAthlete,
  onChangeOutfit,
  onApplyOutfitToAll,
  controlMode,
  onChangeControlMode,
  activeWorkout,
  workoutPlaying,
  workoutFollowCam,
  workoutSpeed,
  workoutReps,
  workoutSets,
  workoutStatus,
  onStartWorkout,
  onToggleWorkoutPlay,
  onReplayWorkout,
  onStopWorkout,
  onToggleFollowCam,
  onChangeSpeed,
  onChangeReps,
  onChangeSets,
  onExecuteVoiceCommand,
  onSelectCameraAngle,
  onZoom,
}) => {
  const isAr = lang === 'ar';
  const designs = getAthletesByGender(gender);
  const selectedMeta =
    viewSelection === 'all' ? null : designs.find((a) => a.id === viewSelection) ?? null;

  const currentOutfitId: OutfitId =
    viewSelection === 'all'
      ? outfitsByAthlete['01']
      : outfitsByAthlete[viewSelection] ?? 'kill_bill';

  const toggleDrawer = (id: Exclude<ToolDrawerId, null>) => {
    onSelectDrawer(activeDrawer === id ? null : id);
  };

  // Completely hidden Zen state: single tiny corner button only (0% viewport obstruction)
  if (!railVisible) {
    return (
      <div
        className={`fixed top-14 z-40 pointer-events-auto ${isAr ? 'right-3' : 'left-3'}`}
      >
        <button
          type="button"
          onClick={onToggleRailVisible}
          style={iconBtnHintGlow}
          title={isAr ? 'إظهار شريط الأدوات' : 'Show toolbar'}
          aria-label={isAr ? 'إظهار شريط الأدوات' : 'Show toolbar'}
          className="w-10 h-10 rounded-full border flex items-center justify-center transition-transform active:scale-95 hover:opacity-95 shadow-lg"
        >
          <Eye className="w-[18px] h-[18px]" />
        </button>
      </div>
    );
  }

  const drawerTitle =
    activeDrawer === 'designs'
      ? isAr
        ? 'الشخصيات (1–10)'
        : 'Athletes (1–10)'
      : activeDrawer === 'outfits'
        ? selectedMeta
          ? isAr
            ? `طقم ${selectedMeta.nameAr} (#${selectedMeta.id})`
            : `${selectedMeta.nameEn}'s Outfit`
          : isAr
            ? 'الأطقم الرياضية (للجميع)'
            : 'Athletic Outfits (All)'
        : activeDrawer === 'workouts'
          ? isAr
            ? 'التمارين والحركة'
            : 'Workouts & Motion'
          : activeDrawer === 'voice'
            ? isAr
              ? 'الأوامر الصوتية'
              : 'Voice Commands'
            : isAr
              ? 'الكاميرا والتقريب'
              : 'Camera & Zoom';

  return (
    <>
      {/* Slim Glowing Floating Icon Rail along the side edge */}
      <nav
        aria-label={isAr ? 'شريط الأدوات السريع' : 'Quick tool rail'}
        className={`fixed top-16 sm:top-1/2 sm:-translate-y-1/2 z-40 pointer-events-auto flex flex-col gap-1.5 sm:gap-2 ${
          isAr ? 'right-2.5 sm:right-3.5' : 'left-2.5 sm:left-3.5'
        }`}
      >
        <button
          type="button"
          onClick={() => toggleDrawer('designs')}
          title={isAr ? 'اختيار الشخصية' : 'Select Athlete'}
          aria-label={isAr ? 'اختيار الشخصية' : 'Select Athlete'}
          aria-pressed={activeDrawer === 'designs'}
          style={
            activeDrawer === 'designs'
              ? iconBtnActive
              : viewSelection !== 'all'
                ? iconBtnHintGlow
                : iconBtnBase
          }
          className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-all duration-150 active:scale-95 shadow-lg"
        >
          <Users className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" />
        </button>

        <button
          type="button"
          onClick={() => toggleDrawer('outfits')}
          title={isAr ? 'الأطقم الرياضية' : 'Athletic Outfits'}
          aria-label={isAr ? 'الأطقم الرياضية' : 'Athletic Outfits'}
          aria-pressed={activeDrawer === 'outfits'}
          style={
            activeDrawer === 'outfits'
              ? iconBtnActive
              : currentOutfitId !== 'kill_bill'
                ? iconBtnHintGlow
                : iconBtnBase
          }
          className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-all duration-150 active:scale-95 shadow-lg"
        >
          <Shirt className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" />
        </button>

        <button
          type="button"
          onClick={() => toggleDrawer('workouts')}
          title={isAr ? 'التمارين والحركة' : 'Workouts & Motion'}
          aria-label={isAr ? 'التمارين والحركة' : 'Workouts & Motion'}
          aria-pressed={activeDrawer === 'workouts'}
          style={
            activeDrawer === 'workouts'
              ? iconBtnActive
              : activeWorkout !== null
                ? iconBtnHintGlow
                : iconBtnBase
          }
          className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-all duration-150 active:scale-95 shadow-lg"
        >
          <Dumbbell className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" />
        </button>

        <button
          type="button"
          onClick={() => toggleDrawer('voice')}
          title={isAr ? 'الأوامر الصوتية' : 'Voice Commands'}
          aria-label={isAr ? 'الأوامر الصوتية' : 'Voice Commands'}
          aria-pressed={activeDrawer === 'voice'}
          style={activeDrawer === 'voice' ? iconBtnActive : iconBtnBase}
          className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-all duration-150 active:scale-95 shadow-lg"
        >
          <Mic className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" />
        </button>

        <button
          type="button"
          onClick={() => toggleDrawer('camera')}
          title={isAr ? 'زوايا الكاميرا' : 'Camera Angles'}
          aria-label={isAr ? 'زوايا الكاميرا' : 'Camera Angles'}
          aria-pressed={activeDrawer === 'camera'}
          style={activeDrawer === 'camera' ? iconBtnActive : iconBtnBase}
          className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-all duration-150 active:scale-95 shadow-lg"
        >
          <Camera className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px]" />
        </button>

        <button
          type="button"
          onClick={onToggleRailVisible}
          title={isAr ? 'إخفاء كل القوائم' : 'Hide all controls'}
          aria-label={isAr ? 'إخفاء كل القوائم' : 'Hide all controls'}
          style={iconBtnBase}
          className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-all duration-150 active:scale-95 opacity-80 hover:opacity-100 shadow-lg"
        >
          <EyeOff className="w-4 h-4" />
        </button>
      </nav>

      {/* Collapsible Contextual Panel: bottom sheet on mobile, compact side card on desktop */}
      {activeDrawer && (
        <aside
          aria-label={drawerTitle}
          style={panelSurfaceStyle}
          className={`fixed z-40 pointer-events-auto border shadow-2xl flex flex-col overflow-hidden sheet-enter
            bottom-0 inset-x-0 rounded-t-2xl max-h-[44vh]
            sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:w-[272px] sm:max-h-[76vh]
            ${isAr ? 'sm:right-[68px] sm:left-auto' : 'sm:left-[68px] sm:right-auto'}`}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/10 shrink-0">
            <h2 className="text-xs font-extrabold tracking-tight truncate">{drawerTitle}</h2>
            <button
              type="button"
              onClick={() => onSelectDrawer(null)}
              aria-label={isAr ? 'إغلاق القائمة' : 'Close panel'}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Drawer Content */}
          <div className="p-3 overflow-y-auto neuro-scroll space-y-2.5">
            {activeDrawer === 'designs' && (
              <>
                <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-black/25 border border-white/10">
                  <button
                    type="button"
                    onClick={() => onChangeGender('female')}
                    className={`min-h-[38px] rounded-md text-xs font-extrabold transition-colors whitespace-nowrap ${
                      gender === 'female'
                        ? 'bg-amber-400 text-slate-950 shadow-sm'
                        : 'hover:bg-white/10 opacity-85'
                    }`}
                  >
                    {isAr ? 'السيدات (10)' : 'Women (10)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeGender('male')}
                    className={`min-h-[38px] rounded-md text-xs font-extrabold transition-colors whitespace-nowrap ${
                      gender === 'male'
                        ? 'bg-amber-400 text-slate-950 shadow-sm'
                        : 'hover:bg-white/10 opacity-85'
                    }`}
                  >
                    {isAr ? 'الرجال (10)' : 'Men (10)'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectView('all')}
                  className={`w-full min-h-[38px] px-3 rounded-lg text-xs font-extrabold border transition-colors whitespace-nowrap ${
                    viewSelection === 'all'
                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                      : 'bg-white/5 hover:bg-white/15 border-white/15'
                  }`}
                >
                  {isAr ? 'عرض الـ 10 جنباً إلى جنب' : 'View All 10 Side-by-Side'}
                </button>

                <div className="grid grid-cols-2 gap-1.5">
                  {designs.map((a) => {
                    const active = viewSelection === a.id;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => onSelectView(active ? 'all' : a.id)}
                        className={`text-start px-2.5 py-2 rounded-lg border transition-colors min-h-[44px] ${
                          active
                            ? 'bg-amber-400 text-slate-950 border-amber-300'
                            : 'bg-white/5 hover:bg-white/15 border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[11px] font-extrabold leading-tight">
                          <span className="truncate">{isAr ? a.nameAr : a.nameEn}</span>
                          <span className="font-mono tabular-nums text-[10px] opacity-80">
                            #{a.id}
                          </span>
                        </div>
                        <div
                          className={`text-[9.5px] truncate mt-0.5 ${
                            active ? 'text-slate-900/80 font-semibold' : 'opacity-70'
                          }`}
                        >
                          {isAr ? a.sportAr : a.sportEn}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {activeDrawer === 'outfits' && (
              <div className="space-y-2">
                <p className="text-[10.5px] opacity-75 leading-relaxed">
                  {selectedMeta
                    ? isAr
                      ? 'يتم تغيير طقم اللاعب المختار فقط. يمكنك تطبيقه على الجميع بالأسفل.'
                      : 'Updates the selected athlete only, or apply to everyone below.'
                    : isAr
                      ? 'اختر الطقم ليتم تطبيقه فوراً على الشخصيات العشر مع فصل كامل عن الجلد.'
                      : 'Switch outfit instantly across all 10 athletes with full skin separation.'}
                </p>

                <div className="space-y-1.5">
                  {OUTFIT_CATALOG.map((outfit) => {
                    const active = currentOutfitId === outfit.id;
                    return (
                      <button
                        key={outfit.id}
                        type="button"
                        onClick={() => onChangeOutfit(outfit.id)}
                        className={`w-full text-start p-2.5 rounded-xl border flex items-center gap-2.5 transition-all min-h-[48px] ${
                          active
                            ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-sm'
                            : 'bg-white/5 hover:bg-white/15 border-white/12'
                        }`}
                      >
                        {/* Live dual swatch circle */}
                        <span
                          className="w-8 h-8 rounded-full border shrink-0 relative overflow-hidden"
                          style={{
                            borderColor: active ? '#03263B' : 'rgba(255,255,255,0.28)',
                            background: `linear-gradient(135deg, ${outfit.swatchPrimary} 55%, ${outfit.swatchSecondary} 55%)`,
                          }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1 leading-tight">
                          <div className="text-xs font-extrabold truncate">
                            {isAr ? outfit.labelAr : outfit.labelEn}
                          </div>
                          <div
                            className={`text-[10px] truncate mt-0.5 ${
                              active ? 'text-slate-900/80 font-semibold' : 'opacity-70'
                            }`}
                          >
                            {isAr ? outfit.descAr : outfit.descEn}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {selectedMeta && (
                  <button
                    type="button"
                    onClick={() => onApplyOutfitToAll(currentOutfitId)}
                    className="w-full min-h-[38px] rounded-lg border border-amber-300/50 bg-amber-400/15 hover:bg-amber-400/25 text-amber-200 text-[11px] font-bold transition-colors"
                  >
                    {isAr ? 'تطبيق هذا الطقم على الـ 10 شخصيات' : 'Apply This Outfit to All 10'}
                  </button>
                )}
              </div>
            )}

            {activeDrawer === 'workouts' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {WORKOUT_CATALOG.map((w) => {
                    const active = activeWorkout === w.id;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => onStartWorkout(w.id)}
                        className={`min-h-[42px] px-1.5 rounded-lg text-[11px] font-bold border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-amber-400 text-slate-950 border-amber-300'
                            : 'bg-white/5 hover:bg-white/15 border-white/15'
                        }`}
                      >
                        {isAr ? w.labelAr : w.labelEn}
                      </button>
                    );
                  })}
                </div>

                {/* Dynamic Reps & Sets steppers (matches voice control counts) */}
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg bg-black/25 border border-white/10">
                    <span className="text-[10px] font-bold opacity-80 whitespace-nowrap">
                      {isAr ? 'العدات' : 'Reps'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onChangeReps(Math.max(1, workoutReps - 1))}
                        aria-label={isAr ? 'إنقاص العدات' : 'Decrease reps'}
                        className="w-6 h-6 rounded bg-white/10 hover:bg-white/20 flex items-center justify-center"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-5 text-center text-xs font-mono font-extrabold text-amber-300 tabular-nums">
                        {workoutReps}
                      </span>
                      <button
                        type="button"
                        onClick={() => onChangeReps(Math.min(20, workoutReps + 1))}
                        aria-label={isAr ? 'زيادة العدات' : 'Increase reps'}
                        className="w-6 h-6 rounded bg-white/10 hover:bg-white/20 flex items-center justify-center"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg bg-black/25 border border-white/10">
                    <span className="text-[10px] font-bold opacity-80 whitespace-nowrap">
                      {isAr ? 'مجموعات' : 'Sets'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onChangeSets(Math.max(1, workoutSets - 1))}
                        aria-label={isAr ? 'إنقاص المجموعات' : 'Decrease sets'}
                        className="w-6 h-6 rounded bg-white/10 hover:bg-white/20 flex items-center justify-center"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-4 text-center text-xs font-mono font-extrabold text-amber-300 tabular-nums">
                        {workoutSets}
                      </span>
                      <button
                        type="button"
                        onClick={() => onChangeSets(Math.min(5, workoutSets + 1))}
                        aria-label={isAr ? 'زيادة المجموعات' : 'Increase sets'}
                        className="w-6 h-6 rounded bg-white/10 hover:bg-white/20 flex items-center justify-center"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>

                {activeWorkout ? (
                  <div className="rounded-xl bg-black/25 border border-white/10 p-2.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="truncate opacity-85">
                        {getWorkoutPhaseLabel(
                          workoutStatus.phaseKey,
                          activeWorkout,
                          workoutStatus.repCount,
                          lang,
                          workoutStatus.targetReps || workoutReps,
                          workoutStatus.currentSet || 1,
                          workoutStatus.targetSets || workoutSets,
                        )}
                      </span>
                      <span className="font-mono tabular-nums font-bold text-amber-300 shrink-0 ms-2">
                        {formatRepProgress(workoutStatus.repCount, workoutStatus.targetReps || workoutReps)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={onToggleWorkoutPlay}
                        className="flex-1 min-h-[38px] rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center gap-1.5 text-xs font-bold"
                      >
                        {workoutPlaying ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {workoutPlaying
                            ? isAr
                              ? 'إيقاف'
                              : 'Pause'
                            : isAr
                              ? 'تشغيل'
                              : 'Play'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={onReplayWorkout}
                        title={isAr ? 'إعادة' : 'Replay'}
                        aria-label={isAr ? 'إعادة' : 'Replay'}
                        className="w-10 h-10 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={onStopWorkout}
                        title={isAr ? 'إنهاء' : 'Stop'}
                        aria-label={isAr ? 'إنهاء' : 'Stop'}
                        className="w-10 h-10 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 flex items-center justify-center"
                      >
                        <Square className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-1 pt-0.5">
                      <button
                        type="button"
                        onClick={onToggleFollowCam}
                        className={`px-2.5 min-h-[32px] rounded-lg text-[10.5px] font-bold border ${
                          workoutFollowCam
                            ? 'bg-amber-400/20 border-amber-300/60 text-amber-200'
                            : 'bg-white/5 border-white/15 opacity-75'
                        }`}
                      >
                        {isAr ? 'تتبع الكاميرا' : 'Follow Cam'}
                      </button>

                      <div className="flex items-center gap-1">
                        {SPEED_OPTIONS.map((sp) => (
                          <button
                            key={sp}
                            type="button"
                            onClick={() => onChangeSpeed(sp)}
                            className={`px-2 min-h-[32px] rounded-lg text-[10.5px] font-mono font-bold ${
                              Math.abs(workoutSpeed - sp) < 0.05
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-white/10 hover:bg-white/20'
                            }`}
                          >
                            {sp}x
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] opacity-70 text-center py-2">
                    {isAr
                      ? 'اختر تمريناً أعلاه لتبدأ الحركة فوراً.'
                      : 'Choose a workout above to begin.'}
                  </p>
                )}
              </div>
            )}

            {activeDrawer === 'voice' && (
              <VoiceCommandDrawer lang={lang} onExecuteCommand={onExecuteVoiceCommand} />
            )}

            {activeDrawer === 'camera' && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeControlMode('rotate')}
                    className={`flex-1 min-h-[40px] rounded-lg text-xs font-bold border flex items-center justify-center gap-1.5 ${
                      controlMode === 'rotate'
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-white/5 hover:bg-white/15 border-white/15'
                    }`}
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>{isAr ? 'تدوير' : 'Rotate'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeControlMode('pan')}
                    className={`flex-1 min-h-[40px] rounded-lg text-xs font-bold border flex items-center justify-center gap-1.5 ${
                      controlMode === 'pan'
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-white/5 hover:bg-white/15 border-white/15'
                    }`}
                  >
                    <Move className="w-3.5 h-3.5" />
                    <span>{isAr ? 'تحريك' : 'Pan'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onZoom('in')}
                    title={isAr ? 'تقريب' : 'Zoom in'}
                    aria-label={isAr ? 'تقريب' : 'Zoom in'}
                    className="w-10 h-10 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 flex items-center justify-center"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onZoom('out')}
                    title={isAr ? 'إبعاد' : 'Zoom out'}
                    aria-label={isAr ? 'إبعاد' : 'Zoom out'}
                    className="w-10 h-10 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 flex items-center justify-center"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {CAMERA_ANGLES.map((ang) => (
                    <button
                      key={ang.id}
                      type="button"
                      onClick={() => onSelectCameraAngle(ang.id)}
                      className="min-h-[38px] px-1 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 text-[11px] font-semibold whitespace-nowrap truncate"
                    >
                      {isAr ? ang.labelAr : ang.labelEn}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>
      )}
    </>
  );
};
