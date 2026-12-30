# 💊 MedGuide (복약지도 & 재처방 알림 웹앱) 개발 및 진행 상황 로그

## 1. 프로젝트 기본 정보
- **프로젝트명**: MedGuide (복약지도 & 재처방 알림 웹앱)
- **목적**: 병원·약국에서 받아온 약의 모양·색상, 효능, 효능을 저해하는 피해야 할 조건(술·담배·음식·목욕·수혈 등), 복용 시간, 그리고 재처방 병원 방문 예정일(D-Day)을 스마트폰에서 한눈에 관리하는 웹앱
- **개발 환경**: Next.js 16.5.0 (App Router, Turbopack) + React 19.3 + TypeScript + Tailwind CSS v4 + Lucide Icons + Gemini Vision API + Supabase (PostgreSQL + Auth + RLS)
- **저장 위치**: `D:\Antigravity\med-guide`
- **로컬 실행 주소**: `http://127.0.0.1:3002` (`npm.cmd run dev`)
- **Supabase 프로젝트**: `med-guide` (`zxerfokzxlajunkogyks`, 서울 `ap-northeast-2`)

---

## 2. 현재 상태 요약 (2026-12-30 기준)
- Stage 0 ~ Stage 8 구현 완료
- Next.js 보안 업그레이드 (`16.4.3` → `16.5.0`) 완료
- 스마트폰 중심 모바일 퍼스트 UX 개편 및 밝은 건강 회복 테마 적용 완료
- Supabase PostgreSQL + Auth + RLS 클라우드 연동 및 **가족 공용 아이디 로그인** 구조 전환 완료
- 알약 모양·색상 시각 구분, 피해야 할 조건 팝업 안내, 화면 가림 모드, 처방·개별 약품 숨김, DB 영구 삭제(2차 안전 확인 팝업) 구현 완료
- **가족 전체 보기**, **월간 복약 달력**, 복약기간 외 처방 자동 숨김, 재처방 경과 7일 알림 윈도우, 약별 AI 복용횟수·투약일수 인식 강화, 하단 5탭 시인성 개선 완료
- **재처방 알람 시스템**(최대 5개 커스텀 · 기본 7·3·1일 전 오전 9시 · PWA 웹 푸시 자동 발송 + 휴대폰 캘린더 `.ics` 알람 등록) 구현 완료
- GitHub `main` 푸시 및 Vercel PROD 배포 반영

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

### Stage 6: 로컬 QA 안정화, 밝은 치유 테마 개편 및 오늘 복용 처방전별 구분 (`2026-12-28`, `fix/2026-12-28`)
- **AI 스캔·등록 UX 안정화**:
  - 약봉투/처방전 AI 분석 중 전체 로딩 오버레이(경과 시간 표시) 및 분석 완료 요약 팝업 추가
  - 새 처방 등록 시 세션 키 초기화 및 `[비우기]` 버튼으로 이전 입력 잔존 방지
  - 모달 바깥 영역 클릭·세션 토큰 갱신 시 화면이 닫히거나 입력값이 초기화되는 현상 방지
  - 중복 처방전(동일 프로필·처방일·병원/약국·약품 겹침) 엄격 감지 및 저장 차단 팝업 추가
- **실명 기반 프로필 분리 & 데이터 안전**:
  - 처방전 AI 인식 시 환자 성명(`patientName`) 자동 추출 → 기존 프로필 매칭 또는 신규 가족 프로필 자동 생성 제안
  - 회원가입 시 실명 입력 필수화, `관리` 탭 프로필 이름·관계 수정 기능 및 기본명(`본인`) 실명 변경 안내 배너 추가
  - 기존 브라우저 `localStorage` 이관 시 샘플 데이터 제외 및 현재 활성 프로필 유지로 데이터 덮어쓰기 방지
- **개별 약품 숨김/해제**:
  - Supabase 마이그레이션 `add_medication_is_hidden` (`medications.is_hidden` 컬럼 + 인덱스) 적용
  - 처방전 단위 숨김을 유지하면서 약품별 개별 숨김/해제 기능 추가 (`숨김` 탭 통합 관리)
- **밝은 건강 회복 테마 & 오늘 복용 처방전별 구분**:
  - 전 화면(로그인·메인·상세 팝업·등록 모달·배지·알약 아이콘)을 햇살 민트·화이트 기반 밝은 테마로 전환
  - `오늘 복용` 상단에 복약 진행률에 따라 변화하는 건강 회복 응원 메시지 카드 추가
  - `오늘 복용` 시간대(아침/점심/저녁/취침 전) 안에서 처방전(약봉투)별 카드 구분 및 **`모두 체크` / `봉투 완료` 일괄 저장**(`setIntakeChecksBatch`) 구현

### Stage 7: 가족 공용 아이디, 가족 전체 보기, 월간 복약 달력 및 UX/AI 정밀 개선 (`2026-12-30`, `fix/2026-12-30`)
- **가족 공용 아이디 인증** (`src/lib/familyAuth.ts`, `src/components/AuthScreen.tsx`):
  - 개인 이메일·구글 계정을 노출하지 않고 가족 공용 아이디(`admin`, `choi_family` 등)와 4자 이상 공용 비밀번호로 가입·로그인·가족 공유가 가능하도록 개편 (추가 서버 환경변수 불필요)
  - `관리` 탭에 `가족 공용 아이디: <아이디>` 형태로 표시
- **가족 전체 보기 & 월간 복약 달력** (`src/components/MedicationCalendar.tsx`, `src/hooks/useMedStorage.ts`, `src/app/page.tsx`):
  - 상단 프로필 선택 시트 및 `관리` 탭에 **`가족 전체 보기`**(`__all__`) 추가 — `오늘 복용`·`달력`·`처방 이력` 모두에서 가족 전체 현황과 가족 이름 컬러 배지, 가족 처방예정일 알림을 한눈에 확인
  - 하단 5탭 개편 (`오늘 복용` · **`달력`** · `+ 등록` · **`처방 이력`** · `관리`) 및 선택된 탭 시인성 강화(상단 포인트 바 + 민트 하이라이트 + 굵은 아이콘)
  - 월간 달력에 처방별 복약기간 연속 컬러 바·처방예정일 마커·선택 날짜 상세 및 `복용 체크` 바로가기 구현
- **복약기간 필터 & UX 디테일 개선**:
  - `오늘 복용`에서 선택한 날짜의 복약기간(`처방일 ~ 마지막 복용일`)이 지난 처방전 자동 숨김
  - 재처방 예정일 알림은 처방기간 내 또는 예정일 경과 1주일(7일) 이내만 노출 (`isRefillAlertWithinWindow`)
  - 약 상세 팝업이 스크롤 중 실수로 열리지 않도록 약품 행 클릭 제거 및 우측 `>` 꺾쇠 전용 버튼으로 통일
  - 상단 `MedGuide` 로고·앱 이름 클릭 시 `오늘 복용`(오늘 날짜·화면 상단)으로 복귀
  - `처방 이력` 목록을 처방일 최신순(내림차순) 정렬로 변경
- **AI 처방전·약봉투 인식 정밀화** (`src/app/api/analyze-prescription/route.ts`, `src/components/PrescriptionEditorModal.tsx`):
  - 약품별 1일 투여 횟수(`dailyFrequency`) 개별 추출 + 서버 후처리 고정 매핑 (**1일 1회 → 무조건 저녁**, **1일 2회 → 무조건 아침·저녁**, **1일 3회 → 아침·점심·저녁**)
  - 약봉투 상단 표기 및 약품 표의 `투약일수/일수` 열까지 종합 추출해 **몇 일분(`totalDays`)** 인식 정확도 강화 및 완료 팝업 안내 보강

### Stage 8: 재처방 알람 시스템 (PWA 웹 푸시 + 캘린더 `.ics` 알람 등록) (`2026-12-30`, `feat/2026-12-30`)
- **Supabase 알람·푸시 스키마**:
  - 마이그레이션 `add_alarm_settings_and_push_subscriptions` 적용: `alarm_settings`(최대 5개 D-Day 배열·기본 `[7,3,1]`·오전 9시 기준), `push_subscriptions`(다중 기기 구독), `alarm_dispatch_logs`(중복 발송 방지) 및 본인 계정 전용 RLS 정책 적용
- **PWA & 웹 푸시 자동 발송**:
  - `src/app/manifest.ts`, `public/sw.js`, `public/icons/icon-192.png`·`icon-512.png`, `src/app/layout.tsx` Apple Web App 메타데이터 적용
  - `web-push`(VAPID) 연동: `/api/push/subscribe`, `/api/push/test`(즉시 테스트 푸시), `/api/cron/send-alarms` + `vercel.json` 매일 오전 9시 KST(`0 0 * * *` UTC) 자동 발송 크론 구성
- **캘린더(`.ics`) 알람 & UI**:
  - `src/lib/icsExport.ts`: 사용자 지정 최대 5개 D-Day·오전 9시 기준 `VALARM`이 포함된 RFC 5545 `.ics` 생성 (전체 처방 일괄 저장 + 처방별 개별 `캘린더 알람` 버튼)
  - `src/components/AlarmSettingsSection.tsx` 및 상단 헤더 종(🔔) 바로가기 버튼 연동

---

## 4. 배포 체크리스트 (GitHub + Vercel)
1. GitHub 저장소 생성 후 `git push -u origin main`
2. Vercel에서 저장소 Import 후 환경변수 3개 등록 (`.env.example` 참고)
3. 배포된 URL을 Supabase `Authentication → URL Configuration`의 Site URL 및 Redirect URLs(`https://<도메인>/auth/callback`)에 추가
