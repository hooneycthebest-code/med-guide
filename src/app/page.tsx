'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  AlertTriangle,
  Bell,
  Building2,
  Calendar,
  CalendarCheck,
  CalendarPlus,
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
  Heart,
  Info,
  LogOut,
  Pill,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ALL_PROFILES_ID, useMedStorage } from '@/hooks/useMedStorage';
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
  isRefillAlertWithinWindow,
  MEAL_RELATION_META,
  TIMING_META,
} from '@/lib/dateCalc';
import { extractFamilyIdFromEmail } from '@/lib/familyAuth';
import { downloadPrescriptionAlarmIcs } from '@/lib/icsExport';
import AlarmSettingsSection from '@/components/AlarmSettingsSection';
import AuthScreen from '@/components/AuthScreen';
import MedicationCalendar from '@/components/MedicationCalendar';
import MedicationDetailModal from '@/components/MedicationDetailModal';
import PillVisual from '@/components/PillVisual';
import PrescriptionEditorModal from '@/components/PrescriptionEditorModal';

const TIMING_ORDER: IntakeTiming[] = ['morning', 'lunch', 'dinner', 'bedtime'];

const PROFILE_COLOR_CLASSES: Record<
  string,
  { activeBg: string; dot: string; border: string; badge: string }
> = {
  emerald: {
    activeBg: 'bg-emerald-600 text-white border-emerald-400',
    dot: 'bg-emerald-400',
    border: 'border-emerald-500/40',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  violet: {
    activeBg: 'bg-violet-600 text-white border-violet-400',
    dot: 'bg-violet-400',
    border: 'border-violet-500/40',
    badge: 'bg-violet-100 text-violet-800 border-violet-200',
  },
  amber: {
    activeBg: 'bg-amber-600 text-white border-amber-400',
    dot: 'bg-amber-400',
    border: 'border-amber-500/40',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  blue: {
    activeBg: 'bg-sky-600 text-white border-sky-400',
    dot: 'bg-sky-400',
    border: 'border-sky-500/40',
    badge: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  rose: {
    activeBg: 'bg-rose-600 text-white border-rose-400',
    dot: 'bg-rose-400',
    border: 'border-rose-500/40',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
  },
};

function getRecoveryMessage(totalCount: number, percent: number): {
  badge: string;
  text: string;
} {
  if (totalCount === 0) {
    return {
      badge: '건강한 하루',
      text: '지금 복용할 약이 없어요. 오늘도 가볍고 건강한 하루 보내세요 🌿',
    };
  }
  if (percent >= 100) {
    return {
      badge: '오늘 복약 완료',
      text: '오늘 약을 모두 잘 챙기셨어요! 내일은 오늘보다 더 건강해질 거예요 🎉',
    };
  }
  if (percent >= 50) {
    return {
      badge: '회복 중',
      text: '벌써 절반 넘게 챙기셨어요! 조금씩 컨디션이 좋아지고 있어요 💚',
    };
  }
  if (percent > 0) {
    return {
      badge: '좋은 시작',
      text: '첫 걸음을 잘 챙기셨어요! 꾸준히 드시면 훨씬 빨리 회복돼요 ☀️',
    };
  }
  return {
    badge: '빠른 회복 응원',
    text: '오늘도 건강한 하루의 시작! 제때 챙겨 먹으며 얼른 회복해 봐요 🌿',
  };
}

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
    updateProfile,
    deleteProfile,
    upsertPrescription,
    deletePrescription,
    togglePrescriptionComplete,
    togglePrescriptionHidden,
    toggleMedicationHidden,
    renewPrescriptionToday,
    toggleIntakeCheck,
    setIntakeChecksBatch,
    isIntakeChecked,
    resetToSampleData,
    clearIntakeLogsPermanently,
    clearAllDataPermanently,
    importStoreData,
    alarmSettings,
    updateAlarmSettings,
    pushDeviceCount,
    setPushDeviceCount,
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
      setDismissedRealNameHint(
        window.localStorage.getItem('med_guide_realname_hint_dismissed_v1') ===
          'true'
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
  const [activeTab, setActiveTab] = useState<
    'today' | 'calendar' | 'prescriptions' | 'manage'
  >('today');
  const [showAllFamilyRefills, setShowAllFamilyRefills] = useState(false);
  const [timingFilter, setTimingFilter] = useState<'all' | IntakeTiming>('all');
  const [rxFilter, setRxFilter] = useState<'active' | 'completed' | 'hidden'>('active');

  // 시트 / 모달 상태
  const [showProfileSheet, setShowProfileSheet] = useState(false);
  const [showAddActionSheet, setShowAddActionSheet] = useState(false);
  const [editorModalState, setEditorModalState] = useState<{
    open: boolean;
    mode: 'manual' | 'scan';
    prescription?: Prescription | null;
    sessionId: number;
  }>({ open: false, mode: 'manual', prescription: null, sessionId: 0 });

  const [detailModalData, setDetailModalData] = useState<{
    medication: MedicationItem;
    prescription: Prescription;
  } | null>(null);

  const [showAddProfileModal, setShowAddProfileModal] = useState(false);
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileRelation, setNewProfileRelation] = useState('');
  const [newProfileColor, setNewProfileColor] = useState('emerald');
  const [dismissedRealNameHint, setDismissedRealNameHint] = useState(false);

  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const dateInputRef = useRef<HTMLInputElement | null>(null);

  const isAllProfiles = Boolean(
    store &&
      store.profiles.length > 1 &&
      store.activeProfileId === ALL_PROFILES_ID
  );

  const activeProfile = useMemo(() => {
    if (!store || isAllProfiles) return null;
    return (
      store.profiles.find((p) => p.id === store.activeProfileId) ||
      store.profiles[0] ||
      null
    );
  }, [store, isAllProfiles]);

  const profileById = useMemo(() => {
    const map = new Map<string, (NonNullable<typeof store>['profiles'])[number]>();
    if (!store) return map;
    for (const p of store.profiles) map.set(p.id, p);
    return map;
  }, [store]);

  const profilePrescriptions = useMemo(() => {
    if (!store) return [];
    if (isAllProfiles) return store.prescriptions;
    if (!activeProfile) return [];
    return store.prescriptions.filter((rx) => rx.profileId === activeProfile.id);
  }, [store, isAllProfiles, activeProfile]);

  // 가족 전체 보기일 때 가족 전체의 최근/임박 처방예정일 목록 (처방기간 내 또는 경과 7일 이내)
  const familyRefillSchedules = useMemo(() => {
    if (!store || !isAllProfiles) return [];
    return store.prescriptions
      .filter((rx) => rx.status === 'active' && !rx.isHidden)
      .map((rx) => {
        const profile = profileById.get(rx.profileId);
        if (!profile) return null;
        const status = calculatePrescriptionStatus(rx, todayStr);
        if (!isRefillAlertWithinWindow(rx, status, todayStr, 7)) {
          return null;
        }
        return {
          profile,
          prescription: rx,
          status,
        };
      })
      .filter(
        (
          item
        ): item is {
          profile: (typeof store.profiles)[number];
          prescription: Prescription;
          status: ReturnType<typeof calculatePrescriptionStatus>;
        } => Boolean(item)
      )
      .sort((a, b) => a.status.daysUntilVisit - b.status.daysUntilVisit);
  }, [store, isAllProfiles, profileById, todayStr]);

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
        const dateDiff = (b.prescription.prescribedDate || '').localeCompare(
          a.prescription.prescribedDate || ''
        );
        if (dateDiff !== 0) return dateDiff;
        return (b.prescription.createdAt || '').localeCompare(
          a.prescription.createdAt || ''
        );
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

  // 처방은 숨기지 않았지만 개별 약품만 숨김 처리된 항목
  const hiddenMedEntries = useMemo(() => {
    const entries: Array<{
      medication: MedicationItem;
      prescription: Prescription;
    }> = [];
    for (const rx of profilePrescriptions) {
      if (rx.isHidden) continue;
      for (const med of rx.medications) {
        if (med.isHidden) {
          entries.push({ medication: med, prescription: rx });
        }
      }
    }
    return entries;
  }, [profilePrescriptions]);

  const totalHiddenCount = hiddenRxWithStatus.length + hiddenMedEntries.length;

  const activeRecentRefillCandidates = useMemo(() => {
    return activeRxWithStatus.filter((item) =>
      isRefillAlertWithinWindow(item.prescription, item.status, todayStr, 7)
    );
  }, [activeRxWithStatus, todayStr]);

  const refillAlerts = useMemo(() => {
    return activeRecentRefillCandidates.filter(
      (item) =>
        item.status.urgency === 'urgent' ||
        item.status.urgency === 'soon' ||
        item.status.urgency === 'expired'
    );
  }, [activeRecentRefillCandidates]);

  const nearestVisit = useMemo(() => {
    if (activeRecentRefillCandidates.length === 0) return null;
    return [...activeRecentRefillCandidates].sort(
      (a, b) => a.status.daysUntilVisit - b.status.daysUntilVisit
    )[0];
  }, [activeRecentRefillCandidates]);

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
      // 선택한 날짜가 처방의 복약기간(처방일 ~ 마지막 복용일) 밖이면 제외
      if (rx.prescribedDate) {
        const totalDays = Math.max(1, Number(rx.totalDays) || 1);
        const lastIntakeDate = addDaysToDateString(
          rx.prescribedDate,
          totalDays - 1
        );
        if (selectedDate < rx.prescribedDate || selectedDate > lastIntakeDate) {
          continue;
        }
      }

      for (const med of rx.medications) {
        if (med.isHidden) continue;
        for (const t of med.timings) {
          if (map[t]) {
            map[t].push({ medication: med, prescription: rx });
          }
        }
      }
    }
    return map;
  }, [activePrescriptions, selectedDate]);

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
    if (timingFilter !== 'all' && scheduleByTiming[timingFilter].length > 0) {
      return [timingFilter];
    }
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

  const openCreateProfileModal = () => {
    setEditingProfileId(null);
    setNewProfileName('');
    setNewProfileRelation('');
    setNewProfileColor('emerald');
    setShowAddProfileModal(true);
  };

  const openEditProfileModal = (prof: {
    id: string;
    name: string;
    relation: string;
    color: string;
  }) => {
    setEditingProfileId(prof.id);
    setNewProfileName(prof.name === '본인' || prof.name === '나 (본인)' ? '' : prof.name);
    setNewProfileRelation(prof.relation || '');
    setNewProfileColor(prof.color || 'emerald');
    setShowAddProfileModal(true);
  };

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfileName.trim()) return;
    if (editingProfileId) {
      await updateProfile(editingProfileId, {
        name: newProfileName,
        relation: newProfileRelation,
        color: newProfileColor,
      });
    } else {
      await addProfile(newProfileName, newProfileRelation, newProfileColor);
    }
    setEditingProfileId(null);
    setNewProfileName('');
    setNewProfileRelation('');
    setShowAddProfileModal(false);
  };

  const openEditor = (mode: 'manual' | 'scan', prescription: Prescription | null = null) => {
    setShowAddActionSheet(false);
    setEditorModalState((prev) => ({
      open: true,
      mode,
      prescription,
      sessionId: prev.sessionId + 1,
    }));
  };

  if (!authReady) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-slate-600">
        <div className="flex items-center gap-3 text-sm font-medium">
          <RefreshCw className="h-5 w-5 animate-spin text-emerald-500" />
          <span>로그인 상태 확인 중...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen initialError={authErrorFromUrl || syncError} />;
  }

  if (!isLoaded || !store || (!isAllProfiles && !activeProfile)) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-slate-600">
        <div className="flex items-center gap-3 text-sm font-medium">
          <RefreshCw className="h-5 w-5 animate-spin text-emerald-500" />
          <span>복약 데이터를 불러오는 중...</span>
        </div>
      </div>
    );
  }

  const activeColor =
    (activeProfile && PROFILE_COLOR_CLASSES[activeProfile.color]) ||
    PROFILE_COLOR_CLASSES.emerald;
  const recoveryMsg = getRecoveryMessage(
    dailyProgress.totalCount,
    dailyProgress.percent
  );

  return (
    <div className="min-h-dvh pb-24">
      {/* 초슬림 밝은 상단 헤더 */}
      <header className="sticky top-0 z-30 border-b border-emerald-100/90 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-xl items-center justify-between px-4">
          <button
            type="button"
            onClick={() => {
              setActiveTab('today');
              setSelectedDate(todayStr);
              setTimingFilter('all');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-label="MedGuide 오늘 복용 화면으로 이동"
            className="flex items-center gap-2.5 rounded-xl py-1 pr-1.5 text-left transition hover:opacity-85 active:scale-95"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-sm shadow-emerald-500/25">
              <Pill className="h-4 w-4" />
            </div>
            <span className="text-base font-extrabold tracking-tight text-slate-900">
              MedGuide
            </span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveTab('manage');
                setTimeout(() => {
                  document
                    .getElementById('alarm-settings-section')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 80);
              }}
              title="재처방 알람 설정"
              aria-label="재처방 알람 설정으로 이동"
              className="relative inline-flex items-center justify-center rounded-full border border-slate-200 bg-slate-50 p-1.5 text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 active:scale-95 transition"
            >
              <Bell className="h-3.5 w-3.5" />
              {alarmSettings.enabled && (
                <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-500" />
              )}
            </button>

            <button
              type="button"
              onClick={togglePrivacyMode}
              title={privacyMode ? '화면 가림 모드 끄기' : '화면 가림 모드 켜기 (약 이름 숨기기)'}
              aria-label={privacyMode ? '화면 가림 모드 끄기' : '화면 가림 모드 켜기'}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-semibold active:scale-95 transition ${
                privacyMode
                  ? 'border-violet-300 bg-violet-50 text-violet-700'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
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
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold active:scale-95 transition ${
                isAllProfiles
                  ? 'border-emerald-300 bg-emerald-100/80 text-emerald-900 hover:bg-emerald-100'
                  : 'border-emerald-200 bg-emerald-50/70 text-slate-800 hover:bg-emerald-100/70'
              }`}
            >
              {isAllProfiles ? (
                <Users className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              ) : (
                <span className={`h-2 w-2 rounded-full ${activeColor.dot}`} />
              )}
              <span className="max-w-[96px] truncate">
                {isAllProfiles ? '가족 전체' : activeProfile?.name}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
            </button>
          </div>
        </div>
      </header>

      {/* 메인 콘텐츠 */}
      <main className="mx-auto max-w-xl px-4 pt-4 space-y-4">
        {/* 동기화 오류 배너 */}
        {syncError && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
            <span className="min-w-0 flex-1">{syncError}</span>
            <button
              type="button"
              onClick={clearSyncError}
              className="shrink-0 rounded-lg bg-rose-100 px-2 py-1 text-[11px] font-bold text-rose-700"
            >
              닫기
            </button>
          </div>
        )}

        {/* 기본 이름이 '본인'일 때 실명 설정 안내 */}
        {!dismissedRealNameHint &&
          activeProfile &&
          (activeProfile.name === '본인' || activeProfile.name === '나 (본인)') && (
            <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-sky-200 bg-sky-50/90 px-3.5 py-2.5">
              <div className="min-w-0 text-xs leading-relaxed text-sky-900">
                처방전 실명과 자동 매칭되도록{' '}
                <strong className="font-bold text-sky-950">
                  &apos;{activeProfile.name}&apos;
                </strong>{' '}
                프로필을 내 실명으로 바꿔보세요.
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEditProfileModal(activeProfile)}
                  className="rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-sky-500 transition"
                >
                  실명 설정
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDismissedRealNameHint(true);
                    try {
                      window.localStorage.setItem(
                        'med_guide_realname_hint_dismissed_v1',
                        'true'
                      );
                    } catch {
                      // ignore
                    }
                  }}
                  className="rounded-lg p-1 text-sky-500 hover:text-sky-800"
                  aria-label="안내 닫기"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

        {/* 기존 로컬 데이터 Supabase 이관 안내 */}
        {hasLegacyLocalData && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <CloudUpload className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div className="text-xs leading-relaxed text-emerald-900">
                이 브라우저에 저장된 기존 복약 기록이 발견되었습니다. 지금
                Supabase 계정으로 옮겨두면 다른 기기에서도 바로 볼 수 있습니다.
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={dismissLegacyLocalData}
                className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600"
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
            {/* 희망적인 건강 회복 통합 요약 카드 */}
            <section className="rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 via-white to-sky-50/80 p-4 space-y-3 shadow-sm shadow-emerald-900/5">
              {/* 건강 회복 응원 메시지 */}
              <div className="flex items-start gap-2.5 rounded-2xl bg-white/85 border border-emerald-100 px-3 py-2.5">
                <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  {dailyProgress.percent >= 100 ? (
                    <Sparkles className="h-3.5 w-3.5" />
                  ) : (
                    <Heart className="h-3.5 w-3.5 fill-emerald-500 text-emerald-500" />
                  )}
                </div>
                <div className="min-w-0">
                  <span className="inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    {recoveryMsg.badge}
                  </span>
                  <p className="mt-1 text-xs font-medium leading-relaxed text-slate-700">
                    {recoveryMsg.text}
                  </p>
                </div>
              </div>

              {/* 날짜 컨트롤 */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedDate(addDaysToDateString(selectedDate, -1))
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-emerald-100/70 hover:text-slate-900 transition"
                    aria-label="이전 날짜"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => dateInputRef.current?.showPicker?.() || dateInputRef.current?.click()}
                    className="relative inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-extrabold text-slate-900 hover:bg-emerald-100/60 transition"
                  >
                    <Calendar className="h-3.5 w-3.5 text-emerald-600" />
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
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-emerald-100/70 hover:text-slate-900 transition"
                    aria-label="다음 날짜"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                {selectedDate !== todayStr ? (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayStr)}
                    className="rounded-lg bg-emerald-100 border border-emerald-200 px-2.5 py-1 text-xs font-bold text-emerald-800"
                  >
                    오늘
                  </button>
                ) : (
                  <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-extrabold text-emerald-700">
                    {dailyProgress.percent}% 완료
                  </span>
                )}
              </div>

              {/* 복용 진행률 바 */}
              <div>
                <div className="flex items-baseline justify-between text-xs mb-1.5">
                  <span className="font-medium text-slate-500">오늘 복용 체크</span>
                  <span className="font-extrabold text-slate-900">
                    {dailyProgress.checkedCount} / {dailyProgress.totalCount}회
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-emerald-100/80">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-400 to-sky-400 transition-all duration-300"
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
                      ? 'border-rose-200 bg-rose-50 text-rose-800'
                      : nearestVisit.status.urgency === 'urgent' ||
                        nearestVisit.status.urgency === 'soon'
                      ? 'border-amber-200 bg-amber-50 text-amber-900'
                      : 'border-emerald-100 bg-white/90 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {refillAlerts.length > 0 ? (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                    ) : (
                      <CalendarCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                    )}
                    <div className="min-w-0 truncate text-xs">
                      {isAllProfiles && (() => {
                        const owner = profileById.get(nearestVisit.prescription.profileId);
                        return owner ? (
                          <span className="mr-1.5 font-extrabold">[{owner.name}]</span>
                        ) : null;
                      })()}
                      <span className="font-bold">
                        {nearestVisit.status.urgencyLabel}
                      </span>
                      <span className="mx-1.5 opacity-40">·</span>
                      <span className="opacity-90">
                        {privacyMode
                          ? '병원 재방문 일정'
                          : nearestVisit.prescription.hospitalName ||
                            nearestVisit.prescription.title}
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 opacity-50" />
                </button>
              )}
            </section>

            {/* 가족 전체 보기: 가족 처방예정일 모아보기 */}
            {isAllProfiles && familyRefillSchedules.length > 0 && (
              <section className="rounded-3xl border border-amber-200/80 bg-gradient-to-br from-amber-50/80 via-white to-emerald-50/50 p-4 space-y-2.5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                      <Users className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h2 className="truncate text-xs font-extrabold text-slate-900">
                          가족 처방예정일 알림
                        </h2>
                        <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                          {familyRefillSchedules.length}건
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500">
                        가족 전체의 병원 재방문 예정일입니다
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('calendar')}
                    className="shrink-0 rounded-lg border border-amber-200 bg-white px-2 py-1 text-[11px] font-bold text-amber-700 hover:bg-amber-50 transition"
                  >
                    달력 보기
                  </button>
                </div>

                <div className="space-y-1.5">
                  {(showAllFamilyRefills
                    ? familyRefillSchedules
                    : familyRefillSchedules.slice(0, 3)
                  ).map(({ profile, prescription, status }) => {
                    const pTheme =
                      PROFILE_COLOR_CLASSES[profile.color] ||
                      PROFILE_COLOR_CLASSES.emerald;
                    const urgencyBadgeClass =
                      status.urgency === 'expired'
                        ? 'bg-rose-100 text-rose-700 border-rose-200'
                        : status.urgency === 'urgent' ||
                          status.urgency === 'soon'
                        ? 'bg-amber-100 text-amber-800 border-amber-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200';
                    const dDayText =
                      status.daysUntilVisit < 0
                        ? `D+${Math.abs(status.daysUntilVisit)} 경과`
                        : status.daysUntilVisit === 0
                        ? '오늘 방문'
                        : `D-${status.daysUntilVisit}`;

                    return (
                      <button
                        key={`family-alert-${prescription.id}`}
                        type="button"
                        onClick={() => {
                          setActiveProfile(profile.id);
                          setActiveTab('prescriptions');
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white/95 px-3 py-2.5 text-left hover:border-amber-300 hover:bg-amber-50/30 transition active:scale-[0.99]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${pTheme.dot}`}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-extrabold text-slate-900">
                                {profile.name}
                              </span>
                              {profile.relation && (
                                <span className="text-[10px] text-slate-400">
                                  {profile.relation}
                                </span>
                              )}
                              <span className="text-slate-300">·</span>
                              <span className="truncate text-xs font-medium text-slate-600">
                                {privacyMode
                                  ? '처방 방문 예정'
                                  : prescription.hospitalName ||
                                    prescription.title}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              예정일 {formatKoreanDate(status.recommendedVisitDate, false)}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-extrabold ${urgencyBadgeClass}`}
                          >
                            {dDayText}
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                        </div>
                      </button>
                    );
                  })}
                </div>

                {familyRefillSchedules.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setShowAllFamilyRefills((v) => !v)}
                    className="w-full rounded-xl bg-white/80 border border-amber-100 py-1.5 text-[11px] font-bold text-amber-700 hover:bg-amber-50 transition"
                  >
                    {showAllFamilyRefills
                      ? '접기'
                      : `가족 처방예정일 전체 ${familyRefillSchedules.length}건 보기`}
                  </button>
                )}
              </section>
            )}

            {/* 시간대 필터 칩 */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              <button
                type="button"
                onClick={() => setTimingFilter('all')}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  timingFilter === 'all'
                    ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/20'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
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
                        ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/20'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>{TIMING_META[t].label}</span>
                    <span
                      className={`text-[11px] ${
                        isSelected
                          ? 'text-emerald-50'
                          : isAllDone
                          ? 'text-emerald-600'
                          : 'text-slate-400'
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
              <div className="rounded-3xl border border-dashed border-emerald-200 bg-white/80 px-6 py-10 text-center shadow-2xs">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-500">
                  <Pill className="h-6 w-6" />
                </div>
                <p className="mt-3 text-sm font-bold text-slate-800">
                  {activePrescriptions.length > 0
                    ? `${formatCompactKoreanDate(selectedDate)}에 복용할 처방약이 없습니다`
                    : '복용 중인 처방약이 없습니다'}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  {activePrescriptions.length > 0
                    ? '복약기간이 지난 처방전은 오늘 복용에서 자동으로 제외됩니다. 처방 이력 탭이나 달력에서 기간을 확인할 수 있어요.'
                    : '아래 + 등록 버튼으로 약봉투를 촬영하거나 직접 등록해 보세요.'}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {activePrescriptions.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setActiveTab('calendar')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100 transition"
                      >
                        <Calendar className="h-3.5 w-3.5" />
                        달력에서 기간 보기
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('prescriptions')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                      >
                        <CalendarCheck className="h-3.5 w-3.5 text-emerald-600" />
                        처방 이력 확인
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditor('scan')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2 text-xs font-bold text-white shadow-md shadow-emerald-500/20"
                  >
                    <Camera className="h-4 w-4" />
                    약봉투 AI 스캔하기
                  </button>
                </div>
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

                  // 시간대 안에서 처방전(약봉투)별로 묶기
                  const rxGroups: Array<{
                    prescription: Prescription;
                    medications: MedicationItem[];
                  }> = [];
                  const rxGroupIndex = new Map<string, number>();
                  for (const { prescription, medication } of items) {
                    const existingIdx = rxGroupIndex.get(prescription.id);
                    if (existingIdx !== undefined) {
                      rxGroups[existingIdx].medications.push(medication);
                    } else {
                      rxGroupIndex.set(prescription.id, rxGroups.length);
                      rxGroups.push({
                        prescription,
                        medications: [medication],
                      });
                    }
                  }

                  const groupAccents = [
                    {
                      iconBg: 'bg-emerald-100 text-emerald-700',
                      headerBg: 'bg-emerald-50/70',
                      borderTint: 'border-emerald-200/75',
                    },
                    {
                      iconBg: 'bg-sky-100 text-sky-700',
                      headerBg: 'bg-sky-50/70',
                      borderTint: 'border-sky-200/75',
                    },
                    {
                      iconBg: 'bg-violet-100 text-violet-700',
                      headerBg: 'bg-violet-50/70',
                      borderTint: 'border-violet-200/75',
                    },
                    {
                      iconBg: 'bg-amber-100 text-amber-700',
                      headerBg: 'bg-amber-50/70',
                      borderTint: 'border-amber-200/75',
                    },
                  ];

                  return (
                    <section key={timing} className="space-y-2.5">
                      <div className="flex items-center justify-between px-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-xs font-bold ${tMeta.badgeClass}`}
                          >
                            {tMeta.label}
                          </span>
                          <span className="text-xs text-slate-500">
                            {tMeta.timeHint}
                          </span>
                          {rxGroups.length > 1 && (
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                              처방 {rxGroups.length}곳
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-xs font-bold ${
                            items.length > 0 && doneCount === items.length
                              ? 'text-emerald-600'
                              : 'text-slate-400'
                          }`}
                        >
                          {doneCount}/{items.length} 완료
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {rxGroups.map(({ prescription, medications }, groupIdx) => {
                          const groupDoneCount = medications.filter((med) =>
                            isIntakeChecked(
                              selectedDate,
                              prescription.id,
                              med.id,
                              timing
                            )
                          ).length;
                          const isGroupAllDone =
                            medications.length > 0 &&
                            groupDoneCount === medications.length;
                          const accent =
                            groupAccents[groupIdx % groupAccents.length];
                          const groupTitle = privacyMode
                            ? `처방 약봉투 #${groupIdx + 1}`
                            : prescription.hospitalName ||
                              prescription.title ||
                              '처방전';
                          const groupSubTitle =
                            !privacyMode &&
                            prescription.hospitalName &&
                            prescription.title &&
                            prescription.title !== prescription.hospitalName
                              ? prescription.title
                              : !privacyMode && prescription.prescribedDate
                              ? `${prescription.prescribedDate.slice(5).replace('-', '.')} 처방`
                              : null;

                          return (
                            <div
                              key={`${timing}-${prescription.id}`}
                              className={`overflow-hidden rounded-2xl border shadow-2xs transition ${
                                isGroupAllDone
                                  ? 'border-emerald-200 bg-emerald-50/40'
                                  : `${accent.borderTint} bg-white`
                              }`}
                            >
                              {/* 처방전(약봉투) 헤더 + 봉투 일괄 체크 버튼 */}
                              <div
                                className={`flex items-center justify-between gap-2 border-b px-3.5 py-2.5 ${
                                  isGroupAllDone
                                    ? 'border-emerald-200/70 bg-emerald-50/80'
                                    : `border-slate-100 ${accent.headerBg}`
                                }`}
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <div
                                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                                      isGroupAllDone
                                        ? 'bg-emerald-500 text-white'
                                        : accent.iconBg
                                    }`}
                                  >
                                    <Building2 className="h-3.5 w-3.5" />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      {isAllProfiles && (() => {
                                        const owner = profileById.get(prescription.profileId);
                                        if (!owner) return null;
                                        const ownerTheme =
                                          PROFILE_COLOR_CLASSES[owner.color] ||
                                          PROFILE_COLOR_CLASSES.emerald;
                                        return (
                                          <span
                                            className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold ${ownerTheme.badge}`}
                                          >
                                            {owner.name}
                                          </span>
                                        );
                                      })()}
                                      <span className="truncate text-xs font-extrabold text-slate-900">
                                        {groupTitle}
                                      </span>
                                      <span
                                        className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                          isGroupAllDone
                                            ? 'bg-emerald-100 text-emerald-700'
                                            : 'bg-white/90 text-slate-500 border border-slate-200/70'
                                        }`}
                                      >
                                        {groupDoneCount}/{medications.length}
                                      </span>
                                    </div>
                                    {groupSubTitle && (
                                      <p className="truncate text-[10px] text-slate-500">
                                        {groupSubTitle}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setIntakeChecksBatch(
                                      selectedDate,
                                      prescription.id,
                                      medications.map((m) => m.id),
                                      timing,
                                      !isGroupAllDone
                                    )
                                  }
                                  aria-label={
                                    isGroupAllDone
                                      ? `${groupTitle} 전체 복용 완료 취소`
                                      : `${groupTitle} 약 모두 복용 체크`
                                  }
                                  className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition active:scale-95 ${
                                    isGroupAllDone
                                      ? 'bg-emerald-500 text-white shadow-xs shadow-emerald-500/20 hover:bg-emerald-600'
                                      : 'border border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
                                  }`}
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>
                                    {isGroupAllDone ? '봉투 완료' : '모두 체크'}
                                  </span>
                                </button>
                              </div>

                              {/* 처방전 내 약품 리스트 */}
                              <div
                                className={`divide-y ${
                                  isGroupAllDone
                                    ? 'divide-emerald-100/80'
                                    : 'divide-slate-100'
                                }`}
                              >
                                {medications.map((medication, medIdx) => {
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
                                      className={`flex items-center justify-between gap-3 px-3.5 py-3 transition ${
                                        checked
                                          ? 'bg-emerald-50/60'
                                          : 'bg-white'
                                      }`}
                                    >
                                      {/* 약품 정보 (스크롤 중 오클릭 방지를 위해 비클릭 영역) */}
                                      <div className="flex min-w-0 flex-1 items-center gap-3">
                                        <PillVisual
                                          shape={medication.pillShape}
                                          color={medication.pillColor}
                                          imprint={
                                            privacyMode
                                              ? undefined
                                              : medication.pillImprint
                                          }
                                          size="sm"
                                        />
                                        <div className="min-w-0 flex-1">
                                          <div
                                            className={`truncate text-[15px] font-bold ${
                                              checked
                                                ? 'line-through text-slate-400'
                                                : 'text-slate-900'
                                            }`}
                                          >
                                            {privacyMode
                                              ? `복용 약품 #${medIdx + 1}`
                                              : medication.name}
                                          </div>
                                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                                            <span
                                              className={`rounded-md border px-1.5 py-0.5 text-[11px] font-bold ${mealMeta.badgeClass}`}
                                            >
                                              {mealMeta.label}
                                            </span>
                                            <span className="text-slate-700 font-semibold">
                                              1회 {medication.dosage}
                                            </span>
                                            {!privacyMode && medication.category && (
                                              <span className="truncate text-slate-500">
                                                · {medication.category}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      </div>

                                      {/* 우측 액션: 원터치 복용 체크 + 우측 꺾쇠(>) 상세 보기 */}
                                      <div className="flex shrink-0 items-center gap-1.5">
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
                                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border transition active:scale-90 ${
                                            checked
                                              ? 'border-emerald-500 bg-emerald-500 text-white shadow-sm shadow-emerald-500/25'
                                              : 'border-slate-200 bg-slate-50 text-slate-400 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-600'
                                          }`}
                                        >
                                          <CheckCircle2 className="h-5 w-5" />
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() =>
                                            setDetailModalData({
                                              medication,
                                              prescription,
                                            })
                                          }
                                          title="약 상세정보 보기"
                                          aria-label={`${medication.name} 상세정보 보기`}
                                          className="flex h-10 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50 text-slate-400 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 active:scale-95 transition"
                                        >
                                          <ChevronRight className="h-4 w-4" />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}

                <p className="pt-1 text-center text-[11px] text-slate-500">
                  우측 &gt; 버튼을 누르면 약의 모양·색상, 효능, 피해야 할 조건을 팝업으로 확인할 수 있습니다
                </p>
              </div>
            )}
          </>
        )}

        {/* ================= 탭 2: 복약 달력 ================= */}
        {activeTab === 'calendar' && (
          <MedicationCalendar
            isAllProfiles={isAllProfiles}
            activeProfile={activeProfile}
            profiles={store.profiles}
            allPrescriptions={store.prescriptions}
            todayStr={todayStr}
            selectedDate={selectedDate}
            privacyMode={privacyMode}
            isIntakeChecked={isIntakeChecked}
            onJumpToDateIntake={(dateStr) => {
              setSelectedDate(dateStr);
              setActiveTab('today');
            }}
            onSwitchToProfile={(profileId, targetTab) => {
              setActiveProfile(profileId);
              setActiveTab(targetTab);
            }}
          />
        )}

        {/* ================= 탭 3: 재처방 · 처방전 ================= */}
        {activeTab === 'prescriptions' && (
          <>
            {/* 활성 / 완료 / 숨김 필터 */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setRxFilter('active')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    rxFilter === 'active'
                      ? 'bg-emerald-500 text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  복용 중 ({activeRxWithStatus.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRxFilter('completed')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    rxFilter === 'completed'
                      ? 'bg-slate-700 text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  완료 ({completedRxWithStatus.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRxFilter('hidden')}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    rxFilter === 'hidden'
                      ? 'bg-violet-600 text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <EyeOff className="h-3 w-3" />
                  숨김 ({totalHiddenCount})
                </button>
              </div>

              {refillAlerts.length > 0 && rxFilter === 'active' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                  <AlertTriangle className="h-3 w-3 text-amber-500" />
                  방문 임박 {refillAlerts.length}건
                </span>
              )}
            </div>

            {rxFilter === 'hidden' && (
              <div className="rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2.5 text-xs text-violet-800 leading-relaxed">
                숨김 처리된 처방전과 개별 약품은 <strong>오늘 복용</strong>과
                일반 목록에서 감춰집니다. 아래에서 <strong>숨김 해제</strong>를
                누르면 즉시 복원됩니다.
              </div>
            )}

            {/* 숨김 탭: 개별 숨긴 약품 목록 */}
            {rxFilter === 'hidden' && hiddenMedEntries.length > 0 && (
              <section className="rounded-2xl border border-violet-200 bg-white p-4 space-y-2.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-violet-800">
                    개별 숨김 처리된 약품 ({hiddenMedEntries.length}종)
                  </h3>
                </div>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/50 overflow-hidden">
                  {hiddenMedEntries.map(({ medication, prescription }, idx) => (
                    <div
                      key={`${prescription.id}-${medication.id}`}
                      className="flex items-center justify-between gap-2.5 px-3 py-2.5 bg-white"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <PillVisual
                          shape={medication.pillShape}
                          color={medication.pillColor}
                          imprint={privacyMode ? undefined : medication.pillImprint}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-slate-900">
                            {privacyMode
                              ? `숨긴 약품 #${idx + 1}`
                              : medication.name}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-slate-500">
                            {privacyMode ? '비공개 처방전' : prescription.title} ·{' '}
                            {medication.timings
                              .map((t) => TIMING_META[t].label)
                              .join('/')}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            toggleMedicationHidden(prescription.id, medication.id)
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-[11px] font-bold text-violet-700 hover:bg-violet-100 transition"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          숨김 해제
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDetailModalData({ medication, prescription })
                          }
                          title="약 상세정보 보기"
                          aria-label={`${medication.name} 상세정보 보기`}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 transition"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {(() => {
              const list =
                rxFilter === 'active'
                  ? activeRxWithStatus
                  : rxFilter === 'completed'
                  ? completedRxWithStatus
                  : hiddenRxWithStatus;

              if (
                list.length === 0 &&
                !(rxFilter === 'hidden' && hiddenMedEntries.length > 0)
              ) {
                return (
                  <div className="rounded-3xl border border-dashed border-slate-200 bg-white/80 px-6 py-12 text-center">
                    <CalendarCheck className="mx-auto h-9 w-9 text-emerald-400" />
                    <p className="mt-3 text-sm font-bold text-slate-800">
                      {rxFilter === 'active'
                        ? '진행 중인 처방이 없습니다'
                        : rxFilter === 'completed'
                        ? '완료된 처방 기록이 없습니다'
                        : '숨김 처리된 처방이나 약품이 없습니다'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {rxFilter === 'active'
                        ? '하단의 + 등록 버튼으로 처방전을 추가해 보세요.'
                        : rxFilter === 'completed'
                        ? '복용을 마친 처방전은 완료 처리해 보관할 수 있습니다.'
                        : '처방 카드 또는 각 약품 우측의 숨김 버튼으로 감출 수 있습니다.'}
                    </p>
                  </div>
                );
              }

              return (
                <div className="space-y-3.5">
                  {list.map(({ prescription, status }) => {
                    const badgeStyle =
                      status.urgency === 'expired'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : status.urgency === 'urgent' ||
                          status.urgency === 'soon'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : status.urgency === 'completed'
                        ? 'bg-slate-100 text-slate-600 border-slate-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200';

                    const barColor =
                      status.urgency === 'expired'
                        ? 'bg-rose-500'
                        : status.urgency === 'urgent' ||
                          status.urgency === 'soon'
                        ? 'bg-amber-400'
                        : 'bg-gradient-to-r from-emerald-400 to-teal-500';

                    return (
                      <article
                        key={prescription.id}
                        className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3.5 shadow-xs"
                      >
                        {/* 카드 헤더 */}
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {isAllProfiles && (() => {
                                const owner = profileById.get(prescription.profileId);
                                if (!owner) return null;
                                const ownerTheme =
                                  PROFILE_COLOR_CLASSES[owner.color] ||
                                  PROFILE_COLOR_CLASSES.emerald;
                                return (
                                  <span
                                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-extrabold ${ownerTheme.badge}`}
                                  >
                                    {owner.name}
                                  </span>
                                );
                              })()}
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
                            </div>

                            {prescription.hospitalName && (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                                <Building2 className="h-3.5 w-3.5 text-slate-400" />
                                {privacyMode ? '병원 비공개' : prescription.hospitalName}
                              </span>
                            )}
                          </div>

                          <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                            {privacyMode ? '비공개 처방전' : prescription.title}
                          </h3>

                          {!privacyMode && prescription.memo && (
                            <p className="flex items-start gap-1.5 rounded-lg bg-amber-50/70 px-2.5 py-1.5 text-xs text-amber-900">
                              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                              <span>{prescription.memo}</span>
                            </p>
                          )}
                        </div>

                        {/* 처방일 · 재방문일 2열 요약 + 진행 바 */}
                        <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-3 space-y-2.5">
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <div className="text-[11px] text-slate-500">
                                처방일 ({prescription.totalDays}일분)
                              </div>
                              <div className="mt-0.5 text-sm font-bold text-slate-800">
                                {formatKoreanDate(
                                  prescription.prescribedDate,
                                  false
                                )}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-[11px] text-emerald-700">
                                다시 갈 날 (재처방)
                              </div>
                              <div className="mt-0.5 text-sm font-extrabold text-emerald-700">
                                {formatCompactKoreanDate(
                                  status.recommendedVisitDate
                                )}
                              </div>
                            </div>
                          </div>

                          <div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-emerald-100">
                              <div
                                className={`h-full rounded-full transition-all ${barColor}`}
                                style={{ width: `${status.progressPercent}%` }}
                              />
                            </div>
                            <div className="mt-1 flex justify-between text-[11px] text-slate-500">
                              <span>{status.elapsedDays}일차 복용 중</span>
                              <span>진행률 {status.progressPercent}%</span>
                            </div>
                          </div>
                        </div>

                        {/* 처방 약품 간결 목록 (탭하면 상세 팝업 + 약품별 숨김 토글) */}
                        {(() => {
                          const visibleMeds = prescription.isHidden
                            ? prescription.medications
                            : prescription.medications.filter((m) => !m.isHidden);
                          const hiddenMedsInRx = prescription.isHidden
                            ? 0
                            : prescription.medications.length - visibleMeds.length;

                          return (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                                <span>
                                  처방약 {visibleMeds.length}종 (눌러서 상세 팝업 · 우측 눈 아이콘으로 약별 숨김)
                                </span>
                              </div>

                              {visibleMeds.length > 0 ? (
                                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-slate-50/40 overflow-hidden">
                                  {visibleMeds.map((med, medIdx) => (
                                    <div
                                      key={med.id}
                                      className="flex items-center justify-between gap-2 bg-white px-3 py-2.5"
                                    >
                                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                        <PillVisual
                                          shape={med.pillShape}
                                          color={med.pillColor}
                                          imprint={
                                            privacyMode
                                              ? undefined
                                              : med.pillImprint
                                          }
                                          size="sm"
                                        />
                                        <div className="min-w-0">
                                          <div className="truncate text-sm font-bold text-slate-900">
                                            {privacyMode
                                              ? `처방약 #${medIdx + 1}`
                                              : med.name}
                                          </div>
                                          <div className="mt-0.5 truncate text-[11px] text-slate-500">
                                            {!privacyMode && med.category
                                              ? `${med.category} · `
                                              : ''}
                                            {med.timings
                                              .map((t) => TIMING_META[t].label)
                                              .join('/')}
                                            {' · '}
                                            {
                                              MEAL_RELATION_META[
                                                med.mealRelation
                                              ].label
                                            }
                                          </div>
                                        </div>
                                      </div>

                                      <div className="flex shrink-0 items-center gap-1.5">
                                        {!prescription.isHidden && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              toggleMedicationHidden(
                                                prescription.id,
                                                med.id
                                              )
                                            }
                                            title="이 약만 숨기기"
                                            aria-label={`${med.name} 숨기기`}
                                            className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-400 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-600 transition"
                                          >
                                            <EyeOff className="h-3.5 w-3.5" />
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setDetailModalData({
                                              medication: med,
                                              prescription,
                                            })
                                          }
                                          title="약 상세정보 보기"
                                          aria-label={`${med.name} 상세 보기`}
                                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 active:scale-95 transition"
                                        >
                                          <ChevronRight className="h-4 w-4" />
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div className="rounded-xl border border-dashed border-slate-200 px-3 py-3 text-center text-xs text-slate-400">
                                  이 처방의 모든 약품이 개별 숨김 상태입니다
                                </div>
                              )}

                              {hiddenMedsInRx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setRxFilter('hidden')}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-600 hover:text-violet-700 transition"
                                >
                                  <EyeOff className="h-3 w-3" />
                                  <span>
                                    숨긴 약품 {hiddenMedsInRx}종 있음 · 숨김 탭에서 해제
                                  </span>
                                </button>
                              )}
                            </div>
                          );
                        })()}

                        {/* 하단 컴팩트 액션 */}
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {prescription.status === 'active' && !prescription.isHidden && (
                            <>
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
                                className="flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100 transition"
                              >
                                <RefreshCw className="h-3.5 w-3.5" />
                                오늘 재처방 갱신
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  downloadPrescriptionAlarmIcs(
                                    [prescription],
                                    store.profiles,
                                    alarmSettings,
                                    `medguide-${prescription.prescribedDate}.ics`
                                  )
                                }
                                title="설정된 D-Day·오전 9시 알람을 휴대폰 캘린더에 등록"
                                className="inline-flex items-center justify-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-2 text-xs font-bold text-sky-700 hover:bg-sky-100 transition"
                              >
                                <CalendarPlus className="h-3.5 w-3.5" />
                                캘린더 알람
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => togglePrescriptionHidden(prescription.id)}
                            className={`inline-flex items-center justify-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                              prescription.isHidden
                                ? 'flex-1 border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100'
                                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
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
                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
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
                              className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition"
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
                            className="rounded-xl border border-rose-200 bg-rose-50 p-2 text-rose-600 hover:bg-rose-100 transition"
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

        {/* ================= 탭 4: 관리 (계정 · 프로필 · 백업 · 초기화) ================= */}
        {activeTab === 'manage' && (
          <div className="space-y-4">
            {/* 계정 및 클라우드 동기화 */}
            <section className="rounded-2xl border border-emerald-100 bg-white p-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600">
                    <Cloud className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-slate-900">
                      {(() => {
                        const fid = extractFamilyIdFromEmail(user.email);
                        return fid
                          ? `가족 공용 아이디: ${fid}`
                          : user.email || '로그인된 계정';
                      })()}
                    </div>
                    <div className="text-[11px] font-medium text-emerald-600">
                      {isSyncing
                        ? 'Supabase 동기화 중...'
                        : '이 아이디·비밀번호를 가족과 공유해 함께 볼 수 있습니다'}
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
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  로그아웃
                </button>
              </div>
            </section>

            {/* 재처방 알람 설정 (최대 5개, 기본 7·3·1일 전 오전 9시, PWA 푸시 + 캘린더 .ics) */}
            <AlarmSettingsSection
              alarmSettings={alarmSettings}
              pushDeviceCount={pushDeviceCount}
              activePrescriptions={store.prescriptions.filter(
                (r) => r.status === 'active' && !r.isHidden
              )}
              profiles={store.profiles}
              isSyncing={isSyncing}
              onUpdateAlarmSettings={updateAlarmSettings}
              onPushDeviceCountChange={setPushDeviceCount}
            />

            {/* 가족 프로필 관리 */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Users className="h-4 w-4 text-emerald-600" />
                  가족 복약 프로필
                </h2>
                <button
                  type="button"
                  onClick={openCreateProfileModal}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  가족 추가
                </button>
              </div>

              <div className="space-y-2">
                {store.profiles.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setActiveProfile(ALL_PROFILES_ID)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition ${
                      isAllProfiles
                        ? 'border-emerald-300 bg-emerald-50/80'
                        : 'border-slate-200 bg-slate-50/50 hover:bg-emerald-50/40'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                        <Users className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900">
                          가족 전체 보기
                        </div>
                        <div className="text-[11px] text-slate-500">
                          가족 {store.profiles.length}명의 복약·달력·처방 이력을 한눈에 보기
                        </div>
                      </div>
                    </div>
                    {isAllProfiles && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        <Check className="h-3 w-3" />
                        선택
                      </span>
                    )}
                  </button>
                )}

                {store.profiles.map((prof) => {
                  const isSelected = !isAllProfiles && activeProfile?.id === prof.id;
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
                          ? 'border-emerald-300 bg-emerald-50/70'
                          : 'border-slate-200 bg-slate-50/50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveProfile(prof.id)}
                        className="flex flex-1 items-center gap-2.5 text-left min-w-0"
                      >
                        <span
                          className={`h-3 w-3 shrink-0 rounded-full ${theme.dot}`}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                            <span className="truncate">{prof.name}</span>
                            {prof.relation && (
                              <span className="text-[11px] font-normal text-slate-500">
                                ({prof.relation})
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            복용 중인 처방 {rxCount}건
                          </div>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        {isSelected && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            <Check className="h-3 w-3" />
                            선택
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditProfileModal(prof)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-800 transition"
                          aria-label={`${prof.name} 이름 수정`}
                          title="이름·관계 수정"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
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
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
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
            <section className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-2.5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900 mb-1">
                데이터 백업 및 복원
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
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-left hover:bg-emerald-50/60 transition"
              >
                <div className="flex items-center gap-3">
                  <Download className="h-4 w-4 text-emerald-600" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      데이터 JSON 백업 저장
                    </div>
                    <div className="text-[11px] text-slate-500">
                      현재 저장된 처방·복용 기록 파일로 내보내기
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-left hover:bg-sky-50/60 transition"
              >
                <div className="flex items-center gap-3">
                  <FileUp className="h-4 w-4 text-sky-600" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      백업 파일에서 복원
                    </div>
                    <div className="text-[11px] text-slate-500">
                      저장해 둔 JSON 백업 파일 불러오기
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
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
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-left hover:bg-amber-50/60 transition"
                >
                  <div className="flex items-center gap-3">
                    <RotateCcw className="h-4 w-4 text-amber-600" />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        샘플 데이터 불러오기
                      </div>
                      <div className="text-[11px] text-slate-500">
                        테스트용 기본 처방 데이터로 채우기
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </button>
              )}
            </section>

            {/* 프라이버시 및 영구 삭제 */}
            <section className="rounded-2xl border border-rose-200/80 bg-white p-4 space-y-2.5 shadow-xs">
              <h2 className="flex items-center gap-2 text-sm font-bold text-rose-700 mb-1">
                <ShieldAlert className="h-4 w-4 text-rose-500" />
                프라이버시 및 기록 영구 삭제
              </h2>

              <button
                type="button"
                onClick={togglePrivacyMode}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-left hover:bg-violet-50/60 transition"
              >
                <div className="flex items-center gap-3">
                  {privacyMode ? (
                    <EyeOff className="h-4 w-4 text-violet-600" />
                  ) : (
                    <Eye className="h-4 w-4 text-slate-500" />
                  )}
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      화면 가림 모드 ({privacyMode ? '켜짐' : '꺼짐'})
                    </div>
                    <div className="text-[11px] text-slate-500">
                      약품명·병원명·효능을 즉시 가려 주변 시선 차단
                    </div>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    privacyMode
                      ? 'bg-violet-100 text-violet-700'
                      : 'bg-slate-200 text-slate-600'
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
                className="flex w-full items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-left hover:bg-amber-100/70 transition"
              >
                <div className="flex items-center gap-3">
                  <Trash2 className="h-4 w-4 text-amber-600" />
                  <div>
                    <div className="text-sm font-semibold text-amber-900">
                      복용 체크 기록만 영구 삭제
                    </div>
                    <div className="text-[11px] text-amber-700">
                      처방전은 유지하고 일별 복용 체크 이력만 DB에서 삭제
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-amber-500" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setDangerChecked(false);
                  setDangerModal('all');
                }}
                className="flex w-full items-center justify-between rounded-xl border border-rose-200 bg-rose-50/80 px-4 py-3 text-left hover:bg-rose-100/80 transition"
              >
                <div className="flex items-center gap-3">
                  <Trash2 className="h-4 w-4 text-rose-600" />
                  <div>
                    <div className="text-sm font-bold text-rose-800">
                      모든 복약 기록 영구 삭제 (완전 초기화)
                    </div>
                    <div className="text-[11px] text-rose-600">
                      모든 처방·약품·복용 기록을 Supabase DB에서 영구 삭제
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-rose-500" />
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
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-emerald-100 bg-white/95 backdrop-blur-md pb-safe shadow-[0_-4px_20px_rgba(15,23,42,0.05)]">
        <div className="mx-auto grid max-w-xl grid-cols-5 items-center gap-1 px-2 pt-2 pb-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            aria-current={activeTab === 'today' ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center gap-1 rounded-2xl py-1.5 transition ${
              activeTab === 'today'
                ? 'bg-emerald-100/85 text-emerald-800 ring-1 ring-emerald-200/90 shadow-2xs'
                : 'text-slate-400 hover:bg-slate-50 hover:text-slate-600'
            }`}
          >
            {activeTab === 'today' && (
              <span className="absolute -top-2 h-1 w-7 rounded-full bg-emerald-500" />
            )}
            <Clock
              className={`h-5 w-5 ${
                activeTab === 'today' ? 'stroke-[2.5]' : 'stroke-[1.8]'
              }`}
            />
            <span
              className={`text-[10px] ${
                activeTab === 'today' ? 'font-extrabold' : 'font-semibold'
              }`}
            >
              오늘 복용
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('calendar')}
            aria-current={activeTab === 'calendar' ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center gap-1 rounded-2xl py-1.5 transition ${
              activeTab === 'calendar'
                ? 'bg-emerald-100/85 text-emerald-800 ring-1 ring-emerald-200/90 shadow-2xs'
                : 'text-slate-400 hover:bg-slate-50 hover:text-slate-600'
            }`}
          >
            {activeTab === 'calendar' && (
              <span className="absolute -top-2 h-1 w-7 rounded-full bg-emerald-500" />
            )}
            <Calendar
              className={`h-5 w-5 ${
                activeTab === 'calendar' ? 'stroke-[2.5]' : 'stroke-[1.8]'
              }`}
            />
            <span
              className={`text-[10px] ${
                activeTab === 'calendar' ? 'font-extrabold' : 'font-semibold'
              }`}
            >
              달력
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowAddActionSheet(true)}
            className="flex flex-col items-center justify-center gap-1 py-1 transition active:scale-95"
          >
            <span className="flex h-9 w-11 items-center justify-center rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-md shadow-emerald-500/30">
              <Plus className="h-5 w-5 stroke-[2.5]" />
            </span>
            <span className="text-[10px] font-bold text-emerald-700">등록</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('prescriptions')}
            aria-current={activeTab === 'prescriptions' ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center gap-1 rounded-2xl py-1.5 transition ${
              activeTab === 'prescriptions'
                ? 'bg-emerald-100/85 text-emerald-800 ring-1 ring-emerald-200/90 shadow-2xs'
                : 'text-slate-400 hover:bg-slate-50 hover:text-slate-600'
            }`}
          >
            {activeTab === 'prescriptions' && (
              <span className="absolute -top-2 h-1 w-7 rounded-full bg-emerald-500" />
            )}
            <div className="relative">
              <CalendarCheck
                className={`h-5 w-5 ${
                  activeTab === 'prescriptions'
                    ? 'stroke-[2.5]'
                    : 'stroke-[1.8]'
                }`}
              />
              {refillAlerts.length > 0 && (
                <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-extrabold text-white shadow-xs">
                  {refillAlerts.length}
                </span>
              )}
            </div>
            <span
              className={`text-[10px] ${
                activeTab === 'prescriptions'
                  ? 'font-extrabold'
                  : 'font-semibold'
              }`}
            >
              처방 이력
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('manage')}
            aria-current={activeTab === 'manage' ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center gap-1 rounded-2xl py-1.5 transition ${
              activeTab === 'manage'
                ? 'bg-emerald-100/85 text-emerald-800 ring-1 ring-emerald-200/90 shadow-2xs'
                : 'text-slate-400 hover:bg-slate-50 hover:text-slate-600'
            }`}
          >
            {activeTab === 'manage' && (
              <span className="absolute -top-2 h-1 w-7 rounded-full bg-emerald-500" />
            )}
            <SlidersHorizontal
              className={`h-5 w-5 ${
                activeTab === 'manage' ? 'stroke-[2.5]' : 'stroke-[1.8]'
              }`}
            />
            <span
              className={`text-[10px] ${
                activeTab === 'manage' ? 'font-extrabold' : 'font-semibold'
              }`}
            >
              관리
            </span>
          </button>
        </div>
      </nav>

      {/* ================= 등록 방식 선택 바텀시트 ================= */}
      {showAddActionSheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-emerald-100 bg-white p-5 pb-safe space-y-3 shadow-2xl">
            <div className="mx-auto mb-1 h-1 w-10 rounded-full bg-slate-200 sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">새 처방 등록</h3>
              <button
                type="button"
                onClick={() => setShowAddActionSheet(false)}
                className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
                aria-label="닫기"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => openEditor('scan')}
              className="flex w-full items-center gap-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 text-left active:scale-[0.99] hover:bg-emerald-100/70 transition"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-sm">
                <Camera className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  약봉투 · 처방전 사진 AI 스캔
                </div>
                <div className="mt-0.5 text-xs text-emerald-800/80">
                  사진만 찍으면 약품명·효능·재처방 날짜 자동 입력
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => openEditor('manual')}
              className="flex w-full items-center gap-3.5 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left active:scale-[0.99] hover:bg-slate-100 transition"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-700">
                <Edit3 className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  직접 입력하기
                </div>
                <div className="mt-0.5 text-xs text-slate-500">
                  약 이름만 적어도 AI 효능 자동 채우기 지원
                </div>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* ================= 프로필 빠른 전환 바텀시트 ================= */}
      {showProfileSheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-emerald-100 bg-white p-5 pb-safe space-y-3 shadow-2xl">
            <div className="mx-auto mb-1 h-1 w-10 rounded-full bg-slate-200 sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">복약 프로필 선택</h3>
              <button
                type="button"
                onClick={() => setShowProfileSheet(false)}
                className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
                aria-label="닫기"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              {store.profiles.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveProfile(ALL_PROFILES_ID);
                    setShowProfileSheet(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition ${
                    isAllProfiles
                      ? 'border-emerald-300 bg-emerald-50'
                      : 'border-emerald-200/70 bg-emerald-50/35 hover:bg-emerald-50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                      <Users className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-extrabold text-emerald-950">
                        가족 전체 보기
                      </div>
                      <div className="text-[11px] text-emerald-700/80">
                        전체 {store.profiles.length}명 · 복용 중{' '}
                        {
                          store.prescriptions.filter(
                            (r) => r.status === 'active' && !r.isHidden
                          ).length
                        }
                        건
                      </div>
                    </div>
                  </div>
                  {isAllProfiles && <Check className="h-4 w-4 text-emerald-600" />}
                </button>
              )}

              {store.profiles.map((prof) => {
                const isSelected = !isAllProfiles && activeProfile?.id === prof.id;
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
                        ? 'border-emerald-300 bg-emerald-50'
                        : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className={`h-3 w-3 rounded-full ${theme.dot}`} />
                      <div>
                        <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                          <span>{prof.name}</span>
                          {prof.relation && (
                            <span className="text-xs font-normal text-slate-500">
                              {prof.relation}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          복용 중 {rxCount}건
                        </div>
                      </div>
                    </div>
                    {isSelected && <Check className="h-4 w-4 text-emerald-600" />}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowProfileSheet(false);
                openCreateProfileModal();
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/40 py-3 text-xs font-bold text-emerald-700 hover:bg-emerald-50 transition"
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
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-rose-200 bg-white p-5 pb-safe text-slate-900 shadow-2xl space-y-4">
            <div className="mx-auto h-1 w-10 rounded-full bg-slate-200 sm:hidden" />

            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-50 border border-rose-200 text-rose-600">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {dangerModal === 'all'
                    ? '모든 복약 기록을 영구 삭제할까요?'
                    : '복용 체크 기록을 영구 삭제할까요?'}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {dangerModal === 'all'
                    ? `현재 계정의 프로필 ${store.profiles.length}개, 처방 ${store.prescriptions.length}건, 복용 체크 ${Object.keys(store.intakeChecklist).length}건이 Supabase DB에서 완전히 삭제되며 복구할 수 없습니다.`
                    : `지금까지 기록된 일별 복용 체크 ${Object.keys(store.intakeChecklist).length}건이 Supabase DB에서 영구 삭제됩니다. (등록된 처방전과 약품 목록은 유지됩니다.)`}
                </p>
              </div>
            </div>

            <label className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-900 cursor-pointer">
              <input
                type="checkbox"
                checked={dangerChecked}
                onChange={(e) => setDangerChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-rose-400 accent-rose-600"
              />
              <span className="leading-relaxed font-medium">
                DB에서 영구 삭제되며 되돌릴 수 없음을 확인했습니다.
              </span>
            </label>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => setDangerModal(null)}
                className="rounded-xl bg-slate-100 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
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
                className="rounded-xl bg-rose-600 py-3 text-sm font-bold text-white shadow-md shadow-rose-600/20 hover:bg-rose-500 disabled:opacity-40 transition"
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
          key={editorModalState.sessionId}
          profileId={activeProfile ? activeProfile.id : store.profiles[0].id}
          profiles={store.profiles}
          existingPrescriptions={store.prescriptions}
          initialPrescription={editorModalState.prescription}
          initialMode={editorModalState.mode}
          onCreateProfile={addProfile}
          onSave={async (savedRx) => {
            await upsertPrescription(savedRx);
            setEditorModalState((prev) => ({
              open: false,
              mode: 'manual',
              prescription: null,
              sessionId: prev.sessionId,
            }));
          }}
          onClose={() =>
            setEditorModalState((prev) => ({
              open: false,
              mode: 'manual',
              prescription: null,
              sessionId: prev.sessionId,
            }))
          }
        />
      )}

      {/* 가족 프로필 추가 / 수정 모달 */}
      {showAddProfileModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-xs sm:items-center sm:p-4">
          <form
            onSubmit={handleCreateProfile}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-emerald-100 bg-white p-5 pb-safe text-slate-900 shadow-2xl space-y-4"
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-slate-200 sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                {editingProfileId ? '복약 프로필 수정' : '새 가족 복약 프로필 추가'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowAddProfileModal(false);
                  setEditingProfileId(null);
                }}
                className="rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200"
                aria-label="닫기"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                이름 (처방전에 적히는 실명 권장) *
              </label>
              <input
                type="text"
                required
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder="예: 홍길동 (처방전 환자명과 자동 매칭)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                관계 / 메모
              </label>
              <input
                type="text"
                value={newProfileRelation}
                onChange={(e) => setNewProfileRelation(e.target.value)}
                placeholder="예: 부모님, 자녀, 배우자"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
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
                          ? 'border-slate-900 ring-2 ring-emerald-300 scale-110'
                          : 'border-white opacity-75 hover:opacity-100'
                      }`}
                    />
                  )
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowAddProfileModal(false);
                  setEditingProfileId(null);
                }}
                className="rounded-xl bg-slate-100 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-200"
              >
                취소
              </button>
              <button
                type="submit"
                className="rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 py-2.5 text-sm font-bold text-white shadow-sm hover:from-emerald-600 hover:to-teal-600"
              >
                {editingProfileId ? '변경 저장' : '프로필 추가'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
