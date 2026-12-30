import {
  AlarmSettings,
  DEFAULT_ALARM_SETTINGS,
  Prescription,
  Profile,
} from '@/types/medication';
import { calculatePrescriptionStatus, getTodayDateString } from '@/lib/dateCalc';

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatIcsLocalDateTime(
  dateStr: string,
  hour: number,
  minute: number
): string {
  const cleanDate = dateStr.replace(/-/g, '');
  return `${cleanDate}T${pad2(hour)}${pad2(minute)}00`;
}

function formatIcsUtcStamp(date: Date = new Date()): string {
  return (
    date.getUTCFullYear() +
    pad2(date.getUTCMonth() + 1) +
    pad2(date.getUTCDate()) +
    'T' +
    pad2(date.getUTCHours()) +
    pad2(date.getUTCMinutes()) +
    pad2(date.getUTCSeconds()) +
    'Z'
  );
}

/**
 * 처방전 목록과 사용자 알람 설정(최대 5개 D-Day, 기본 7·3·1일 전, 오전 9시)을 기반으로
 * iPhone·삼성·구글 캘린더에서 바로 열리는 표준 RFC 5545 (.ics) 문자열을 생성합니다.
 */
export function buildPrescriptionsAlarmIcs(
  prescriptions: Prescription[],
  profiles: Profile[],
  settings: AlarmSettings = DEFAULT_ALARM_SETTINGS
): string {
  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const todayStr = getTodayDateString();
  const stamp = formatIcsUtcStamp();
  const notifyHour = Number.isInteger(settings.notifyHour)
    ? Math.min(23, Math.max(0, settings.notifyHour))
    : 9;
  const notifyMinute = Number.isInteger(settings.notifyMinute)
    ? Math.min(59, Math.max(0, settings.notifyMinute))
    : 0;

  const endHour = notifyHour < 23 ? notifyHour + 1 : 23;
  const endMinute = notifyHour < 23 ? notifyMinute : 59;

  const uniqueDays = Array.from(
    new Set(
      (settings.daysBefore || [7, 3, 1])
        .map((d) => Math.round(Number(d)))
        .filter((d) => Number.isFinite(d) && d >= 0 && d <= 90)
    )
  )
    .sort((a, b) => b - a)
    .slice(0, 5);

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MedGuide//Refill Alarm Calendar//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:MedGuide 재처방 알람',
    'X-WR-TIMEZONE:Asia/Seoul',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Seoul',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:+0900',
    'TZOFFSETTO:+0900',
    'TZNAME:KST',
    'DTSTART:19700101T000000',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];

  for (const rx of prescriptions) {
    if (rx.status !== 'active' || rx.isHidden) continue;
    const status = calculatePrescriptionStatus(rx, todayStr);
    const visitDate = status.recommendedVisitDate;
    if (!visitDate || !/^\d{4}-\d{2}-\d{2}$/.test(visitDate)) continue;

    const owner = profileMap.get(rx.profileId);
    const ownerPrefix = owner ? `[${owner.name}] ` : '';
    const placeName = rx.hospitalName || rx.title || '병원';
    const summary = `${ownerPrefix}재처방 병원 방문 예정 (${placeName})`;
    const medNames = rx.medications
      .filter((m) => !m.isHidden)
      .map((m) => m.name)
      .join(', ');

    const descParts = [
      `처방명: ${rx.title || placeName}`,
      rx.hospitalName ? `처방 병원: ${rx.hospitalName}` : '',
      rx.pharmacyName ? `조제 약국: ${rx.pharmacyName}` : '',
      `처방일: ${rx.prescribedDate} (${rx.totalDays}일분)`,
      medNames ? `복용 약품: ${medNames}` : '',
      `설정 알람: ${uniqueDays.map((d) => (d === 0 ? '당일' : `${d}일 전`)).join(', ')} (${pad2(notifyHour)}:${pad2(notifyMinute)})`,
    ].filter(Boolean);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:medguide-refill-${rx.id}@medguide.app`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(
      `DTSTART;TZID=Asia/Seoul:${formatIcsLocalDateTime(
        visitDate,
        notifyHour,
        notifyMinute
      )}`
    );
    lines.push(
      `DTEND;TZID=Asia/Seoul:${formatIcsLocalDateTime(
        visitDate,
        endHour,
        endMinute
      )}`
    );
    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`);
    if (rx.hospitalName) {
      lines.push(`LOCATION:${escapeIcsText(rx.hospitalName)}`);
    }

    for (const d of uniqueDays) {
      const trigger = d === 0 ? 'PT0M' : `-P${d}D`;
      const alarmLabel =
        d === 0
          ? `${ownerPrefix}오늘이 ${placeName} 재처방 방문 예정일입니다!`
          : `${ownerPrefix}${placeName} 재처방 방문일 ${d}일 전입니다.`;
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`TRIGGER:${trigger}`);
      lines.push(`DESCRIPTION:${escapeIcsText(alarmLabel)}`);
      lines.push('END:VALARM');
    }

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

export function downloadPrescriptionAlarmIcs(
  prescriptions: Prescription[],
  profiles: Profile[],
  settings: AlarmSettings,
  filename: string
): boolean {
  const activeValid = prescriptions.filter(
    (rx) => rx.status === 'active' && !rx.isHidden
  );
  if (activeValid.length === 0) return false;

  const icsContent = buildPrescriptionsAlarmIcs(
    activeValid,
    profiles,
    settings
  );
  const blob = new Blob([icsContent], {
    type: 'text/calendar;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.ics') ? filename : `${filename}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return true;
}
