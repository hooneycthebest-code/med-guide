import { NextResponse } from 'next/server';
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { addDaysToDateString, diffDaysBetween } from '@/lib/dateCalc';
import {
  isWebPushConfigured,
  sendWebPushToSubscription,
} from '@/lib/webPushServer';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * 한국 시간(KST, UTC+9) 기준 현재 날짜(YYYY-MM-DD)와 시(0~23)를 반환합니다.
 */
function getCurrentKstDateAndHour(): { todayKst: string; hourKst: number } {
  const now = new Date();
  const kstMs = now.getTime() + 9 * 60 * 60 * 1000;
  const kstDate = new Date(kstMs);
  const y = kstDate.getUTCFullYear();
  const m = String(kstDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(kstDate.getUTCDate()).padStart(2, '0');
  return {
    todayKst: `${y}-${m}-${d}`,
    hourKst: kstDate.getUTCHours(),
  };
}

async function handleDispatch(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get('authorization') || '';
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!isWebPushConfigured()) {
    return NextResponse.json(
      { error: 'VAPID keys are not configured.' },
      { status: 500 }
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json(
      {
        error:
          'SUPABASE_SERVICE_ROLE_KEY is required on the server to run scheduled alarm dispatch.',
      },
      { status: 500 }
    );
  }

  const url = new URL(request.url);
  const ignoreHour = url.searchParams.get('ignoreHour') === 'true';

  const { todayKst, hourKst } = getCurrentKstDateAndHour();
  const admin = createSupabaseAdmin<Database>(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. 푸시 구독이 1건 이상 존재하는 계정 조회
  const { data: allSubs, error: subErr } = await admin
    .from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth');

  if (subErr) {
    return NextResponse.json({ error: subErr.message }, { status: 500 });
  }
  if (!allSubs || allSubs.length === 0) {
    return NextResponse.json({
      success: true,
      todayKst,
      hourKst,
      message: 'No subscribed devices.',
      sentNotifications: 0,
    });
  }

  const subsByUser = new Map<string, typeof allSubs>();
  for (const sub of allSubs) {
    const list = subsByUser.get(sub.user_id) ?? [];
    list.push(sub);
    subsByUser.set(sub.user_id, list);
  }

  const userIds = Array.from(subsByUser.keys());

  // 2. 해당 계정들의 알람 설정, 프로필, 활성 처방전, 오늘 발송 로그 조회
  const [settingsRes, profilesRes, rxRes, logsRes] = await Promise.all([
    admin.from('alarm_settings').select('*').in('user_id', userIds),
    admin.from('profiles').select('id, user_id, name').in('user_id', userIds),
    admin
      .from('prescriptions')
      .select(
        'id, user_id, profile_id, title, hospital_name, prescribed_date, total_days, next_visit_date, status, is_hidden'
      )
      .in('user_id', userIds)
      .eq('status', 'active')
      .eq('is_hidden', false),
    admin
      .from('alarm_dispatch_logs')
      .select('prescription_id, target_date, days_before')
      .in('user_id', userIds)
      .eq('target_date', todayKst),
  ]);

  if (settingsRes.error || profilesRes.error || rxRes.error || logsRes.error) {
    return NextResponse.json(
      {
        error:
          settingsRes.error?.message ||
          profilesRes.error?.message ||
          rxRes.error?.message ||
          logsRes.error?.message,
      },
      { status: 500 }
    );
  }

  const settingsByUser = new Map(
    (settingsRes.data ?? []).map((s) => [s.user_id, s])
  );
  const profileNameById = new Map(
    (profilesRes.data ?? []).map((p) => [p.id, p.name])
  );
  const sentKeys = new Set(
    (logsRes.data ?? []).map(
      (l) => `${l.prescription_id}__${l.target_date}__${l.days_before}`
    )
  );

  let sentNotifications = 0;
  let matchedPrescriptions = 0;
  const expiredSubIds: string[] = [];

  for (const rx of rxRes.data ?? []) {
    const setting = settingsByUser.get(rx.user_id);
    const enabled = setting ? setting.enabled : true;
    const notifyHour = setting ? setting.notify_hour : 9;
    const daysBefore = setting?.days_before?.length
      ? setting.days_before.slice(0, 5)
      : [7, 3, 1];

    if (!enabled) continue;
    if (!ignoreHour && notifyHour !== hourKst) continue;

    const totalDays = Math.max(1, Number(rx.total_days) || 1);
    const visitDate =
      rx.next_visit_date && rx.next_visit_date.trim().length > 0
        ? rx.next_visit_date
        : addDaysToDateString(rx.prescribed_date, totalDays);

    const daysUntilVisit = diffDaysBetween(todayKst, visitDate);
    if (!daysBefore.includes(daysUntilVisit)) continue;

    const logKey = `${rx.id}__${todayKst}__${daysUntilVisit}`;
    if (sentKeys.has(logKey)) continue;

    matchedPrescriptions += 1;
    const userSubs = subsByUser.get(rx.user_id) ?? [];
    const ownerName = profileNameById.get(rx.profile_id) || '';
    const placeName = rx.hospital_name || rx.title || '병원';
    const dLabel =
      daysUntilVisit === 0
        ? '오늘이 재처방 방문일입니다!'
        : `재처방 방문 ${daysUntilVisit}일 전입니다`;

    const title = ownerName
      ? `[${ownerName}] ${dLabel}`
      : `MedGuide · ${dLabel}`;
    const body = `${placeName} (예정일 ${visitDate}) · 약이 떨어지기 전에 병원 방문 일정을 확인해 주세요.`;

    let deliveredAny = false;
    for (const sub of userSubs) {
      const res = await sendWebPushToSubscription(sub, {
        title,
        body,
        url: '/',
        tag: `medguide-${rx.id}-${daysUntilVisit}`,
      });
      if (res.ok) {
        deliveredAny = true;
        sentNotifications += 1;
      } else if (res.expired) {
        expiredSubIds.push(sub.id);
      }
    }

    if (deliveredAny) {
      sentKeys.add(logKey);
      await admin.from('alarm_dispatch_logs').upsert(
        {
          user_id: rx.user_id,
          prescription_id: rx.id,
          target_date: todayKst,
          days_before: daysUntilVisit,
        },
        { onConflict: 'prescription_id,target_date,days_before' }
      );
    }
  }

  if (expiredSubIds.length > 0) {
    await admin.from('push_subscriptions').delete().in('id', expiredSubIds);
  }

  return NextResponse.json({
    success: true,
    todayKst,
    hourKst,
    matchedPrescriptions,
    sentNotifications,
    cleanedExpiredSubscriptions: expiredSubIds.length,
  });
}

export async function GET(request: Request) {
  return handleDispatch(request);
}

export async function POST(request: Request) {
  return handleDispatch(request);
}
