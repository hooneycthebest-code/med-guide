'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CalendarCheck,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  CloudUpload,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileUp,
  Info,
  LogOut,
  Pill,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useMedStorage } from '@/hooks/useMedStorage';
import {
  IntakeTiming,
  MedicationItem,
  Prescription,
} from '@/types/medication';
import {
  addDaysToDateString,
  calculatePrescriptionStatus,
  formatKoreanDate,
  getTodayDateString,
  MEAL_RELATION_META,
  TIMING_META,
} from '@/lib/dateCalc';
import AuthScreen from '@/components/AuthScreen';
import MedicationDetailModal from '@/components/MedicationDetailModal';
import PillVisual from '@/components/PillVisual';
import PrescriptionEditorModal from '@/components/PrescriptionEditorModal';

const TIMING_ORDER: IntakeTiming[] = ['morning', 'lunch', 'dinner', 'bedtime'];

const PROFILE_COLOR_CLASSES: Record<
  string,
  { activeBg: string; dot: string; border: string }
> = {
  emerald: {
    activeBg: 'bg-emerald-600 text-white border-emerald-400',
    dot: 'bg-emerald-400',
    border: 'border-emerald-500/40',
  },
  violet: {
    activeBg: 'bg-violet-600 text-white border-violet-400',
    dot: 'bg-violet-400',
    border: 'border-violet-500/40',
  },
  amber: {
    activeBg: 'bg-amber-600 text-white border-amber-400',
    dot: 'bg-amber-400',
    border: 'border-amber-500/40',
  },
  blue: {
    activeBg: 'bg-sky-600 text-white border-sky-400',
    dot: 'bg-sky-400',
    border: 'border-sky-500/40',
  },
  rose: {
    activeBg: 'bg-rose-600 text-white border-rose-400',
    dot: 'bg-rose-400',
    border: 'border-rose-500/40',
  },
};

function formatCompactKoreanDate(dateStr: string): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3) return dateStr;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  return `${parts[1]}월 ${parts[2]}일 (${weekdays[dt.getDay()]})`;
}

export default function MedGuideHomePage() {
  const {
    user,
    authReady,
    store,
    isLoaded,
    isSyncing,
    syncError,
    clearSyncError,
    hasLegacyLocalData,
    migrateLegacyLocalData,
    dismissLegacyLocalData,
    signOut,
    setActiveProfile,
    addProfile,
    deleteProfile,
    upsertPrescription,
    deletePrescription,
    togglePrescriptionComplete,
    togglePrescriptionHidden,
    renewPrescriptionToday,
    toggleIntakeCheck,
    isIntakeChecked,
    resetToSampleData,
    clearIntakeLogsPermanently,
    clearAllDataPermanently,
    importStoreData,
  } = useMedStorage();

  const isSampleDataEnabled =
    process.env.NEXT_PUBLIC_ENABLE_SAMPLE_DATA === 'true';
  const [authErrorFromUrl, setAuthErrorFromUrl] = useState<string | null>(null);
  const [privacyMode, setPrivacyMode] = useState<boolean>(false);
  const [dangerModal, setDangerModal] = useState<'all' | 'logs' | null>(null);
  const [dangerChecked, setDangerChecked] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get('auth_error');
    if (err) {
      setAuthErrorFromUrl(err);
      window.history.replaceState({}, '', window.location.pathname);
    }
    try {
      setPrivacyMode(
        window.localStorage.getItem('med_guide_privacy_mode_v1') === 'true'
      );
    } catch {
      // ignore
    }
  }, []);

  const togglePrivacyMode = () => {
    setPrivacyMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('med_guide_privacy_mode_v1', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const todayStr = getTodayDateString();
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [activeTab, setActiveTab] = useState<'today' | 'prescriptions' | 'manage'>('today');
  const [timingFilter, setTimingFilter] = useState<'all' | IntakeTiming>('all');
  const [rxFilter, setRxFilter] = useState<'active' | 'completed' | 'hidden'>('active');

  // 시트 / 모달 상태
  const [showProfileSheet, setShowProfileSheet] = useState(false);
  const [showAddActionSheet, setShowAddActionSheet] = useState(false);
  const [editorModalState, setEditorModalState] = useState<{
    open: boolean;
    mode: 'manual' | 'scan';
    prescription?: Prescription | null;
  }>({ open: false, mode: 'manual', prescription: null });

  const [detailModalData, setDetailModalData] = useState<{
    medication: MedicationItem;
    prescription: Prescription;
  } | null>(null);

  const [showAddProfileModal, setShowAddProfileModal] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileRelation, setNewProfileRelation] = useState('');
  const [newProfileColor, setNewProfileColor] = useState('emerald');

  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const dateInputRef = useRef<HTMLInputElement | null>(null);

  const activeProfile = useMemo(() => {
    if (!store) return null;
    return (
      store.profiles.find((p) => p.id === store.activeProfileId) ||
      store.profiles[0] ||
      null
    );
  }, [store]);

  const profilePrescriptions = useMemo(() => {
    if (!store || !activeProfile) return [];
    return store.prescriptions.filter((rx) => rx.profileId === activeProfile.id);
  }, [store, activeProfile]);

  const activePrescriptions = useMemo(() => {
    return profilePrescriptions.filter(
      (rx) => rx.status === 'active' && !rx.isHidden
    );
  }, [profilePrescriptions]);

  const prescriptionsWithStatus = useMemo(() => {
    return profilePrescriptions
      .map((rx) => ({
        prescription: rx,
        status: calculatePrescriptionStatus(rx, todayStr),
      }))
      .sort((a, b) => {
        if (a.prescription.status !== b.prescription.status) {
          return a.prescription.status === 'active' ? -1 : 1;
        }
        return a.status.daysUntilVisit - b.status.daysUntilVisit;
      });
  }, [profilePrescriptions, todayStr]);

  const activeRxWithStatus = useMemo(
    () =>
      prescriptionsWithStatus.filter(
        (x) => x.prescription.status === 'active' && !x.prescription.isHidden
      ),
    [prescriptionsWithStatus]
  );

  const completedRxWithStatus = useMemo(
    () =>
      prescriptionsWithStatus.filter(
        (x) => x.prescription.status === 'completed' && !x.prescription.isHidden
      ),
    [prescriptionsWithStatus]
  );

  const hiddenRxWithStatus = useMemo(
    () => prescriptionsWithStatus.filter((x) => Boolean(x.prescription.isHidden)),
    [prescriptionsWithStatus]
  );

  const refillAlerts = useMemo(() => {
    return activeRxWithStatus.filter(
      (item) =>
        item.status.urgency === 'urgent' ||
        item.status.urgency === 'soon' ||
        item.status.urgency === 'expired'
    );
  }, [activeRxWithStatus]);

  const nearestVisit = activeRxWithStatus[0] || null;

  const scheduleByTiming = useMemo(() => {
    const map: Record<
      IntakeTiming,
      Array<{ medication: MedicationItem; prescription: Prescription }>
    > = {
      morning: [],
      lunch: [],
      dinner: [],
      bedtime: [],
    };

    for (const rx of activePrescriptions) {
      for (const med of rx.medications) {
        for (const t of med.timings) {
          if (map[t]) {
            map[t].push({ medication: med, prescription: rx });
          }
        }
      }
    }
    return map;
  }, [activePrescriptions]);

  const dailyProgress = useMemo(() => {
    let totalCount = 0;
    let checkedCount = 0;
    for (const t of TIMING_ORDER) {
      for (const item of scheduleByTiming[t]) {
        totalCount += 1;
        if (
          isIntakeChecked(
            selectedDate,
            item.prescription.id,
            item.medication.id,
            t
          )
        ) {
          checkedCount += 1;
        }
      }
    }
    const percent =
      totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;
    return { totalCount, checkedCount, percent };
  }, [scheduleByTiming, selectedDate, isIntakeChecked]);

  const visibleTimings = useMemo(() => {
    if (timingFilter !== 'all') return [timingFilter];
    return TIMING_ORDER.filter((t) => scheduleByTiming[t].length > 0);
  }, [timingFilter, scheduleByTiming]);

  const handleExportBackup = () => {
    if (!store) return;
    const blob = new Blob([JSON.stringify(store, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `med-guide-backup-${todayStr}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        await importStoreData(parsed);
        alert('백업 데이터를 Supabase 계정에 성공적으로 복원했습니다.');
      } catch (err: unknown) {
        alert(
          err instanceof Error
            ? err.message
            : '백업 파일을 읽는 중 오류가 발생했습니다.'
        );
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfileName.trim()) return;
    await addProfile(newProfileName, newProfileRelation, newProfileColor);
    setNewProfileName('');
    setNewProfileRelation('');
    setShowAddProfileModal(false);
  };

  const openEditor = (mode: 'manual' | 'scan', prescription: Prescription | null = null) => {
    setShowAddActionSheet(false);
    setEditorModalState({ open: true, mode, prescription });
  };

  if (!authReady) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-slate-300">
        <div className="flex items-center gap-3 text-sm">
          <RefreshCw className="h-5 w-5 animate-spin text-emerald-400" />
          <span>로그인 상태 확인 중...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen initialError={authErrorFromUrl || syncError} />;
  }

  if (!isLoaded || !store || !activeProfile) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-slate-300">
        <div className="flex items-center gap-3 text-sm">
          <RefreshCw className="h-5 w-5 animate-spin text-emerald-400" />
          <span>Supabase 복약 데이터 동기화 중...</span>
        </div>
      </div>
    );
  }

  const activeColor =
    PROFILE_COLOR_CLASSES[activeProfile.color] || PROFILE_COLOR_CLASSES.emerald;

  return (
    <div className="min-h-dvh pb-24">
      {/* 초슬림 상단 헤더 */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-xl items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-600/20">
              <Pill className="h-4 w-4" />
            </div>
            <span className="text-base font-extrabold tracking-tight text-white">
              MedGuide
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePrivacyMode}
              title={privacyMode ? '화면 가림 모드 끄기' : '화면 가림 모드 켜기 (약 이름 숨기기)'}
              aria-label={privacyMode ? '화면 가림 모드 끄기' : '화면 가림 모드 켜기'}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-semibold active:scale-95 transition ${
                privacyMode
                  ? 'border-violet-400/60 bg-violet-600/25 text-violet-200'
                  : 'border-slate-700/80 bg-slate-900 text-slate-300 hover:text-white'
              }`}
            >
              {privacyMode ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>가림 중</span>
                </>
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowProfileSheet(true)}
              className="inline-flex items-center gap-2 rounded-full border border-slate-700/80 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-100 active:scale-95 transition"
            >
              <span className={`h-2 w-2 rounded-full ${activeColor.dot}`} />
              <span className="max-w-[90px] truncate">{activeProfile.name}</span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>
          </div>
        </div>
      </header>

      {/* 메인 콘텐츠 */}
      <main className="mx-auto max-w-xl px-4 pt-4 space-y-4">
        {/* 동기화 오류 배너 */}
        {syncError && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
            <span className="min-w-0 flex-1">{syncError}</span>
            <button
              type="button"
              onClick={clearSyncError}
              className="shrink-0 rounded-lg bg-rose-500/20 px-2 py-1 text-[11px] font-semibold text-rose-200"
            >
              닫기
            </button>
          </div>
        )}

        {/* 기존 로컬 데이터 Supabase 이관 안내 */}
        {hasLegacyLocalData && (
          <div className="rounded-2xl border border-emerald-500/35 bg-emerald-950/30 p-3.5 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <CloudUpload className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div className="text-xs leading-relaxed text-emerald-100">
                이 브라우저에 저장된 기존 복약 기록이 발견되었습니다. 지금
                Supabase 계정으로 옮겨두면 다른 기기에서도 바로 볼 수 있습니다.
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={dismissLegacyLocalData}
                className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-300"
              >
                나중에
              </button>
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => {
                  migrateLegacyLocalData()
                    .then(() => alert('기존 복약 데이터를 Supabase로 옮겼습니다.'))
                    .catch(() => {});
                }}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60"
              >
                {isSyncing ? '옮기는 중...' : '지금 가져오기'}
              </button>
            </div>
          </div>
        )}
        {/* ================= 탭 1: 오늘 복용 ================= */}
        {activeTab === 'today' && (
          <>
            {/* 컴팩트 통합 요약 카드 */}
            <section className="rounded-2xl border border-slate-800/90 bg-slate-900/80 p-4 space-y-3 shadow-lg">
              {/* 날짜 컨트롤 */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedDate(addDaysToDateString(selectedDate, -1))
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition"
                    aria-label="이전 날짜"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => dateInputRef.current?.showPicker?.() || dateInputRef.current?.click()}
                    className="relative inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-bold text-white hover:bg-slate-800 transition"
                  >
                    <Calendar className="h-3.5 w-3.5 text-emerald-400" />
                    <span>{formatCompactKoreanDate(selectedDate)}</span>
                    <input
                      ref={dateInputRef}
                      type="date"
                      value={selectedDate}
                      onChange={(e) => {
                        if (e.target.value) setSelectedDate(e.target.value);
                      }}
                      className="sr-only"
                      aria-label="날짜 선택"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setSelectedDate(addDaysToDateString(selectedDate, 1))
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white transition"
                    aria-label="다음 날짜"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                {selectedDate !== todayStr ? (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayStr)}
                    className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-xs font-semibold text-emerald-300"
                  >
                    오늘
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-emerald-300">
                    {dailyProgress.percent}% 완료
                  </span>
                )}
              </div>

              {/* 복용 진행률 바 */}
              <div>
                <div className="flex items-baseline justify-between text-xs mb-1.5">
                  <span className="text-slate-400">오늘 복용 체크</span>
                  <span className="font-bold text-white">
                    {dailyProgress.checkedCount} / {dailyProgress.totalCount}회
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-300"
                    style={{ width: `${dailyProgress.percent}%` }}
                  />
                </div>
              </div>

              {/* 다음 병원 재방문(재처방) 한 줄 알림 */}
              {nearestVisit && (
                <button
                  type="button"
                  onClick={() => setActiveTab('prescriptions')}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition active:scale-[0.99] ${
                    nearestVisit.status.urgency === 'expired'
                      ? 'border-rose-500/40 bg-rose-950/35 text-rose-200'
                      : nearestVisit.status.urgency === 'urgent' ||
                        nearestVisit.status.urgency === 'soon'
                      ? 'border-amber-500/40 bg-amber-950/35 text-amber-200'
                      : 'border-slate-800 bg-slate-950/60 text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {refillAlerts.length > 0 ? (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                    ) : (
                      <CalendarCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                    )}
                    <div className="min-w-0 truncate text-xs">
                      <span className="font-bold">
                        {nearestVisit.status.urgencyLabel}
                      </span>
                      <span className="mx-1.5 opacity-50">·</span>
                      <span className="opacity-90">
                        {privacyMode
                          ? '병원 재방문 일정'
                          : nearestVisit.prescription.hospitalName ||
                            nearestVisit.prescription.title}
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 opacity-60" />
                </button>
              )}
            </section>

            {/* 시간대 필터 칩 */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              <button
                type="button"
                onClick={() => setTimingFilter('all')}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  timingFilter === 'all'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-900 border border-slate-800 text-slate-400'
                }`}
              >
                전체 {dailyProgress.totalCount}
              </button>

              {TIMING_ORDER.map((t) => {
                const items = scheduleByTiming[t];
                if (items.length === 0) return null;
                const doneCount = items.filter((it) =>
                  isIntakeChecked(
                    selectedDate,
                    it.prescription.id,
                    it.medication.id,
                    t
                  )
                ).length;
                const isAllDone = doneCount === items.length;
                const isSelected = timingFilter === t;

                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTimingFilter(t)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                      isSelected
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-slate-900 border border-slate-800 text-slate-300'
                    }`}
                  >
                    <span>{TIMING_META[t].label}</span>
                    <span
                      className={`text-[11px] ${
                        isSelected
                          ? 'text-emerald-100'
                          : isAllDone
                          ? 'text-emerald-400'
                          : 'text-slate-500'
                      }`}
                    >
                      {doneCount}/{items.length}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 시간대별 약품 리스트 */}
            {dailyProgress.totalCount === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-800 bg-slate-900/40 px-6 py-12 text-center">
                <Pill className="mx-auto h-9 w-9 text-slate-600" />
                <p className="mt-3 text-sm font-bold text-slate-200">
                  복용 중인 처방약이 없습니다
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  아래 <strong className="text-emerald-300">+ 등록</strong> 버튼으로 약봉투를 촬영하거나 직접 등록해 보세요.
                </p>
                <button
                  type="button"
                  onClick={() => openEditor('scan')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white"
                >
                  <Camera className="h-4 w-4" />
                  약봉투 AI 스캔하기
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {visibleTimings.map((timing) => {
                  const tMeta = TIMING_META[timing];
                  const items = scheduleByTiming[timing];
                  const doneCount = items.filter((it) =>
                    isIntakeChecked(
                      selectedDate,
                      it.prescription.id,
                      it.medication.id,
                      timing
                    )
                  ).length;

                  return (
                    <section key={timing} className="space-y-2">
                      <div className="flex items-center justify-between px-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-xs font-bold ${tMeta.badgeClass}`}
                          >
                            {tMeta.label}
                          </span>
                          <span className="text-xs text-slate-400">
                            {tMeta.timeHint}
                          </span>
                        </div>
                        <span
                          className={`text-xs font-semibold ${
                            items.length > 0 && doneCount === items.length
                              ? 'text-emerald-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {doneCount}/{items.length} 완료
                        </span>
                      </div>

                      <div className="space-y-2">
                        {items.map(({ medication, prescription }, itemIdx) => {
                          const checked = isIntakeChecked(
                            selectedDate,
                            prescription.id,
                            medication.id,
                            timing
                          );
                          const mealMeta =
                            MEAL_RELATION_META[medication.mealRelation];

                          return (
                            <div
                              key={`${prescription.id}-${medication.id}-${timing}`}
                              className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 transition ${
                                checked
                                  ? 'border-emerald-500/35 bg-emerald-950/20'
                                  : 'border-slate-800/90 bg-slate-900/85'
                              }`}
                            >
                              {/* 약품 정보 (탭하면 상세 팝업: 모양·색상·효능·피해야 할 조건) */}
                              <button
                                type="button"
                                onClick={() =>
                                  setDetailModalData({
                                    medication,
                                    prescription,
                                  })
                                }
                                className="flex min-w-0 flex-1 items-center gap-3 text-left"
                              >
                                <PillVisual
                                  shape={medication.pillShape}
                                  color={medication.pillColor}
                                  imprint={privacyMode ? undefined : medication.pillImprint}
                                  size="sm"
                                />
                                <div className="min-w-0 flex-1">
                                  <div
                                    className={`truncate text-[15px] font-bold ${
                                      checked
                                        ? 'line-through text-slate-400'
                                        : 'text-white'
                                    }`}
                                  >
                                    {privacyMode
                                      ? `복용 약품 #${itemIdx + 1}`
                                      : medication.name}
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                                    <span
                                      className={`rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${mealMeta.badgeClass}`}
                                    >
                                      {mealMeta.label}
                                    </span>
                                    <span className="text-slate-300 font-medium">
                                      1회 {medication.dosage}
                                    </span>
                                    {!privacyMode && medication.category && (
                                      <span className="truncate text-slate-400">
                                        · {medication.category}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </button>

                              {/* 큼직한 원터치 복용 체크 버튼 */}
                              <button
                                type="button"
                                onClick={() =>
                                  toggleIntakeCheck(
                                    selectedDate,
                                    prescription.id,
                                    medication.id,
                                    timing
                                  )
                                }
                                aria-label={
                                  checked
                                    ? `${medication.name} 복용 완료 취소`
                                    : `${medication.name} 복용 완료 체크`
                                }
                                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition active:scale-90 ${
                                  checked
                                    ? 'border-emerald-500 bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/25'
                                    : 'border-slate-700 bg-slate-800/90 text-slate-400 hover:border-emerald-500/50 hover:text-emerald-300'
                                }`}
                              >
                                <CheckCircle2 className="h-5 w-5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}

                <p className="pt-1 text-center text-[11px] text-slate-500">
                  약품을 누르면 모양·색상, 효능, 피해야 할 조건을 팝업으로 확인할 수 있습니다
                </p>
              </div>
            )}
          </>
        )}

        {/* ================= 탭 2: 재처방 · 처방전 ================= */}
        {activeTab === 'prescriptions' && (
          <>
            {/* 활성 / 완료 / 숨김 필터 */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900/90 p-1">
                <button
                  type="button"
                  onClick={() => setRxFilter('active')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    rxFilter === 'active'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400'
                  }`}
                >
                  복용 중 ({activeRxWithStatus.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRxFilter('completed')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    rxFilter === 'completed'
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400'
                  }`}
                >
                  완료 ({completedRxWithStatus.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRxFilter('hidden')}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    rxFilter === 'hidden'
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-400'
                  }`}
                >
                  <EyeOff className="h-3 w-3" />
                  숨김 ({hiddenRxWithStatus.length})
                </button>
              </div>

              {refillAlerts.length > 0 && rxFilter === 'active' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/35 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                  <AlertTriangle className="h-3 w-3" />
                  방문 임박 {refillAlerts.length}건
                </span>
              )}
            </div>

            {rxFilter === 'hidden' && (
              <div className="rounded-xl border border-violet-500/30 bg-violet-950/25 px-3.5 py-2.5 text-xs text-violet-200 leading-relaxed">
                숨김 처리된 처방은 <strong>오늘 복용</strong>과 일반 목록에서
                감춰집니다. 아래에서 <strong>숨김 해제</strong>를 누르면 다시
                복원됩니다.
              </div>
            )}

            {(() => {
              const list =
                rxFilter === 'active'
                  ? activeRxWithStatus
                  : rxFilter === 'completed'
                  ? completedRxWithStatus
                  : hiddenRxWithStatus;

              if (list.length === 0) {
                return (
                  <div className="rounded-3xl border border-dashed border-slate-800 bg-slate-900/40 px-6 py-12 text-center">
                    <CalendarCheck className="mx-auto h-9 w-9 text-slate-600" />
                    <p className="mt-3 text-sm font-bold text-slate-200">
                      {rxFilter === 'active'
                        ? '진행 중인 처방이 없습니다'
                        : rxFilter === 'completed'
                        ? '완료된 처방 기록이 없습니다'
                        : '숨김 처리된 처방이 없습니다'}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {rxFilter === 'active'
                        ? '하단의 + 등록 버튼으로 처방전을 추가해 보세요.'
                        : rxFilter === 'completed'
                        ? '복용을 마친 처방전은 완료 처리해 보관할 수 있습니다.'
                        : '남에게 보이고 싶지 않은 처방은 카드의 숨김 버튼으로 감출 수 있습니다.'}
                    </p>
                  </div>
                );
              }

              return (
                <div className="space-y-3.5">
                  {list.map(({ prescription, status }) => {
                    const badgeStyle =
                      status.urgency === 'expired'
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                        : status.urgency === 'urgent' ||
                          status.urgency === 'soon'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        : status.urgency === 'completed'
                        ? 'bg-slate-700/50 text-slate-400 border-slate-600'
                        : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';

                    const barColor =
                      status.urgency === 'expired'
                        ? 'bg-rose-500'
                        : status.urgency === 'urgent' ||
                          status.urgency === 'soon'
                        ? 'bg-amber-400'
                        : 'bg-emerald-500';

                    return (
                      <article
                        key={prescription.id}
                        className="rounded-2xl border border-slate-800/90 bg-slate-900/80 p-4 space-y-3.5 shadow-md"
                      >
                        {/* 카드 헤더 */}
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badgeStyle}`}
                            >
                              {(status.urgency === 'urgent' ||
                                status.urgency === 'soon' ||
                                status.urgency === 'expired') && (
                                <AlertTriangle className="h-3 w-3" />
                              )}
                              {status.urgencyLabel}
                            </span>

                            {prescription.hospitalName && (
                              <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                                <Building2 className="h-3.5 w-3.5" />
                                {privacyMode ? '병원 비공개' : prescription.hospitalName}
                              </span>
                            )}
                          </div>

                          <h3 className="text-base font-bold text-white leading-snug">
                            {privacyMode ? '비공개 처방전' : prescription.title}
                          </h3>

                          {!privacyMode && prescription.memo && (
                            <p className="flex items-start gap-1.5 text-xs text-amber-200/90">
                              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                              <span>{prescription.memo}</span>
                            </p>
                          )}
                        </div>

                        {/* 처방일 · 재방문일 2열 요약 + 진행 바 */}
                        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2.5">
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <div className="text-[11px] text-slate-400">
                                처방일 ({prescription.totalDays}일분)
                              </div>
                              <div className="mt-0.5 text-sm font-bold text-slate-100">
                                {formatKoreanDate(
                                  prescription.prescribedDate,
                                  false
                                )}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-[11px] text-slate-400">
                                다시 갈 날 (재처방)
                              </div>
                              <div className="mt-0.5 text-sm font-extrabold text-emerald-300">
                                {formatCompactKoreanDate(
                                  status.recommendedVisitDate
                                )}
                              </div>
                            </div>
                          </div>

                          <div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                              <div
                                className={`h-full rounded-full transition-all ${barColor}`}
                                style={{ width: `${status.progressPercent}%` }}
                              />
                            </div>
                            <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                              <span>{status.elapsedDays}일차 복용 중</span>
                              <span>진행률 {status.progressPercent}%</span>
                            </div>
                          </div>
                        </div>

                        {/* 처방 약품 간결 목록 (탭하면 상세 팝업) */}
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold text-slate-400">
                            처방약 {prescription.medications.length}종 (눌러서 모양·효능·피해야 할 조건 팝업 보기)
                          </div>
                          <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800/80 bg-slate-950/40 overflow-hidden">
                            {prescription.medications.map((med, medIdx) => (
                              <button
                                key={med.id}
                                type="button"
                                onClick={() =>
                                  setDetailModalData({
                                    medication: med,
                                    prescription,
                                  })
                                }
                                className="flex w-full items-center justify-between gap-2.5 px-3 py-2.5 text-left hover:bg-slate-800/50 active:bg-slate-800 transition"
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <PillVisual
                                    shape={med.pillShape}
                                    color={med.pillColor}
                                    imprint={privacyMode ? undefined : med.pillImprint}
                                    size="sm"
                                  />
                                  <div className="min-w-0">
                                    <div className="truncate text-sm font-semibold text-white">
                                      {privacyMode ? `처방약 #${medIdx + 1}` : med.name}
                                    </div>
                                    <div className="mt-0.5 truncate text-[11px] text-slate-400">
                                      {!privacyMode && med.category ? `${med.category} · ` : ''}
                                      {med.timings
                                        .map((t) => TIMING_META[t].label)
                                        .join('/')}
                                      {' · '}
                                      {MEAL_RELATION_META[med.mealRelation].label}
                                    </div>
                                  </div>
                                </div>
                                <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* 하단 컴팩트 액션 */}
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {prescription.status === 'active' && !prescription.isHidden && (
                            <button
                              type="button"
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `오늘(${formatKoreanDate(todayStr)}) 재처방을 받으셨나요?\n처방일을 오늘로 갱신하고 ${prescription.totalDays}일 뒤로 다음 방문일을 계산합니다.`
                                  )
                                ) {
                                  renewPrescriptionToday(prescription.id);
                                }
                              }}
                              className="flex-1 min-w-[125px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600/20 border border-emerald-500/40 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-600/30 transition"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              오늘 재처방 갱신
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => togglePrescriptionHidden(prescription.id)}
                            className={`inline-flex items-center justify-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                              prescription.isHidden
                                ? 'flex-1 border-violet-500/40 bg-violet-600/20 text-violet-200 hover:bg-violet-600/30'
                                : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            {prescription.isHidden ? (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                숨김 해제
                              </>
                            ) : (
                              <>
                                <EyeOff className="h-3.5 w-3.5" />
                                숨김
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditor('manual', prescription)}
                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            수정
                          </button>

                          {!prescription.isHidden && (
                            <button
                              type="button"
                              onClick={() =>
                                togglePrescriptionComplete(prescription.id)
                              }
                              className="rounded-xl border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700 transition"
                            >
                              {prescription.status === 'active' ? '완료' : '복원'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `'${prescription.title}' 처방 기록을 DB에서 영구 삭제하시겠습니까?`
                                )
                              ) {
                                deletePrescription(prescription.id);
                              }
                            }}
                            className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2 text-rose-300 hover:bg-rose-500/20 transition"
                            aria-label="처방 삭제"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              );
            })()}
          </>
        )}

        {/* ================= 탭 3: 관리 (계정 · 프로필 · 백업 · 초기화) ================= */}
        {activeTab === 'manage' && (
          <div className="space-y-4">
            {/* 계정 및 클라우드 동기화 */}
            <section className="rounded-2xl border border-slate-800/90 bg-slate-900/80 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
                    <Cloud className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-white">
                      {user.email || '로그인된 계정'}
                    </div>
                    <div className="text-[11px] text-emerald-300">
                      {isSyncing ? 'Supabase 동기화 중...' : 'Supabase 클라우드 실시간 동기화 중'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('로그아웃하시겠습니까?')) {
                      signOut();
                    }
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  로그아웃
                </button>
              </div>
            </section>

            {/* 가족 프로필 관리 */}
            <section className="rounded-2xl border border-slate-800/90 bg-slate-900/80 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                  <Users className="h-4 w-4 text-emerald-400" />
                  가족 복약 프로필
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAddProfileModal(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/20 border border-emerald-500/40 px-2.5 py-1 text-xs font-bold text-emerald-300"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  가족 추가
                </button>
              </div>

              <div className="space-y-2">
                {store.profiles.map((prof) => {
                  const isSelected = prof.id === activeProfile.id;
                  const theme =
                    PROFILE_COLOR_CLASSES[prof.color] ||
                    PROFILE_COLOR_CLASSES.emerald;
                  const rxCount = store.prescriptions.filter(
                    (r) => r.profileId === prof.id && r.status === 'active'
                  ).length;

                  return (
                    <div
                      key={prof.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 transition ${
                        isSelected
                          ? 'border-emerald-500/50 bg-emerald-950/25'
                          : 'border-slate-800 bg-slate-950/50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveProfile(prof.id)}
                        className="flex flex-1 items-center gap-2.5 text-left"
                      >
                        <span className={`h-3 w-3 rounded-full ${theme.dot}`} />
                        <div>
                          <div className="text-sm font-bold text-white flex items-center gap-1.5">
                            <span>{prof.name}</span>
                            {prof.relation && (
                              <span className="text-[11px] font-normal text-slate-400">
                                ({prof.relation})
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            복용 중인 처방 {rxCount}건
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-2">
                        {isSelected && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                            <Check className="h-3 w-3" />
                            사용 중
                          </span>
                        )}
                        {store.profiles.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `'${prof.name}' 프로필과 등록된 처방 기록을 삭제하시겠습니까?`
                                )
                              ) {
                                deleteProfile(prof.id);
                              }
                            }}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300 transition"
                            aria-label={`${prof.name} 삭제`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 백업 및 데이터 관리 */}
            <section className="rounded-2xl border border-slate-800/90 bg-slate-900/80 p-4 space-y-2.5">
              <h2 className="text-sm font-bold text-white mb-1">
                데이터 백업 및 초기화
              </h2>

              <input
                ref={backupInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportBackup}
                className="hidden"
              />

              <button
                type="button"
                onClick={handleExportBackup}
                className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-left hover:bg-slate-800/60 transition"
              >
                <div className="flex items-center gap-3">
                  <Download className="h-4 w-4 text-emerald-400" />
                  <div>
                    <div className="text-sm font-semibold text-white">
                      데이터 JSON 백업 저장
                    </div>
                    <div className="text-[11px] text-slate-400">
                      현재 기기에 저장된 처방·복용 기록 내보내기
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-500" />
              </button>

              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-left hover:bg-slate-800/60 transition"
              >
                <div className="flex items-center gap-3">
                  <FileUp className="h-4 w-4 text-sky-400" />
                  <div>
                    <div className="text-sm font-semibold text-white">
                      백업 파일에서 복원
                    </div>
                    <div className="text-[11px] text-slate-400">
                      저장해 둔 JSON 백업 파일 불러오기
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-500" />
              </button>

              {isSampleDataEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    if (
                      window.confirm(
                        '현재 계정의 데이터를 테스트용 샘플 데이터로 덮어쓰시겠습니까?'
                      )
                    ) {
                      resetToSampleData().catch(() => {});
                    }
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-left hover:bg-slate-800/60 transition"
                >
                  <div className="flex items-center gap-3">
                    <RotateCcw className="h-4 w-4 text-amber-400" />
                    <div>
                      <div className="text-sm font-semibold text-white">
                        샘플 데이터 불러오기
                      </div>
                      <div className="text-[11px] text-slate-400">
                        테스트용 기본 처방 데이터로 채우기
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-500" />
                </button>
              )}
            </section>

            {/* 프라이버시 및 영구 삭제 */}
            <section className="rounded-2xl border border-rose-500/25 bg-slate-900/80 p-4 space-y-2.5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-rose-200 mb-1">
                <ShieldAlert className="h-4 w-4 text-rose-400" />
                프라이버시 및 기록 영구 삭제
              </h2>

              <button
                type="button"
                onClick={togglePrivacyMode}
                className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-left hover:bg-slate-800/60 transition"
              >
                <div className="flex items-center gap-3">
                  {privacyMode ? (
                    <EyeOff className="h-4 w-4 text-violet-400" />
                  ) : (
                    <Eye className="h-4 w-4 text-slate-400" />
                  )}
                  <div>
                    <div className="text-sm font-semibold text-white">
                      화면 가림 모드 ({privacyMode ? '켜짐' : '꺼짐'})
                    </div>
                    <div className="text-[11px] text-slate-400">
                      약품명·병원명·효능을 즉시 가려 주변 시선 차단
                    </div>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    privacyMode
                      ? 'bg-violet-500/25 text-violet-200'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {privacyMode ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDangerChecked(false);
                  setDangerModal('logs');
                }}
                className="flex w-full items-center justify-between rounded-xl border border-amber-500/25 bg-amber-950/15 px-4 py-3 text-left hover:bg-amber-950/30 transition"
              >
                <div className="flex items-center gap-3">
                  <Trash2 className="h-4 w-4 text-amber-400" />
                  <div>
                    <div className="text-sm font-semibold text-amber-200">
                      복용 체크 기록만 영구 삭제
                    </div>
                    <div className="text-[11px] text-amber-300/70">
                      처방전은 유지하고 일별 복용 체크 이력만 DB에서 삭제
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-amber-400/60" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setDangerChecked(false);
                  setDangerModal('all');
                }}
                className="flex w-full items-center justify-between rounded-xl border border-rose-500/35 bg-rose-950/25 px-4 py-3 text-left hover:bg-rose-950/40 transition"
              >
                <div className="flex items-center gap-3">
                  <Trash2 className="h-4 w-4 text-rose-400" />
                  <div>
                    <div className="text-sm font-bold text-rose-200">
                      모든 복약 기록 영구 삭제 (완전 초기화)
                    </div>
                    <div className="text-[11px] text-rose-300/80">
                      모든 처방·약품·복용 기록을 Supabase DB에서 영구 삭제
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-rose-400/70" />
              </button>
            </section>

            <p className="px-2 text-center text-[11px] leading-relaxed text-slate-500">
              복약 기록은 Supabase 클라우드에 RLS 보안으로 안전하게 저장되며,
              같은 계정으로 로그인한 PC와 스마트폰에서 자동 동기화됩니다.
            </p>
          </div>
        )}
      </main>

      {/* ================= 하단 고정 내비게이션 바 ================= */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-800/90 bg-slate-950/95 backdrop-blur-md pb-safe">
        <div className="mx-auto grid max-w-xl grid-cols-4 items-center px-2 pt-1.5 pb-1">
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 transition ${
              activeTab === 'today' ? 'text-emerald-400' : 'text-slate-400'
            }`}
          >
            <Clock className="h-5 w-5" />
            <span className="text-[11px] font-bold">오늘 복용</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('prescriptions')}
            className={`relative flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 transition ${
              activeTab === 'prescriptions'
                ? 'text-emerald-400'
                : 'text-slate-400'
            }`}
          >
            <div className="relative">
              <CalendarCheck className="h-5 w-5" />
              {refillAlerts.length > 0 && (
                <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-extrabold text-slate-950">
                  {refillAlerts.length}
                </span>
              )}
            </div>
            <span className="text-[11px] font-bold">재처방·처방전</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAddActionSheet(true)}
            className="flex flex-col items-center justify-center gap-1 py-1 transition active:scale-95"
          >
            <span className="flex h-9 w-12 items-center justify-center rounded-2xl bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/30">
              <Plus className="h-5 w-5 stroke-[2.5]" />
            </span>
            <span className="text-[11px] font-bold text-emerald-300">등록</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('manage')}
            className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 transition ${
              activeTab === 'manage' ? 'text-emerald-400' : 'text-slate-400'
            }`}
          >
            <SlidersHorizontal className="h-5 w-5" />
            <span className="text-[11px] font-bold">관리</span>
          </button>
        </div>
      </nav>

      {/* ================= 등록 방식 선택 바텀시트 ================= */}
      {showAddActionSheet && (
        <div
          onClick={() => setShowAddActionSheet(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-700/80 bg-slate-900 p-5 pb-safe space-y-3 shadow-2xl"
          >
            <div className="mx-auto mb-1 h-1 w-10 rounded-full bg-slate-700 sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">새 처방 등록</h3>
              <button
                type="button"
                onClick={() => setShowAddActionSheet(false)}
                className="rounded-full bg-slate-800 p-1.5 text-slate-400"
                aria-label="닫기"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => openEditor('scan')}
              className="flex w-full items-center gap-3.5 rounded-2xl border border-emerald-500/40 bg-emerald-600/15 p-4 text-left active:scale-[0.99] transition"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
                <Camera className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-white">
                  약봉투 · 처방전 사진 AI 스캔
                </div>
                <div className="mt-0.5 text-xs text-emerald-200/80">
                  사진만 찍으면 약품명·효능·재처방 날짜 자동 입력
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => openEditor('manual')}
              className="flex w-full items-center gap-3.5 rounded-2xl border border-slate-700 bg-slate-800/70 p-4 text-left active:scale-[0.99] transition"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-700 text-slate-200">
                <Edit3 className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-white">
                  직접 입력하기
                </div>
                <div className="mt-0.5 text-xs text-slate-400">
                  약 이름만 적어도 AI 효능 자동 채우기 지원
                </div>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* ================= 프로필 빠른 전환 바텀시트 ================= */}
      {showProfileSheet && (
        <div
          onClick={() => setShowProfileSheet(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-700/80 bg-slate-900 p-5 pb-safe space-y-3 shadow-2xl"
          >
            <div className="mx-auto mb-1 h-1 w-10 rounded-full bg-slate-700 sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">복약 프로필 선택</h3>
              <button
                type="button"
                onClick={() => setShowProfileSheet(false)}
                className="rounded-full bg-slate-800 p-1.5 text-slate-400"
                aria-label="닫기"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              {store.profiles.map((prof) => {
                const isSelected = prof.id === activeProfile.id;
                const theme =
                  PROFILE_COLOR_CLASSES[prof.color] ||
                  PROFILE_COLOR_CLASSES.emerald;
                const rxCount = store.prescriptions.filter(
                  (r) => r.profileId === prof.id && r.status === 'active'
                ).length;

                return (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => {
                      setActiveProfile(prof.id);
                      setShowProfileSheet(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition ${
                      isSelected
                        ? 'border-emerald-500/60 bg-emerald-950/30'
                        : 'border-slate-800 bg-slate-950/60'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className={`h-3 w-3 rounded-full ${theme.dot}`} />
                      <div>
                        <div className="text-sm font-bold text-white">
                          {prof.name}
                          {prof.relation && (
                            <span className="ml-1.5 text-xs font-normal text-slate-400">
                              {prof.relation}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          복용 중 {rxCount}건
                        </div>
                      </div>
                    </div>
                    {isSelected && <Check className="h-4 w-4 text-emerald-400" />}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowProfileSheet(false);
                setShowAddProfileModal(true);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-slate-700 py-3 text-xs font-bold text-emerald-300 hover:border-emerald-500/50 transition"
            >
              <UserPlus className="h-4 w-4" />
              새 가족 프로필 추가
            </button>
          </div>
        </div>
      )}

      {/* 약 상세 복약지도 모달 */}
      {detailModalData && (
        <MedicationDetailModal
          medication={detailModalData.medication}
          prescription={detailModalData.prescription}
          privacyMode={privacyMode}
          onClose={() => setDetailModalData(null)}
        />
      )}

      {/* 영구 삭제 2차 안전 확인 팝업 */}
      {dangerModal && (
        <div
          onClick={() => !isSyncing && setDangerModal(null)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-rose-500/40 bg-slate-900 p-5 pb-safe text-slate-100 shadow-2xl space-y-4"
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-slate-700 sm:hidden" />

            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-500/20 border border-rose-500/40 text-rose-400">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">
                  {dangerModal === 'all'
                    ? '모든 복약 기록을 영구 삭제할까요?'
                    : '복용 체크 기록을 영구 삭제할까요?'}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  {dangerModal === 'all'
                    ? `현재 계정의 프로필 ${store.profiles.length}개, 처방 ${store.prescriptions.length}건, 복용 체크 ${Object.keys(store.intakeChecklist).length}건이 Supabase DB에서 완전히 삭제되며 복구할 수 없습니다.`
                    : `지금까지 기록된 일별 복용 체크 ${Object.keys(store.intakeChecklist).length}건이 Supabase DB에서 영구 삭제됩니다. (등록된 처방전과 약품 목록은 유지됩니다.)`}
                </p>
              </div>
            </div>

            <label className="flex items-start gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-950/25 p-3 text-xs text-rose-100 cursor-pointer">
              <input
                type="checkbox"
                checked={dangerChecked}
                onChange={(e) => setDangerChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-rose-400 accent-rose-500"
              />
              <span className="leading-relaxed">
                DB에서 영구 삭제되며 되돌릴 수 없음을 확인했습니다.
              </span>
            </label>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => setDangerModal(null)}
                className="rounded-xl bg-slate-800 py-3 text-sm font-medium text-slate-300 hover:bg-slate-700 disabled:opacity-50"
              >
                취소
              </button>
              <button
                type="button"
                disabled={!dangerChecked || isSyncing}
                onClick={async () => {
                  try {
                    if (dangerModal === 'all') {
                      await clearAllDataPermanently();
                      setDangerModal(null);
                      setActiveTab('today');
                      alert('모든 복약 기록이 DB에서 영구 삭제되었습니다.');
                    } else {
                      await clearIntakeLogsPermanently();
                      setDangerModal(null);
                      alert('복용 체크 기록이 DB에서 영구 삭제되었습니다.');
                    }
                  } catch {
                    // syncError 배너에 표시됨
                  }
                }}
                className="rounded-xl bg-rose-600 py-3 text-sm font-bold text-white shadow-lg shadow-rose-600/25 hover:bg-rose-500 disabled:opacity-40 transition"
              >
                {isSyncing ? '삭제 중...' : '영구 삭제 실행'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 처방 등록/수정 및 AI 약봉투 스캔 모달 */}
      {editorModalState.open && (
        <PrescriptionEditorModal
          profileId={activeProfile.id}
          initialPrescription={editorModalState.prescription}
          initialMode={editorModalState.mode}
          onSave={(savedRx) => {
            upsertPrescription(savedRx);
            setEditorModalState({
              open: false,
              mode: 'manual',
              prescription: null,
            });
          }}
          onClose={() =>
            setEditorModalState({
              open: false,
              mode: 'manual',
              prescription: null,
            })
          }
        />
      )}

      {/* 가족 프로필 추가 모달 */}
      {showAddProfileModal && (
        <div
          onClick={() => setShowAddProfileModal(false)}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateProfile}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-700 bg-slate-900 p-5 pb-safe text-slate-100 shadow-2xl space-y-4"
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-slate-700 sm:hidden" />
            <h3 className="text-base font-bold text-white">
              새 가족 복약 프로필 추가
            </h3>
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                프로필 이름 *
              </label>
              <input
                type="text"
                required
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder="예: 아버지, 할머니, 첫째 아이"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-base sm:text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                관계 / 메모
              </label>
              <input
                type="text"
                value={newProfileRelation}
                onChange={(e) => setNewProfileRelation(e.target.value)}
                placeholder="예: 부모님, 자녀, 배우자"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-base sm:text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">
                테마 색상
              </label>
              <div className="flex items-center gap-2.5">
                {(['emerald', 'violet', 'amber', 'blue', 'rose'] as const).map(
                  (c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewProfileColor(c)}
                      className={`h-9 w-9 rounded-full border-2 transition ${
                        PROFILE_COLOR_CLASSES[c].dot
                      } ${
                        newProfileColor === c
                          ? 'border-white scale-110'
                          : 'border-transparent opacity-60'
                      }`}
                    />
                  )
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddProfileModal(false)}
                className="rounded-xl bg-slate-800 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-700"
              >
                취소
              </button>
              <button
                type="submit"
                className="rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-500"
              >
                프로필 추가
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
