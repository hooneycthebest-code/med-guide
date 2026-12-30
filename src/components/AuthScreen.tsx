'use client';

import React, { useState } from 'react';
import {
  Heart,
  KeyRound,
  Loader2,
  Lock,
  Pill,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  normalizeFamilyId,
  toSupabaseAuthCredentials,
  validateFamilyId,
} from '@/lib/familyAuth';

interface AuthScreenProps {
  initialError?: string | null;
}

function mapAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return '가족 공용 아이디 또는 비밀번호가 올바르지 않습니다.';
  }
  if (
    lower.includes('email not confirmed') ||
    lower.includes('email_address_invalid') ||
    (lower.includes('email address') && lower.includes('invalid'))
  ) {
    return 'Supabase 설정에서 이메일 인증(Confirm email)이 켜져 있어 가상 가족 아이디를 생성할 수 없습니다. Supabase 대시보드 → Authentication → Providers → Email에서 Confirm email을 OFF로 끄고 저장한 뒤 다시 시도해 주세요.';
  }
  if (lower.includes('user already registered')) {
    return '이미 사용 중인 가족 공용 아이디입니다. 다른 아이디를 입력하거나 로그인을 진행해 주세요.';
  }
  if (lower.includes('password should be at least')) {
    return '비밀번호는 4자 이상 입력해 주세요.';
  }
  return message;
}

export default function AuthScreen({ initialError }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [fullName, setFullName] = useState('');
  const [familyId, setFamilyId] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialError || null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedId = familyId.trim();
    if (!trimmedId || !password) {
      setErrorMsg('가족 공용 아이디와 비밀번호를 모두 입력해 주세요.');
      return;
    }

    if (mode === 'signup') {
      if (!fullName.trim()) {
        setErrorMsg('처방전 자동 매칭을 위해 첫 프로필 실명을 입력해 주세요.');
        return;
      }
      const idErr = validateFamilyId(trimmedId);
      if (idErr) {
        setErrorMsg(idErr);
        return;
      }
      if (password.length < 4) {
        setErrorMsg('가족 공용 비밀번호는 4자 이상으로 설정해 주세요.');
        return;
      }
      if (password !== passwordConfirm) {
        setErrorMsg('비밀번호 확인이 일치하지 않습니다.');
        return;
      }
    } else if (!trimmedId.includes('@')) {
      const idErr = validateFamilyId(trimmedId);
      if (idErr) {
        setErrorMsg(idErr);
        return;
      }
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const creds = toSupabaseAuthCredentials(trimmedId, password);

      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: creds.email,
          password: creds.password,
        });
        if (error) throw error;

        // 로그인 시 대표(Main) 프로필로 시작하도록 이전 선택 초기화
        try {
          window.localStorage.removeItem('med_guide_active_profile_v1');
        } catch {
          // ignore
        }
      } else {
        const normalizedId = normalizeFamilyId(trimmedId);
        const { data, error } = await supabase.auth.signUp({
          email: creds.email,
          password: creds.password,
          options: {
            data: {
              full_name: fullName.trim(),
              family_id: normalizedId,
            },
          },
        });
        if (error) throw error;

        if (!data.session) {
          setInfoMsg(
            '가족 계정은 생성되었지만 이메일 인증이 활성화되어 자동 로그인되지 않았습니다. Supabase 대시보드 → Authentication → Providers → Email에서 Confirm email을 끄시면 즉시 로그인됩니다.'
          );
          setMode('login');
          setPassword('');
          setPasswordConfirm('');
        } else {
          try {
            window.localStorage.removeItem('med_guide_active_profile_v1');
          } catch {
            // ignore
          }
        }
      }
    } catch (err: unknown) {
      setErrorMsg(
        mapAuthError(
          err instanceof Error ? err.message : '인증 처리 중 오류가 발생했습니다.'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-sm space-y-6">
        {/* 브랜드 헤더 */}
        <div className="text-center space-y-2.5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-500 text-white shadow-lg shadow-emerald-500/25">
            <Pill className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            MedGuide
          </h1>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
            <Heart className="h-3.5 w-3.5 fill-emerald-500 text-emerald-500" />
            <span>꾸준한 복약이 빠른 회복의 시작입니다</span>
          </div>
          <p className="text-xs leading-relaxed text-slate-500">
            개인 이메일·구글 계정 노출 없이
            <br />
            <strong className="font-semibold text-slate-700">
              가족 공용 아이디
            </strong>
            로 모두의 복약 현황을 함께 관리하세요
          </p>
        </div>

        {/* 로그인 / 새 가족 만들기 카드 */}
        <div className="rounded-3xl border border-emerald-100 bg-white/95 p-5 shadow-xl shadow-emerald-900/5 space-y-4">
          <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 border border-slate-200/80">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                mode === 'login'
                  ? 'bg-emerald-500 text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              가족 로그인
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                mode === 'signup'
                  ? 'bg-emerald-500 text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              새 가족 만들기
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  첫 복약 프로필 실명 *
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="예: 홍길동 (처방전 자동 매칭용)"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3.5 py-2.5 text-base sm:text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  가족 구성원은 로그인 후 언제든 추가하고 가족 전체 보기로 함께 확인할 수 있습니다.
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                가족 공용 아이디
              </label>
              <div className="relative">
                <Users className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="username"
                  value={familyId}
                  onChange={(e) => setFamilyId(e.target.value)}
                  placeholder="예: admin 또는 choi_family"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3.5 py-2.5 text-base sm:text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>
              {mode === 'signup' && (
                <p className="mt-1 text-[11px] text-slate-500">
                  영문 소문자·숫자·밑줄(_) 3~24자 (가족과 함께 공유할 아이디)
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                가족 공용 비밀번호
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={4}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'login' ? '비밀번호 입력' : '4자 이상 (예: 5414)'}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3.5 py-2.5 text-base sm:text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  비밀번호 확인
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={4}
                    autoComplete="new-password"
                    value={passwordConfirm}
                    onChange={(e) => setPasswordConfirm(e.target.value)}
                    placeholder="비밀번호 다시 입력"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3.5 py-2.5 text-base sm:text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-relaxed text-rose-700">
                {errorMsg}
              </div>
            )}

            {infoMsg && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs leading-relaxed text-emerald-800">
                {infoMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 py-3 text-sm font-bold text-white shadow-md shadow-emerald-500/25 hover:from-emerald-600 hover:to-teal-600 disabled:opacity-60 active:scale-[0.99] transition"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {mode === 'login' ? '가족 공용 아이디로 로그인' : '가족 공용 아이디 만들기'}
              </span>
            </button>
          </form>
        </div>

        <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          <span>가족별로 데이터가 완전히 분리되어 Supabase에 안전하게 보관됩니다</span>
        </p>
      </div>
    </div>
  );
}
