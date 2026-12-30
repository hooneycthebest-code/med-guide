'use client';

import React, { useEffect, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  RotateCcw,
  Send,
  Smartphone,
  X,
} from 'lucide-react';
import {
  AlarmSettings,
  DEFAULT_ALARM_SETTINGS,
  MAX_ALARM_SLOTS,
  Prescription,
  Profile,
} from '@/types/medication';
import { downloadPrescriptionAlarmIcs } from '@/lib/icsExport';

interface AlarmSettingsSectionProps {
  alarmSettings: AlarmSettings;
  pushDeviceCount: number;
  activePrescriptions: Prescription[];
  profiles: Profile[];
  isSyncing: boolean;
  onUpdateAlarmSettings: (next: AlarmSettings) => Promise<boolean>;
  onPushDeviceCountChange: (count: number) => void;
}

const PRESET_DAYS = [14, 7, 5, 3, 2, 1, 0];

const HOUR_OPTIONS = Array.from({ length: 17 }, (_, i) => i + 6); // 06:00 ~ 22:00

function formatHourLabel(hour: number): string {
  if (hour === 0) return '오전 12:00';
  if (hour < 12) return `오전 ${String(hour).padStart(2, '0')}:00`;
  if (hour === 12) return '오후 12:00';
  return `오후 ${String(hour - 12).padStart(2, '0')}:00`;
}

function formatDayChip(day: number): string {
  if (day === 0) return '당일';
  if (day === 7) return '7일 전 (1주)';
  return `${day}일 전`;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return '웹 브라우저';
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android 스마트폰';
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Macintosh/i.test(ua)) return 'Mac';
  return '웹 브라우저';
}

export default function AlarmSettingsSection({
  alarmSettings,
  pushDeviceCount,
  activePrescriptions,
  profiles,
  isSyncing,
  onUpdateAlarmSettings,
  onPushDeviceCountChange,
}: AlarmSettingsSectionProps) {
  const [customDayInput, setCustomDayInput] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);

  const [pushSupported, setPushSupported] = useState(false);
  const [isIosNeedsInstall, setIsIosNeedsInstall] = useState(false);
  const [isDeviceSubscribed, setIsDeviceSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [testBusy, setTestBusy] = useState(false);
  const [pushNotice, setPushNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || '';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const ua = window.navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
    setIsIosNeedsInstall(isIos && !isStandalone);

    const supported =
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window;
    setPushSupported(supported);

    if (!supported) return;

    navigator.serviceWorker
      .getRegistration('/sw.js')
      .then((reg) => reg?.pushManager.getSubscription())
      .then((sub) => {
        setIsDeviceSubscribed(Boolean(sub));
      })
      .catch(() => {});
  }, []);

  const sortedDays = [...alarmSettings.daysBefore].sort((a, b) => b - a);
  const isAtMax = sortedDays.length >= MAX_ALARM_SLOTS;

  const updateDays = async (nextDays: number[]) => {
    setCustomError(null);
    const cleaned = Array.from(
      new Set(
        nextDays
          .map((d) => Math.round(Number(d)))
          .filter((d) => Number.isFinite(d) && d >= 0 && d <= 90)
      )
    )
      .sort((a, b) => b - a)
      .slice(0, MAX_ALARM_SLOTS);

    await onUpdateAlarmSettings({
      ...alarmSettings,
      daysBefore: cleaned,
    });
  };

  const handleTogglePresetDay = (day: number) => {
    setCustomError(null);
    if (sortedDays.includes(day)) {
      if (sortedDays.length <= 1) {
        setCustomError('알람은 최소 1개 이상 남겨두거나 알람 스위치를 꺼주세요.');
        return;
      }
      updateDays(sortedDays.filter((d) => d !== day));
    } else {
      if (isAtMax) {
        setCustomError(`알람은 최대 ${MAX_ALARM_SLOTS}개까지 지정할 수 있습니다.`);
        return;
      }
      updateDays([...sortedDays, day]);
    }
  };

  const handleAddCustomDay = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomError(null);
    if (isAtMax) {
      setCustomError(`알람은 최대 ${MAX_ALARM_SLOTS}개까지 지정할 수 있습니다.`);
      return;
    }
    const parsed = Number(customDayInput);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 90) {
      setCustomError('0(당일) ~ 90 사이의 숫자를 입력해 주세요.');
      return;
    }
    if (sortedDays.includes(parsed)) {
      setCustomError('이미 등록된 알림 일수입니다.');
      return;
    }
    setCustomDayInput('');
    updateDays([...sortedDays, parsed]);
  };

  const handleResetDefaults = () => {
    setCustomError(null);
    onUpdateAlarmSettings({ ...DEFAULT_ALARM_SETTINGS });
  };

  const handleEnablePush = async () => {
    setPushNotice(null);
    if (!vapidPublicKey) {
      setPushNotice({
        type: 'err',
        text: '서버에 웹 푸시 키(NEXT_PUBLIC_VAPID_PUBLIC_KEY)가 아직 설정되지 않았습니다.',
      });
      return;
    }
    if (!pushSupported) {
      setPushNotice({
        type: 'err',
        text: isIosNeedsInstall
          ? '아이폰에서는 Safari 공유 → [홈 화면에 추가]로 설치한 뒤 열어주세요.'
          : '현재 브라우저에서는 웹 푸시 알림을 지원하지 않습니다.',
      });
      return;
    }

    setPushBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        throw new Error(
          '브라우저 알림 권한이 거부되었습니다. 기기/브라우저 설정에서 알림을 허용해 주세요.'
        );
      }

      const registration = await navigator.serviceWorker.register('/sw.js', {
        scope: '/',
      });
      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscription: subscription.toJSON(),
          deviceLabel: detectDeviceLabel(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || '푸시 구독 저장에 실패했습니다.');
      }

      setIsDeviceSubscribed(true);
      if (typeof json.deviceCount === 'number') {
        onPushDeviceCountChange(json.deviceCount);
      }
      setPushNotice({
        type: 'ok',
        text: `이 기기(${detectDeviceLabel()})에 푸시 알림이 연결되었습니다! 아래 테스트 버튼으로 바로 확인해 보세요.`,
      });
    } catch (err: unknown) {
      setPushNotice({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : '푸시 알림 설정 중 오류가 발생했습니다.',
      });
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisablePush = async () => {
    setPushNotice(null);
    setPushBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration('/sw.js');
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        const endpoint = subscription.endpoint;
        await subscription.unsubscribe();
        const res = await fetch('/api/push/subscribe', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint }),
        });
        const json = await res.json().catch(() => ({}));
        if (typeof json.deviceCount === 'number') {
          onPushDeviceCountChange(json.deviceCount);
        }
      }
      setIsDeviceSubscribed(false);
      setPushNotice({
        type: 'ok',
        text: '이 기기의 웹 푸시 알림을 해제했습니다.',
      });
    } catch (err: unknown) {
      setPushNotice({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : '푸시 해제 중 오류가 발생했습니다.',
      });
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendTestPush = async () => {
    setPushNotice(null);
    setTestBusy(true);
    try {
      const res = await fetch('/api/push/test', { method: 'POST' });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || '테스트 푸시 발송에 실패했습니다.');
      }
      setPushNotice({
        type: 'ok',
        text: `테스트 푸시를 ${json.sent}대 기기로 보냈습니다! 상단 알림을 확인해 주세요.`,
      });
    } catch (err: unknown) {
      setPushNotice({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : '테스트 푸시 발송 중 오류가 발생했습니다.',
      });
    } finally {
      setTestBusy(false);
    }
  };

  const handleDownloadAllIcs = () => {
    const ok = downloadPrescriptionAlarmIcs(
      activePrescriptions,
      profiles,
      alarmSettings,
      `medguide-refill-alarms.ics`
    );
    if (!ok) {
      setPushNotice({
        type: 'err',
        text: '캘린더에 등록할 복용 중인 처방전이 없습니다.',
      });
    } else {
      setPushNotice({
        type: 'ok',
        text: `진행 중 처방 ${activePrescriptions.length}건의 알람 파일(.ics)을 저장했습니다. 파일을 열면 휴대폰 캘린더에 자동 등록됩니다.`,
      });
    }
  };

  return (
    <section
      id="alarm-settings-section"
      className="rounded-2xl border border-emerald-200/80 bg-white p-4 space-y-4 shadow-xs"
    >
      {/* 헤더 + 전체 알람 ON/OFF */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600">
            <BellRing className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              재처방 알람 설정
            </h2>
            <p className="text-[11px] text-slate-500">
              최대 {MAX_ALARM_SLOTS}개 지정 · 기본 7일·3일·1일 전 오전 9시
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={isSyncing}
          onClick={() =>
            onUpdateAlarmSettings({
              ...alarmSettings,
              enabled: !alarmSettings.enabled,
            })
          }
          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold transition ${
            alarmSettings.enabled
              ? 'bg-emerald-500 text-white shadow-xs'
              : 'bg-slate-200 text-slate-600'
          }`}
        >
          {alarmSettings.enabled ? (
            <>
              <Bell className="h-3.5 w-3.5" />
              <span>켜짐</span>
            </>
          ) : (
            <>
              <BellOff className="h-3.5 w-3.5" />
              <span>꺼짐</span>
            </>
          )}
        </button>
      </div>

      {/* 1. 알람 시점 (최대 5개) */}
      <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold text-slate-800">
            알림 받을 날짜 (재처방 예정일 기준)
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
              isAtMax
                ? 'bg-amber-100 text-amber-800'
                : 'bg-emerald-100 text-emerald-700'
            }`}
          >
            {sortedDays.length} / {MAX_ALARM_SLOTS}개
          </span>
        </div>

        {/* 현재 설정된 알람 칩 */}
        <div className="flex flex-wrap gap-1.5">
          {sortedDays.map((day) => (
            <span
              key={day}
              className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 pl-3 pr-1.5 py-1 text-xs font-extrabold text-emerald-800"
            >
              <span>{formatDayChip(day)}</span>
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => handleTogglePresetDay(day)}
                className="rounded-full p-0.5 text-emerald-600 hover:bg-emerald-200/70 hover:text-emerald-900"
                aria-label={`${formatDayChip(day)} 삭제`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>

        {/* 빠른 프리셋 선택 */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-500">
            빠른 선택 (눌러서 추가/해제)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRESET_DAYS.map((day) => {
              const active = sortedDays.includes(day);
              return (
                <button
                  key={`preset-${day}`}
                  type="button"
                  disabled={isSyncing || (!active && isAtMax)}
                  onClick={() => handleTogglePresetDay(day)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                    active
                      ? 'border-emerald-500 bg-emerald-500 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 disabled:opacity-40'
                  }`}
                >
                  {day === 0 ? '당일' : `${day}일 전`}
                </button>
              );
            })}
          </div>
        </div>

        {/* 직접 일수 입력 (최대 5개) */}
        <form onSubmit={handleAddCustomDay} className="flex items-center gap-2">
          <input
            type="number"
            min={0}
            max={90}
            disabled={isAtMax || isSyncing}
            value={customDayInput}
            onChange={(e) => setCustomDayInput(e.target.value)}
            placeholder={
              isAtMax
                ? `최대 ${MAX_ALARM_SLOTS}개 설정 완료`
                : '직접 입력 (예: 10일 전 → 10)'
            }
            className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-base sm:text-xs text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
          />
          <button
            type="submit"
            disabled={isAtMax || isSyncing || !customDayInput.trim()}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            추가
          </button>
        </form>

        {customError && (
          <p className="text-[11px] font-semibold text-rose-600">
            {customError}
          </p>
        )}

        {/* 알람 기준 시간 (기본 오전 9시) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <Clock className="h-3.5 w-3.5 text-emerald-600" />
            <span>알람 기준 시간 (KST)</span>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={alarmSettings.notifyHour}
              disabled={isSyncing}
              onChange={(e) =>
                onUpdateAlarmSettings({
                  ...alarmSettings,
                  notifyHour: Number(e.target.value),
                  notifyMinute: 0,
                })
              }
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:border-emerald-500 focus:outline-none"
            >
              {HOUR_OPTIONS.map((h) => (
                <option key={h} value={h}>
                  {formatHourLabel(h)}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={isSyncing}
              onClick={handleResetDefaults}
              title="기본값(7·3·1일 전, 오전 9시)으로 복원"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition"
            >
              <RotateCcw className="h-3 w-3" />
              기본값
            </button>
          </div>
        </div>
      </div>

      {/* 2. 스마트폰 웹 푸시 알림 (PWA) */}
      <div className="rounded-2xl border border-emerald-200/75 bg-emerald-50/40 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-emerald-600" />
            <span className="text-xs font-extrabold text-slate-900">
              스마트폰 자동 푸시 알림 (PWA)
            </span>
          </div>
          <span className="rounded-full bg-white border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
            연결된 기기 {pushDeviceCount}대
          </span>
        </div>

        <p className="text-[11px] leading-relaxed text-slate-600">
          앱을 닫아두어도 매일 <strong>{formatHourLabel(alarmSettings.notifyHour)}</strong>에 설정한 D-Day가 도래한 가족 처방예정일을 스마트폰 상단 푸시로 자동 알려줍니다.
        </p>

        {isIosNeedsInstall && (
          <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] leading-relaxed text-sky-900">
            <strong>아이폰(iOS) 안내:</strong> Safari 하단{' '}
            <strong>공유 버튼 → 홈 화면에 추가</strong>로 앱을 설치한 뒤, 홈
            화면 아이콘에서 열어 푸시 알림을 켜주세요.
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {isDeviceSubscribed ? (
            <>
              <button
                type="button"
                disabled={testBusy || pushBusy}
                onClick={handleSendTestPush}
                className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-500 disabled:opacity-50 transition"
              >
                {testBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>테스트 알림 보내기</span>
              </button>
              <button
                type="button"
                disabled={pushBusy || testBusy}
                onClick={handleDisablePush}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50 transition"
              >
                <BellOff className="h-3.5 w-3.5" />
                <span>이 기기 해제</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={pushBusy}
              onClick={handleEnablePush}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 py-2.5 text-xs font-bold text-white shadow-sm shadow-emerald-500/20 hover:from-emerald-600 hover:to-teal-600 disabled:opacity-50 transition"
            >
              {pushBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <BellRing className="h-4 w-4" />
              )}
              <span>이 기기에서 푸시 알림 받기</span>
            </button>
          )}
        </div>
      </div>

      {/* 3. 휴대폰 기본 캘린더(.ics) 알람 내보내기 */}
      <div className="rounded-2xl border border-sky-200/80 bg-sky-50/45 p-3.5 space-y-2.5">
        <div className="flex items-center gap-2">
          <CalendarPlus className="h-4 w-4 text-sky-600" />
          <span className="text-xs font-extrabold text-slate-900">
            휴대폰 기본 캘린더 알람 등록 (.ics)
          </span>
        </div>
        <p className="text-[11px] leading-relaxed text-slate-600">
          아이폰·삼성·구글 캘린더에 현재 복용 중인 처방전의 재처방 예정일과{' '}
          <strong>
            {sortedDays.map((d) => (d === 0 ? '당일' : `${d}일 전`)).join(' · ')} ({formatHourLabel(alarmSettings.notifyHour)})
          </strong>{' '}
          알람을 한 번에 등록합니다. (오프라인에서도 100% 알림 보장)
        </p>
        <button
          type="button"
          onClick={handleDownloadAllIcs}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-sky-300 bg-white py-2.5 text-xs font-bold text-sky-700 hover:bg-sky-50 active:scale-[0.99] transition"
        >
          <CalendarPlus className="h-4 w-4" />
          <span>
            복용 중 처방 전체 ({activePrescriptions.length}건) 캘린더 알람 저장
          </span>
        </button>
      </div>

      {/* 상태 알림 피드백 */}
      {pushNotice && (
        <div
          className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed ${
            pushNotice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{pushNotice.text}</span>
        </div>
      )}
    </section>
  );
}
