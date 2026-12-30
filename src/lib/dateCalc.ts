import { IntakeTiming, MealRelation, Prescription } from '@/types/medication';

export const TIMING_META: Record<
  IntakeTiming,
  { label: string; subLabel: string; timeHint: string; badgeClass: string }
> = {
  morning: {
    label: '아침',
    subLabel: 'Morning',
    timeHint: '07:30 ~ 09:00',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  lunch: {
    label: '점심',
    subLabel: 'Lunch',
    timeHint: '12:00 ~ 13:30',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  dinner: {
    label: '저녁',
    subLabel: 'Dinner',
    timeHint: '18:00 ~ 19:30',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  bedtime: {
    label: '취침 전',
    subLabel: 'Bedtime',
    timeHint: '22:00 ~ 23:30',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
  },
};

export const MEAL_RELATION_META: Record<
  MealRelation,
  { label: string; badgeClass: string }
> = {
  after_30m: {
    label: '식후 30분',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  immediately_after: {
    label: '식직후 즉시',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
  },
  before_30m: {
    label: '식전 30분',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  empty_stomach: {
    label: '공복 복용',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
  },
  anytime: {
    label: '식사 무관',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

/**
 * 로컬 타임존 기준 YYYY-MM-DD 반환
 */
export function getTodayDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * YYYY-MM-DD 문자열을 로컬 자정 Date 객체로 변환
 */
export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

/**
 * 특정 날짜(YYYY-MM-DD)에 일수를 더한 YYYY-MM-DD 반환
 */
export function addDaysToDateString(dateStr: string, days: number): string {
  const dt = parseLocalDate(dateStr);
  dt.setDate(dt.getDate() + days);
  return getTodayDateString(dt);
}

/**
 * 두 날짜(YYYY-MM-DD) 사이의 일수 차이 (target - base)
 */
export function diffDaysBetween(baseDateStr: string, targetDateStr: string): number {
  const base = parseLocalDate(baseDateStr).getTime();
  const target = parseLocalDate(targetDateStr).getTime();
  return Math.round((target - base) / (1000 * 60 * 60 * 24));
}

/**
 * 한국어 날짜 포맷 (예: 2026년 10월 23일 (금))
 */
export function formatKoreanDate(dateStr: string, includeWeekday = true): string {
  if (!dateStr) return '-';
  const dt = parseLocalDate(dateStr);
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  const y = dt.getFullYear();
  const m = dt.getMonth() + 1;
  const d = dt.getDate();
  const w = weekdays[dt.getDay()];
  return includeWeekday ? `${y}년 ${m}월 ${d}일 (${w})` : `${y}.${String(m).padStart(2, '0')}.${String(d).padStart(2, '0')}`;
}

export interface PrescriptionScheduleStatus {
  prescribedDate: string;
  endDate: string;          // 복용 종료(소진) 예정일
  recommendedVisitDate: string; // 재처방 병원 방문 예정일
  elapsedDays: number;      // 처방일로부터 경과 일수 (1일차~)
  remainingDays: number;    // 약 소진까지 남은 일수 (D-Day)
  daysUntilVisit: number;   // 재처방 방문 예정일까지 남은 일수
  progressPercent: number;  // 복용 진행률 (0 ~ 100)
  urgency: 'safe' | 'soon' | 'urgent' | 'expired' | 'completed';
  urgencyLabel: string;
  urgencyDescription: string;
}

/**
 * 처방전의 복용 진행 상태와 재처방(병원 방문) 예정일 계산
 */
export function calculatePrescriptionStatus(
  prescription: Prescription,
  todayStr: string = getTodayDateString()
): PrescriptionScheduleStatus {
  const totalDays = Math.max(1, Number(prescription.totalDays) || 1);
  // 복용 종료 예정일: 처방일로부터 totalDays일 뒤 (처방 당일부터 복용 시작 기준, 소진일은 +totalDays)
  const endDate = addDaysToDateString(prescription.prescribedDate, totalDays);
  const recommendedVisitDate =
    prescription.nextVisitDate && prescription.nextVisitDate.trim().length > 0
      ? prescription.nextVisitDate
      : endDate;

  const elapsedRaw = diffDaysBetween(prescription.prescribedDate, todayStr);
  const elapsedDays = Math.min(Math.max(0, elapsedRaw + 1), totalDays);
  const remainingDays = diffDaysBetween(todayStr, endDate);
  const daysUntilVisit = diffDaysBetween(todayStr, recommendedVisitDate);

  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round((Math.max(0, elapsedRaw) / totalDays) * 100))
  );

  const leadDays = prescription.alertLeadDays ?? 3;

  if (prescription.status === 'completed') {
    return {
      prescribedDate: prescription.prescribedDate,
      endDate,
      recommendedVisitDate,
      elapsedDays,
      remainingDays,
      daysUntilVisit,
      progressPercent: 100,
      urgency: 'completed',
      urgencyLabel: '복용 완료',
      urgencyDescription: '처방된 약 복용이 완료되었습니다.',
    };
  }

  if (daysUntilVisit < 0) {
    return {
      prescribedDate: prescription.prescribedDate,
      endDate,
      recommendedVisitDate,
      elapsedDays,
      remainingDays,
      daysUntilVisit,
      progressPercent: 100,
      urgency: 'expired',
      urgencyLabel: `재처방일 ${Math.abs(daysUntilVisit)}일 경과 (D+${Math.abs(daysUntilVisit)})`,
      urgencyDescription: '처방된 약이 모두 소진되었거나 재방문 예정일이 지났습니다. 병원 방문 후 새 처방을 등록하세요.',
    };
  }

  if (daysUntilVisit === 0) {
    return {
      prescribedDate: prescription.prescribedDate,
      endDate,
      recommendedVisitDate,
      elapsedDays,
      remainingDays,
      daysUntilVisit,
      progressPercent,
      urgency: 'urgent',
      urgencyLabel: '오늘 재처방 방문일 (D-Day)',
      urgencyDescription: '오늘이 병원 재방문(재처방) 예정일입니다. 약이 떨어지지 않도록 병원에 방문하세요!',
    };
  }

  if (daysUntilVisit <= leadDays) {
    return {
      prescribedDate: prescription.prescribedDate,
      endDate,
      recommendedVisitDate,
      elapsedDays,
      remainingDays,
      daysUntilVisit,
      progressPercent,
      urgency: 'soon',
      urgencyLabel: `재처방 방문 D-${daysUntilVisit}`,
      urgencyDescription: `약 소진까지 ${remainingDays}일 남았습니다. ${formatKoreanDate(recommendedVisitDate)}까지 병원 재방문을 권장합니다.`,
    };
  }

  return {
    prescribedDate: prescription.prescribedDate,
    endDate,
    recommendedVisitDate,
    elapsedDays,
    remainingDays,
    daysUntilVisit,
    progressPercent,
    urgency: 'safe',
    urgencyLabel: `재처방까지 D-${daysUntilVisit}`,
    urgencyDescription: `현재 ${elapsedDays}일차 복용 중입니다 (잔여 ${remainingDays}일분).`,
  };
}

/**
 * 재처방 알림(본인 상단 알림·배지 및 Main 사용자의 가족 처방예정일 알림)에
 * 노출할지 여부를 판별합니다.
 * - 아직 처방기간(처방일 ~ 마지막 복용일) 내에 있거나 미래 예정이면 표시
 * - 처방기간이 지났고 재처방 예정일도 지난 경우, 경과 후 maxExpiredDays(기본 7일) 이내만 표시
 */
export function isRefillAlertWithinWindow(
  prescription: Prescription,
  status: PrescriptionScheduleStatus,
  todayStr: string = getTodayDateString(),
  maxExpiredDays = 7
): boolean {
  const totalDays = Math.max(1, Number(prescription.totalDays) || 1);
  const lastIntakeDate = addDaysToDateString(
    prescription.prescribedDate,
    totalDays - 1
  );
  if (todayStr <= lastIntakeDate) {
    return true;
  }
  return status.daysUntilVisit >= -maxExpiredDays;
}

