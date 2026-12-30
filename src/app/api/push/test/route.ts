import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  isWebPushConfigured,
  sendWebPushToSubscription,
} from '@/lib/webPushServer';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    if (!isWebPushConfigured()) {
      return NextResponse.json(
        {
          error:
            '서버에 VAPID 키(NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)가 설정되지 않았습니다.',
        },
        { status: 500 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: '로그인이 필요합니다.' },
        { status: 401 }
      );
    }

    const { data: subs, error } = await supabase
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!subs || subs.length === 0) {
      return NextResponse.json(
        { error: '먼저 [이 기기에서 푸시 알림 받기]를 켜주세요.' },
        { status: 400 }
      );
    }

    let sent = 0;
    const expiredIds: string[] = [];

    for (const sub of subs) {
      const res = await sendWebPushToSubscription(sub, {
        title: 'MedGuide 알람 테스트',
        body: '재처방 예정일 알람이 정상적으로 연결되었습니다! 설정한 날짜 오전 9시에 알려드릴게요.',
        url: '/',
        tag: `medguide-test-${Date.now()}`,
      });
      if (res.ok) {
        sent += 1;
      } else if (res.expired) {
        expiredIds.push(sub.id);
      }
    }

    if (expiredIds.length > 0) {
      await supabase
        .from('push_subscriptions')
        .delete()
        .in('id', expiredIds)
        .eq('user_id', user.id);
    }

    if (sent === 0) {
      return NextResponse.json(
        {
          error:
            '등록된 푸시 구독이 만료되었거나 전송에 실패했습니다. 푸시 알림을 껐다가 다시 켜주세요.',
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      sent,
      cleaned: expiredIds.length,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : '테스트 푸시 발송 중 오류가 발생했습니다.',
      },
      { status: 500 }
    );
  }
}
