export const FAMILY_EMAIL_DOMAIN = 'family.medguide.app';
const FAMILY_PASSWORD_PREFIX = 'mg_family_v1_';

export function normalizeFamilyId(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateFamilyId(raw: string): string | null {
  const normalized = normalizeFamilyId(raw);
  if (!normalized) {
    return '가족 공용 아이디를 입력해 주세요.';
  }
  if (normalized.length < 3 || normalized.length > 24) {
    return '가족 공용 아이디는 3~24자 이내로 입력해 주세요.';
  }
  if (!/^[a-z0-9_-]+$/.test(normalized)) {
    return '아이디는 영문 소문자, 숫자, 밑줄(_), 하이픈(-)만 사용할 수 있습니다.';
  }
  return null;
}

export function isFamilyAuthEmail(email?: string | null): boolean {
  return Boolean(
    email && email.toLowerCase().endsWith(`@${FAMILY_EMAIL_DOMAIN}`)
  );
}

export function extractFamilyIdFromEmail(email?: string | null): string | null {
  if (!email || !isFamilyAuthEmail(email)) return null;
  const idx = email.indexOf('@');
  return idx > 0 ? email.slice(0, idx) : null;
}

/**
 * 가족 공용 아이디 + 4자 이상 비밀번호를 Supabase Auth 자격 증명으로 변환합니다.
 * (기존에 이메일로 가입했던 계정도 '@'가 포함된 경우 그대로 호환 로그인 가능)
 */
export function toSupabaseAuthCredentials(
  rawIdOrEmail: string,
  rawPassword: string
): { email: string; password: string; isFamilyId: boolean } {
  const trimmed = rawIdOrEmail.trim();
  if (trimmed.includes('@')) {
    return {
      email: trimmed,
      password: rawPassword,
      isFamilyId: false,
    };
  }
  return {
    email: `${normalizeFamilyId(trimmed)}@${FAMILY_EMAIL_DOMAIN}`,
    password: `${FAMILY_PASSWORD_PREFIX}${rawPassword}`,
    isFamilyId: true,
  };
}
