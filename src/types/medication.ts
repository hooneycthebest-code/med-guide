export type IntakeTiming = 'morning' | 'lunch' | 'dinner' | 'bedtime';

export type MealRelation =
  | 'after_30m'         // 식후 30분
  | 'immediately_after' // 식직후
  | 'before_30m'        // 식전 30분
  | 'empty_stomach'     // 공복
  | 'anytime';          // 식사 무관

export type PillShape =
  | 'round'
  | 'oval'
  | 'capsule'
  | 'oblong'
  | 'powder'
  | 'liquid'
  | 'patch'
  | 'other';

export type PillColor =
  | 'white'
  | 'yellow'
  | 'orange'
  | 'pink'
  | 'red'
  | 'green'
  | 'blue'
  | 'purple'
  | 'brown'
  | 'gray';

export type AvoidCategory =
  | 'alcohol'   // 술·음주
  | 'smoking'   // 담배·흡연
  | 'food'      // 음식·음료 (기름진 음식, 고등어, 자몽, 우유, 카페인 등)
  | 'activity'  // 생활·활동 (목욕, 사우나, 운전, 자외선 등)
  | 'medical';  // 의료·특수 (헌혈·수혈, 수술/치과, 임신·수유, 중복복용 등)

export interface AvoidCondition {
  category: AvoidCategory;
  label: string;   // 예: '금주(술)', '자몽·자몽주스', '뜨거운 목욕·사우나', '헌혈·수혈 주의'
  reason: string;  // 예: '혈압이 과도하게 떨어져 어지러움을 유발할 수 있습니다.'
}

export interface Profile {
  id: string;
  name: string;
  relation: string;
  color: string; // 'emerald' | 'blue' | 'violet' | 'amber' | 'rose'
  isMain?: boolean;
  birthYear?: string;
  note?: string;
}

export interface MedicationItem {
  id: string;
  name: string;                    // 약품명 (예: 아모디핀정 5mg, 타이레놀정 500mg)
  category: string;                // 분류/효능 요약 (예: 혈압강하제, 해열진통제, 위점막보호제)
  dosage: string;                  // 1회 복용량 (예: 1정, 1캡슐, 1포)
  timings: IntakeTiming[];         // 복용 시간대 배열 (아침, 점심, 저녁, 취침전)
  mealRelation: MealRelation;      // 식전/식후 구분
  description: string;             // 약의 상세 효능 및 복약지도 안내
  precautions: string;             // 복용 시 주의사항 및 부작용 안내
  pillAppearance?: string;         // 약 외형/색상 텍스트 설명 (예: 흰색 원형 정제)
  pillShape?: PillShape;           // 약 모양 (시각적 구분용)
  pillColor?: PillColor;           // 약 색상 (시각적 구분용)
  pillImprint?: string;            // 알약 각인/표시 (예: AM 5, 분할선)
  avoidConditions?: AvoidCondition[]; // 효능 저해 및 피해야 할 조건 (술, 담배, 음식, 목욕, 수혈 등)
  isHidden?: boolean;              // 개별 약품 숨김 여부
}

export interface Prescription {
  id: string;
  profileId: string;
  title: string;            // 처방 별칭 (예: 내과 고혈압 정기처방, 이비인후과 감기약)
  hospitalName: string;     // 처방 병원명
  pharmacyName: string;     // 조제 약국명
  prescribedDate: string;   // 처방일자 (YYYY-MM-DD)
  totalDays: number;        // 총 투약 일수 (예: 3, 7, 30, 60)
  nextVisitDate?: string;   // 재처방 방문 예정일 (지정하지 않으면 자동 계산: 처방일 + 투약일수)
  alertLeadDays: number;    // 방문 며칠 전부터 임박 알림을 띄울지 (기본 3일)
  status: 'active' | 'completed';
  isHidden?: boolean;       // 개인 프라이버시 숨김 여부 (숨김 시 오늘 복용·일반 목록에서 감춤)
  memo?: string;
  medications: MedicationItem[];
  createdAt: string;
}

// 날짜별(YYYY-MM-DD) + 처방ID + 약품ID + 시간대별 복용 체크 기록
// key 형식: `${date}__${prescriptionId}__${medicationId}__${timing}`
export type IntakeChecklistMap = Record<string, boolean>;

export interface AlarmSettings {
  enabled: boolean;
  notifyHour: number;   // 0 ~ 23 (기본 9 = 오전 9시)
  notifyMinute: number; // 0 ~ 59 (기본 0)
  daysBefore: number[]; // 최대 5개 (기본 [7, 3, 1])
}

export const DEFAULT_ALARM_SETTINGS: AlarmSettings = {
  enabled: true,
  notifyHour: 9,
  notifyMinute: 0,
  daysBefore: [7, 3, 1],
};

export const MAX_ALARM_SLOTS = 5;

export interface MedGuideStoreData {
  profiles: Profile[];
  activeProfileId: string;
  prescriptions: Prescription[];
  intakeChecklist: IntakeChecklistMap;
}
