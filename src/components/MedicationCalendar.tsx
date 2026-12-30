'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calendar as CalendarIcon,
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Pill,
  Users,
} from 'lucide-react';
import { IntakeTiming, Prescription, Profile } from '@/types/medication';
import {
  addDaysToDateString,
  calculatePrescriptionStatus,
  diffDaysBetween,
  formatKoreanDate,
  getTodayDateString,
  isRefillAlertWithinWindow,
  parseLocalDate,
} from '@/lib/dateCalc';

interface MedicationCalendarProps {
  isAllProfiles: boolean;
  activeProfile: Profile | null;
  profiles: Profile[];
  allPrescriptions: Prescription[];
  todayStr: string;
  selectedDate: string;
  privacyMode: boolean;
  isIntakeChecked: (
    dateStr: string,
    prescriptionId: string,
    medicationId: string,
    timing: IntakeTiming
  ) => boolean;
  onJumpToDateIntake: (dateStr: string) => void;
  onSwitchToProfile: (
    profileId: string,
    targetTab: 'today' | 'prescriptions' | 'calendar'
  ) => void;
}

const RX_BAR_PALETTE = [
  {
    bar: 'bg-emerald-400',
    completedBar: 'bg-emerald-200',
    dot: 'bg-emerald-500',
  },
  {
    bar: 'bg-sky-400',
    completedBar: 'bg-sky-200',
    dot: 'bg-sky-500',
  },
  {
    bar: 'bg-violet-400',
    completedBar: 'bg-violet-200',
    dot: 'bg-violet-500',
  },
  {
    bar: 'bg-amber-400',
    completedBar: 'bg-amber-200',
    dot: 'bg-amber-500',
  },
  {
    bar: 'bg-rose-400',
    completedBar: 'bg-rose-200',
    dot: 'bg-rose-500',
  },
  {
    bar: 'bg-teal-400',
    completedBar: 'bg-teal-200',
    dot: 'bg-teal-500',
  },
];

const PROFILE_BADGE_CLASSES: Record<string, string> = {
  emerald: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  violet: 'bg-violet-100 text-violet-800 border-violet-200',
  amber: 'bg-amber-100 text-amber-800 border-amber-200',
  blue: 'bg-sky-100 text-sky-800 border-sky-200',
  rose: 'bg-rose-100 text-rose-800 border-rose-200',
};

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function formatShortMonthDay(dateStr: string): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${Number(parts[1])}.${Number(parts[2])}`;
}

export default function MedicationCalendar({
  isAllProfiles,
  activeProfile,
  profiles,
  allPrescriptions,
  todayStr,
  selectedDate,
  privacyMode,
  isIntakeChecked,
  onJumpToDateIntake,
  onSwitchToProfile,
}: MedicationCalendarProps) {
  const initialDate = parseLocalDate(selectedDate || todayStr);
  const [viewYear, setViewYear] = useState<number>(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(initialDate.getMonth()); // 0-indexed
  const [focusedDate, setFocusedDate] = useState<string>(
    selectedDate || todayStr
  );

  const profileById = useMemo(() => {
    const map = new Map<string, Profile>();
    for (const p of profiles) map.set(p.id, p);
    return map;
  }, [profiles]);

  // 현재 보기 대상(가족 전체 or 선택 프로필)의 비숨김 처방전
  const targetPrescriptions = useMemo(() => {
    return allPrescriptions
      .filter((rx) => {
        if (rx.isHidden) return false;
        if (isAllProfiles) return true;
        return activeProfile ? rx.profileId === activeProfile.id : false;
      })
      .map((rx, idx) => {
        const totalDays = Math.max(1, Number(rx.totalDays) || 1);
        const startDate = rx.prescribedDate;
        const lastIntakeDate = addDaysToDateString(startDate, totalDays - 1);
        const status = calculatePrescriptionStatus(rx, todayStr);
        const palette = RX_BAR_PALETTE[idx % RX_BAR_PALETTE.length];
        const owner = profileById.get(rx.profileId) || null;
        return {
          prescription: rx,
          owner,
          startDate,
          lastIntakeDate,
          totalDays,
          status,
          palette,
          showRefillMarker:
            rx.status === 'active' &&
            isRefillAlertWithinWindow(rx, status, todayStr, 7),
        };
      })
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [allPrescriptions, isAllProfiles, activeProfile, profileById, todayStr]);

  // 월간 그리드 날짜 배열 생성 (항상 7열 주 단위)
  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const lastOfMonth = new Date(viewYear, viewMonth + 1, 0);
    const startWeekday = firstOfMonth.getDay();
    const daysInMonth = lastOfMonth.getDate();

    const cells: Array<{
      dateStr: string;
      dayNum: number;
      inCurrentMonth: boolean;
      weekday: number;
    }> = [];

    for (let i = startWeekday - 1; i >= 0; i--) {
      const dt = new Date(viewYear, viewMonth, -i);
      cells.push({
        dateStr: getTodayDateString(dt),
        dayNum: dt.getDate(),
        inCurrentMonth: false,
        weekday: dt.getDay(),
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(viewYear, viewMonth, d);
      cells.push({
        dateStr: getTodayDateString(dt),
        dayNum: d,
        inCurrentMonth: true,
        weekday: dt.getDay(),
      });
    }

    let nextDay = 1;
    while (cells.length % 7 !== 0) {
      const dt = new Date(viewYear, viewMonth + 1, nextDay++);
      cells.push({
        dateStr: getTodayDateString(dt),
        dayNum: dt.getDate(),
        inCurrentMonth: false,
        weekday: dt.getDay(),
      });
    }

    return cells;
  }, [viewYear, viewMonth]);

  const monthStartStr = getTodayDateString(new Date(viewYear, viewMonth, 1));
  const monthEndStr = getTodayDateString(new Date(viewYear, viewMonth + 1, 0));

  const monthOverlappingPrescriptions = useMemo(() => {
    return targetPrescriptions.filter(
      (item) =>
        (item.startDate <= monthEndStr && item.lastIntakeDate >= monthStartStr) ||
        (item.showRefillMarker &&
          item.status.recommendedVisitDate >= monthStartStr &&
          item.status.recommendedVisitDate <= monthEndStr)
    );
  }, [targetPrescriptions, monthStartStr, monthEndStr]);

  const getDayDetails = (dateStr: string) => {
    const activePeriods = targetPrescriptions.filter(
      (item) => dateStr >= item.startDate && dateStr <= item.lastIntakeDate
    );
    const refills = targetPrescriptions.filter(
      (item) =>
        item.showRefillMarker && item.status.recommendedVisitDate === dateStr
    );

    let totalDoses = 0;
    let checkedDoses = 0;
    for (const item of activePeriods) {
      for (const med of item.prescription.medications) {
        if (med.isHidden) continue;
        for (const t of med.timings) {
          totalDoses += 1;
          if (isIntakeChecked(dateStr, item.prescription.id, med.id, t)) {
            checkedDoses += 1;
          }
        }
      }
    }

    return {
      activePeriods,
      refills,
      totalDoses,
      checkedDoses,
    };
  };

  const focusedDetails = useMemo(
    () => getDayDetails(focusedDate),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [focusedDate, targetPrescriptions, isIntakeChecked]
  );

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const jumpToDate = (dateStr: string) => {
    const dt = parseLocalDate(dateStr);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
    setFocusedDate(dateStr);
  };

  return (
    <div className="space-y-4">
      {/* 월간 달력 카드 */}
      <section className="rounded-3xl border border-emerald-200/80 bg-white p-4 shadow-sm shadow-emerald-900/5 space-y-3">
        {/* 상단 월 네비게이션 */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={goPrevMonth}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-emerald-50 hover:text-slate-900 transition"
              aria-label="이전 달"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h2 className="flex items-center gap-1.5 px-1 text-base font-extrabold text-slate-900">
              <CalendarIcon className="h-4 w-4 text-emerald-600" />
              <span>
                {viewYear}년 {viewMonth + 1}월
              </span>
            </h2>
            <button
              type="button"
              onClick={goNextMonth}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-emerald-50 hover:text-slate-900 transition"
              aria-label="다음 달"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => jumpToDate(todayStr)}
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100 transition"
          >
            오늘
          </button>
        </div>

        {/* 가족 전체 보기 안내 칩 */}
        {isAllProfiles && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-[11px] font-bold text-emerald-900">
            <Users className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span>
              가족 전체({profiles.length}명)의 복약기간과 처방예정일을 함께 보고 있습니다
            </span>
          </div>
        )}

        {/* 범례 한 줄 */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[10px] font-semibold text-slate-500">
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-3.5 rounded-full bg-emerald-400" />
            복약기간
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            처방예정일
          </span>
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3 text-emerald-500" />
            복용 완료
          </span>
        </div>

        {/* 요일 헤더 */}
        <div className="grid grid-cols-7 text-center text-[11px] font-bold">
          {WEEKDAYS.map((w, idx) => (
            <div
              key={w}
              className={`py-1 ${
                idx === 0
                  ? 'text-rose-500'
                  : idx === 6
                  ? 'text-sky-600'
                  : 'text-slate-500'
              }`}
            >
              {w}
            </div>
          ))}
        </div>

        {/* 날짜 그리드 */}
        <div className="grid grid-cols-7 gap-y-1">
          {calendarDays.map((cell) => {
            const { activePeriods, refills, totalDoses, checkedDoses } =
              getDayDetails(cell.dateStr);
            const isToday = cell.dateStr === todayStr;
            const isFocused = cell.dateStr === focusedDate;
            const isAllChecked = totalDoses > 0 && checkedDoses === totalDoses;

            const visibleBars = activePeriods.slice(0, 3);
            const overflowCount = activePeriods.length - visibleBars.length;

            return (
              <button
                key={cell.dateStr}
                type="button"
                onClick={() => {
                  setFocusedDate(cell.dateStr);
                  if (!cell.inCurrentMonth) {
                    const dt = parseLocalDate(cell.dateStr);
                    setViewYear(dt.getFullYear());
                    setViewMonth(dt.getMonth());
                  }
                }}
                className={`relative flex min-h-[58px] flex-col items-stretch justify-between rounded-xl px-0.5 py-1 text-left transition ${
                  isFocused
                    ? 'bg-emerald-50/90 ring-2 ring-emerald-500/80 z-10'
                    : 'hover:bg-slate-50'
                } ${!cell.inCurrentMonth ? 'opacity-40' : ''}`}
              >
                {/* 날짜 숫자 + 예정일/완료 점 */}
                <div className="flex items-center justify-between px-1">
                  <span
                    className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                      isToday
                        ? 'bg-emerald-500 text-white shadow-2xs'
                        : cell.weekday === 0
                        ? 'text-rose-500'
                        : cell.weekday === 6
                        ? 'text-sky-600'
                        : 'text-slate-700'
                    }`}
                  >
                    {cell.dayNum}
                  </span>

                  <div className="flex items-center gap-0.5">
                    {refills.length > 0 && (
                      <span
                        className="h-2 w-2 rounded-full bg-amber-500 ring-1 ring-white"
                        title="처방예정일"
                      />
                    )}
                    {isAllChecked && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                        title="복용 완료"
                      />
                    )}
                  </div>
                </div>

                {/* 복약기간 연속 컬러 바 */}
                <div className="mt-1 space-y-0.5 px-0.5">
                  {visibleBars.map((item) => {
                    const isStart = cell.dateStr === item.startDate;
                    const isEnd = cell.dateStr === item.lastIntakeDate;
                    const barColor =
                      item.prescription.status === 'completed'
                        ? item.palette.completedBar
                        : item.palette.bar;

                    return (
                      <div
                        key={item.prescription.id}
                        className={`h-1.5 ${barColor} ${
                          isStart && isEnd
                            ? 'rounded-full mx-0.5'
                            : isStart
                            ? 'rounded-l-full ml-0.5 -mr-1'
                            : isEnd
                            ? 'rounded-r-full -ml-1 mr-0.5'
                            : '-mx-1'
                        }`}
                      />
                    );
                  })}
                  {overflowCount > 0 && (
                    <div className="text-[9px] font-bold leading-none text-slate-400 pl-0.5">
                      +{overflowCount}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 선택한 날짜 상세 패널 */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-sm font-extrabold text-slate-900">
              {formatKoreanDate(focusedDate)}
            </div>
            <div className="text-[11px] text-slate-500">
              {focusedDetails.activePeriods.length > 0
                ? `복약 중인 처방 ${focusedDetails.activePeriods.length}건 · 복용 체크 ${focusedDetails.checkedDoses}/${focusedDetails.totalDoses}회`
                : '선택한 날짜의 복약 및 처방예정 일정'}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onJumpToDateIntake(focusedDate)}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 transition"
          >
            <span>복용 체크</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 선택 날짜의 처방예정일 */}
        {focusedDetails.refills.length > 0 && (
          <div className="space-y-1.5">
            {focusedDetails.refills.map(({ owner, prescription, status }) => {
              const badgeCls =
                (owner && PROFILE_BADGE_CLASSES[owner.color]) ||
                PROFILE_BADGE_CLASSES.emerald;
              return (
                <button
                  key={`refill-${prescription.id}`}
                  type="button"
                  onClick={() => {
                    if (owner) {
                      onSwitchToProfile(owner.id, 'prescriptions');
                    }
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-left hover:bg-amber-100/70 transition"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CalendarCheck className="h-4 w-4 shrink-0 text-amber-600" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {isAllProfiles && owner && (
                          <span
                            className={`shrink-0 rounded-md border px-1.5 py-0.2 text-[10px] font-extrabold ${badgeCls}`}
                          >
                            {owner.name}
                          </span>
                        )}
                        <span className="text-[11px] font-extrabold text-amber-800">
                          처방예정일 (병원 방문)
                        </span>
                      </div>
                      <div className="truncate text-xs font-bold text-slate-900">
                        {privacyMode
                          ? '병원 방문 예정'
                          : prescription.hospitalName || prescription.title}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="rounded-full bg-white border border-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                      {status.daysUntilVisit === 0
                        ? '오늘'
                        : status.daysUntilVisit > 0
                        ? `D-${status.daysUntilVisit}`
                        : `D+${Math.abs(status.daysUntilVisit)}`}
                    </span>
                    <ChevronRight className="h-4 w-4 text-amber-400" />
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* 선택 날짜에 복용 중인 처방 목록 */}
        {focusedDetails.activePeriods.length > 0 ? (
          <div className="space-y-2">
            {focusedDetails.activePeriods.map((item, idx) => {
              const dayNumber =
                diffDaysBetween(item.startDate, focusedDate) + 1;
              const visibleMeds = item.prescription.medications.filter(
                (m) => !m.isHidden
              );
              let rxTotal = 0;
              let rxChecked = 0;
              for (const med of visibleMeds) {
                for (const t of med.timings) {
                  rxTotal += 1;
                  if (
                    isIntakeChecked(
                      focusedDate,
                      item.prescription.id,
                      med.id,
                      t
                    )
                  ) {
                    rxChecked += 1;
                  }
                }
              }
              const badgeCls =
                (item.owner && PROFILE_BADGE_CLASSES[item.owner.color]) ||
                PROFILE_BADGE_CLASSES.emerald;

              return (
                <div
                  key={`day-rx-${item.prescription.id}`}
                  className="flex items-center justify-between gap-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`h-8 w-1.5 shrink-0 rounded-full ${item.palette.dot}`}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {isAllProfiles && item.owner && (
                          <span
                            className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold ${badgeCls}`}
                          >
                            {item.owner.name}
                          </span>
                        )}
                        <span className="truncate text-xs font-extrabold text-slate-900">
                          {privacyMode
                            ? `처방전 #${idx + 1}`
                            : item.prescription.hospitalName ||
                              item.prescription.title}
                        </span>
                        {item.prescription.status === 'completed' && (
                          <span className="shrink-0 rounded-md bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                            완료
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {formatShortMonthDay(item.startDate)} ~{' '}
                        {formatShortMonthDay(item.lastIntakeDate)} ·{' '}
                        <strong className="text-slate-700">
                          {dayNumber}일차
                        </strong>
                        /{item.totalDays}일 · 약 {visibleMeds.length}종
                      </div>
                    </div>
                  </div>

                  {rxTotal > 0 && (
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        rxChecked === rxTotal
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-white border border-slate-200 text-slate-600'
                      }`}
                    >
                      {rxChecked}/{rxTotal}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          focusedDetails.refills.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-6 text-center text-xs text-slate-400">
              이 날짜에는 예정된 복약기간이나 처방예정 일정이 없습니다.
            </div>
          )
        )}
      </section>

      {/* 이달의 복약기간 전체 요약 */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
            <Pill className="h-3.5 w-3.5 text-emerald-600" />
            <span>
              {viewMonth + 1}월 복약기간 요약 ({monthOverlappingPrescriptions.length}건)
            </span>
          </h3>
        </div>

        {monthOverlappingPrescriptions.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-400">
            {viewMonth + 1}월에 해당하는 처방 복약기간이 없습니다.
          </p>
        ) : (
          <div className="space-y-2">
            {monthOverlappingPrescriptions.map((item, idx) => {
              const badgeCls =
                (item.owner && PROFILE_BADGE_CLASSES[item.owner.color]) ||
                PROFILE_BADGE_CLASSES.emerald;
              return (
                <button
                  key={`legend-${item.prescription.id}`}
                  type="button"
                  onClick={() => jumpToDate(item.startDate)}
                  className="flex w-full items-center justify-between gap-2 rounded-2xl border border-slate-200/75 bg-slate-50/50 px-3 py-2.5 text-left hover:bg-emerald-50/50 transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`h-3 w-3 shrink-0 rounded-full ${item.palette.dot}`}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {isAllProfiles && item.owner && (
                          <span
                            className={`shrink-0 rounded-md border px-1.5 py-0.2 text-[10px] font-extrabold ${badgeCls}`}
                          >
                            {item.owner.name}
                          </span>
                        )}
                        <Building2 className="h-3 w-3 shrink-0 text-slate-400" />
                        <span className="truncate text-xs font-bold text-slate-900">
                          {privacyMode
                            ? `처방전 #${idx + 1}`
                            : item.prescription.hospitalName ||
                              item.prescription.title}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        복약기간 {formatShortMonthDay(item.startDate)} ~{' '}
                        {formatShortMonthDay(item.lastIntakeDate)} ({item.totalDays}일분)
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    {item.prescription.status === 'active' ? (
                      <>
                        <div className="text-[10px] font-semibold text-slate-400">
                          처방예정일
                        </div>
                        <div
                          className={`text-[11px] font-extrabold ${
                            item.status.urgency === 'expired'
                              ? 'text-rose-600'
                              : item.status.urgency === 'urgent' ||
                                item.status.urgency === 'soon'
                              ? 'text-amber-600'
                              : 'text-emerald-700'
                          }`}
                        >
                          {formatShortMonthDay(item.status.recommendedVisitDate)}
                        </div>
                      </>
                    ) : (
                      <span className="rounded-md bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                        복용 완료
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
