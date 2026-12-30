import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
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

    const body = await request.json();
    const endpoint =
      typeof body?.subscription?.endpoint === 'string'
        ? body.subscription.endpoint.trim()
        : '';
    const p256dh =
      typeof body?.subscription?.keys?.p256dh === 'string'
        ? body.subscription.keys.p256dh.trim()
        : '';
    const auth =
      typeof body?.subscription?.keys?.auth === 'string'
        ? body.subscription.keys.auth.trim()
        : '';
    const deviceLabel =
      typeof body?.deviceLabel === 'string'
        ? body.deviceLabel.trim().slice(0, 60)
        : '';

    if (!endpoint || !p256dh || !auth) {
      return NextResponse.json(
        { error: '유효하지 않은 푸시 구독 정보입니다.' },
        { status: 400 }
      );
    }

    const { error } = await supabase.from('push_subscriptions').upsert(
      {
        user_id: user.id,
        endpoint,
        p256dh,
        auth,
        device_label: deviceLabel,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'endpoint' }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const { count } = await supabase
      .from('push_subscriptions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id);

    return NextResponse.json({
      success: true,
      deviceCount: count ?? 1,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : '푸시 구독 저장 중 오류가 발생했습니다.',
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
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

    const body = await request.json().catch(() => ({}));
    const endpoint =
      typeof body?.endpoint === 'string' ? body.endpoint.trim() : '';

    if (!endpoint) {
      return NextResponse.json(
        { error: '해제할 구독 주소가 필요합니다.' },
        { status: 400 }
      );
    }

    const { error } = await supabase
      .from('push_subscriptions')
      .delete()
      .eq('user_id', user.id)
      .eq('endpoint', endpoint);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const { count } = await supabase
      .from('push_subscriptions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id);

    return NextResponse.json({
      success: true,
      deviceCount: count ?? 0,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : '푸시 구독 해제 중 오류가 발생했습니다.',
      },
      { status: 500 }
    );
  }
}
