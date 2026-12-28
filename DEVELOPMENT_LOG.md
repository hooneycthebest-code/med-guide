# 💊 MedGuide (복약지도 & 재처방 알림 웹앱) 개발 및 진행 상황 로그

## 1. 프로젝트 기본 정보
- **프로젝트명**: MedGuide (복약지도 & 재처방 알림 웹앱)
- **목적**: 병원·약국에서 받아온 약의 모양·색상, 효능, 효능을 저해하는 피해야 할 조건(술·담배·음식·목욕·수혈 등), 복용 시간, 그리고 재처방 병원 방문 예정일(D-Day)을 스마트폰에서 한눈에 관리하는 웹앱
- **개발 환경**: Next.js 16.5.0 (App Router, Turbopack) + React 19.3 + TypeScript + Tailwind CSS v4 + Lucide Icons + Gemini Vision API + Supabase (PostgreSQL + Auth + RLS)
- **저장 위치**: `D:\Antigravity\med-guide`
- **로컬 실행 주소**: `http://127.0.0.1:3002` (`npm.cmd run dev`)
- **Supabase 프로젝트**: `med-guide` (`zxerfokzxlajunkogyks`, 서울 `ap-northeast-2`)

---

## 2. 현재 상태 요약 (2026-12-28 기준)
- Stage 0 ~ Stage 5 구현 완료
- Next.js 보안 업그레이드 (`16.4.3` → `16.5.0`) 완료
- 스마트폰 중심 모바일 퍼스트 UX 개편 완료
- Supabase PostgreSQL + Auth + RLS 클라우드 연동 완료
- 알약 모양·색상 시각 구분, 피해야 할 조건 팝업 안내, 화면 가림 모드, 개별 처방 숨김, DB 영구 삭제(2차 안전 확인 팝업) 구현 완료
- GitHub 배포 및 Vercel 웹앱 배포 준비 완료

---

## 3. 개발 단계별 진행 상태

### Stage 0 ~ Stage 3: 초기 기획 및 프로토타입 (`2026-10-23`)
- 프로젝트 초기화, 4대 질문 기획(`PROJECT_IDEA.md`), 데이터 모델·재처방 D-Day 계산 엔진(`src/lib/dateCalc.ts`), Gemini Vision 약봉투 스캔 및 약효 조회 API(`src/app/api/analyze-prescription/route.ts`) 구현

### Stage 4: Next.js 보안 업데이트 및 스마트폰 중심 UX 개편 (`2026-12-07`)
- `next`, `eslint-config-next` `16.4.3` → `16.5.0` 보안 업그레이드 및 `experimental.agentUpgrade: "security"` 반영
- 초슬림 상단 헤더, 하단 고정 4탭 내비게이션(`오늘 복용` · `재처방·처방전` · `+ 등록` · `관리`), 정보 다이어트 카드, 바텀시트 모달 적용

### Stage 5: Supabase 클라우드 DB·인증 연동 및 실사용 안전/프라이버시 기능 구현 (`2026-12-28`)
- **Supabase DB & 보안**:
  - `profiles`, `prescriptions`(with `is_hidden`), `medications`(with `pill_shape`, `pill_color`, `pill_imprint`, `avoid_conditions jsonb`), `intake_logs` 테이블 및 FK/조회 인덱스 생성
  - 전 테이블 RLS 활성화 + 본인(`auth.uid() = user_id`) 전용 CRUD 정책 16개 적용 + `anon` 권한 차단
- **인증 및 세션 관리**:
  - `@supabase/supabase-js`, `@supabase/ssr` 설치, `src/lib/supabase/client.ts`, `server.ts`, Next.js 16 `src/proxy.ts`, `src/app/auth/callback/route.ts`, `src/components/AuthScreen.tsx` 구현
  - 이메일/비밀번호 로그인·회원가입 기본 활성화 (Google 로그인은 `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH=true` 설정 시 활성화)
  - `src/hooks/useMedStorage.ts`: Supabase 실시간 CRUD + 기존 브라우저 `localStorage` 데이터 1클릭 이관 지원
- **알약 구분 & 피해야 할 조건 (팝업 참고)**:
  - `src/components/PillVisual.tsx`: 8가지 제형 × 10가지 색상 × 식별 각인 SVG 렌더링
  - `src/components/MedicationDetailModal.tsx`: 상세 팝업에 큰 알약 시각 카드 + 효능 저해·피해야 할 조건(술·담배·음식·목욕/운전·헌혈/수혈 등) 경고 섹션 추가
  - `src/app/api/analyze-prescription/route.ts` & `src/components/PrescriptionEditorModal.tsx`: AI 자동 추출 + 원터치 프리셋/수동 편집 지원
- **프라이버시 및 기록 영구 삭제**:
  - 상단 원터치 **화면 가림 모드**(👁️) 및 팝업 1차 가림 보호
  - 개별 처방 **숨김(`is_hidden`)** 처리 및 `숨김` 전용 탭
  - `관리` 탭에서 **모든 복약 기록 영구 삭제** / **복용 체크 기록만 영구 삭제** (체크박스 확인 포함 2차 안전 확인 팝업, Supabase DB 영구 삭제)
  - 샘플 데이터 불러오기 버튼은 코드 유지, 화면 진입 차단 (`NEXT_PUBLIC_ENABLE_SAMPLE_DATA=true`일 때만 노출)

---

## 4. 배포 체크리스트 (GitHub + Vercel)
1. GitHub 저장소 생성 후 `git push -u origin main`
2. Vercel에서 저장소 Import 후 환경변수 3개 등록 (`.env.example` 참고)
3. 배포된 URL을 Supabase `Authentication → URL Configuration`의 Site URL 및 Redirect URLs(`https://<도메인>/auth/callback`)에 추가
