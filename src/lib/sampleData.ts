import { MedGuideStoreData } from '@/types/medication';
import { addDaysToDateString, getTodayDateString } from '@/lib/dateCalc';

export function createInitialSampleData(): MedGuideStoreData {
  const today = getTodayDateString();
  // 28일 전 처방받은 30일치 정기 처방 (재처방 D-2 임박 예시)
  const chronicPrescribedDate = addDaysToDateString(today, -28);
  const chronicNextVisitDate = addDaysToDateString(today, 2);

  // 어제 처방받은 5일치 감기/몸살 처방 예시
  const coldPrescribedDate = addDaysToDateString(today, -1);
  const coldNextVisitDate = addDaysToDateString(today, 4);

  // 부모님 프로필용 60일치 처방 예시 (20일 전 처방 -> 40일 남음)
  const parentPrescribedDate = addDaysToDateString(today, -20);
  const parentNextVisitDate = addDaysToDateString(today, 40);

  return {
    profiles: [
      {
        id: 'profile-me',
        name: '나 (본인)',
        relation: '본인',
        color: 'emerald',
        note: '정기 내과 처방 및 일반 상비약 관리',
      },
      {
        id: 'profile-mother',
        name: '어머니',
        relation: '부모님',
        color: 'violet',
        note: '혈압·고지혈증 정기 복약 관리',
      },
      {
        id: 'profile-child',
        name: '아이 (자녀)',
        relation: '자녀',
        color: 'amber',
        note: '소아과 처방 기록',
      },
    ],
    activeProfileId: 'profile-me',
    prescriptions: [
      {
        id: 'rx-sample-1',
        profileId: 'profile-me',
        title: '내과 혈압·고지혈증 정기처방 (30일분)',
        hospitalName: '서울튼튼내과의원',
        pharmacyName: '온누리건강약국',
        prescribedDate: chronicPrescribedDate,
        totalDays: 30,
        nextVisitDate: chronicNextVisitDate,
        alertLeadDays: 5,
        status: 'active',
        memo: '아침 식사 후 물 한 컵과 함께 꾸준히 복용. 공복 시 어지러움 여부 체크.',
        createdAt: new Date().toISOString(),
        medications: [
          {
            id: 'med-101',
            name: '아모디핀정 5mg (암로디핀베실산염)',
            category: '혈압강하제',
            dosage: '1정',
            timings: ['morning'],
            mealRelation: 'after_30m',
            description:
              '혈관을 확장시켜 혈압을 낮추는 고혈압 치료제입니다. 매일 일정한 시간(아침)에 규칙적으로 복용해야 혈압이 안정적으로 유지됩니다.',
            precautions:
              '갑자기 일어설 때 어지러움이 나타날 수 있으며, 발목 부종이나 안면 홍조가 심하면 의사에게 알리세요.',
            pillAppearance: '흰색 팔각형 정제',
            pillShape: 'other',
            pillColor: 'white',
            pillImprint: 'AM5',
            avoidConditions: [
              {
                category: 'food',
                label: '자몽·자몽주스',
                reason: '약물 대사를 방해해 혈압이 과도하게 떨어질 수 있습니다.',
              },
              {
                category: 'alcohol',
                label: '금주(술)',
                reason: '혈관 확장 작용이 겹쳐 심한 어지러움·저혈압이 생길 수 있습니다.',
              },
              {
                category: 'activity',
                label: '뜨거운 목욕·사우나',
                reason: '갑작스러운 혈압 저하로 실신·어지러움 위험이 높아집니다.',
              },
            ],
          },
          {
            id: 'med-102',
            name: '리피토정 10mg (아토르바스타틴)',
            category: '고지혈증 치료제',
            dosage: '1정',
            timings: ['dinner'],
            mealRelation: 'after_30m',
            description:
              '혈중 콜레스테롤과 중성지방 수치를 낮추어 심혈관 질환을 예방하는 약입니다.',
            precautions:
              '원인 불명의 근육통이나 심한 피로감이 지속될 경우 담당 의사나 약사에게 알리세요.',
            pillAppearance: '흰색 타원형 필름코팅정',
            pillShape: 'oval',
            pillColor: 'white',
            pillImprint: 'ATV',
            avoidConditions: [
              {
                category: 'alcohol',
                label: '금주(술)',
                reason: '간 수치 상승 및 간 손상 부작용 위험이 커집니다.',
              },
              {
                category: 'food',
                label: '자몽·기름진 음식',
                reason: '자몽은 부작용 위험을 높이고, 고지방 식사는 지질 조절 효과를 떨어뜨립니다.',
              },
            ],
          },
        ],
      },
      {
        id: 'rx-sample-2',
        profileId: 'profile-me',
        title: '이비인후과 목감기·인후통 처방 (5일분)',
        hospitalName: '바른이비인후과의원',
        pharmacyName: '바른약국',
        prescribedDate: coldPrescribedDate,
        totalDays: 5,
        nextVisitDate: coldNextVisitDate,
        alertLeadDays: 2,
        status: 'active',
        memo: '증상이 호전되어도 항생제는 처방된 기간 동안 끝까지 복용할 것.',
        createdAt: new Date().toISOString(),
        medications: [
          {
            id: 'med-201',
            name: '오구멘틴정 625mg',
            category: '항생제 (세균감염 치료)',
            dosage: '1정',
            timings: ['morning', 'lunch', 'dinner'],
            mealRelation: 'immediately_after',
            description:
              '인후염, 편도염, 부비동염 등 세균성 감염을 치료하는 페니실린계 항생제입니다.',
            precautions:
              '위장 장애를 줄이기 위해 식사 직후 복용하세요. 임의로 중단하면 내성이 생길 수 있으므로 처방 일수를 지켜 복용하세요.',
            pillAppearance: '흰색 장방형 큰 정제',
            pillShape: 'oblong',
            pillColor: 'white',
            pillImprint: 'AC',
            avoidConditions: [
              {
                category: 'alcohol',
                label: '금주(술)',
                reason: '감염 회복을 늦추고 위장 장애·구토를 악화시킬 수 있습니다.',
              },
              {
                category: 'medical',
                label: '헌혈 제한',
                reason: '항생제 복용 중 및 완료 직후에는 헌혈이 제한됩니다.',
              },
            ],
          },
          {
            id: 'med-202',
            name: '록소닌정 60mg (록소프로펜나트륨)',
            category: '소염진통·해열제',
            dosage: '1정',
            timings: ['morning', 'lunch', 'dinner'],
            mealRelation: 'after_30m',
            description:
              '목의 부기와 염증, 통증을 가라앉히고 열을 내려주는 비스테로이드성 소염진통제입니다.',
            precautions:
              '빈속에 복용 시 속쓰림이 발생할 수 있으므로 반드시 식후에 충분한 물과 함께 복용하세요.',
            pillAppearance: '연분홍색 원형 정제',
            pillShape: 'round',
            pillColor: 'pink',
            pillImprint: 'LX',
            avoidConditions: [
              {
                category: 'alcohol',
                label: '금주(술)',
                reason: '위점막 자극과 위장 출혈 위험이 크게 증가합니다.',
              },
              {
                category: 'smoking',
                label: '금연(담배)',
                reason: '위산 분비를 늘려 속쓰림·위궤양 위험을 높입니다.',
              },
            ],
          },
          {
            id: 'med-203',
            name: '무코스타정 100mg (레바미피드)',
            category: '위점막 보호제',
            dosage: '1정',
            timings: ['morning', 'lunch', 'dinner'],
            mealRelation: 'after_30m',
            description:
              '항생제 및 소염진통제로 인한 속쓰림을 예방하고 위점막을 보호하는 위장약입니다.',
            precautions: '특별한 부작용은 드물며 다른 약과 함께 규칙적으로 복용합니다.',
            pillAppearance: '흰색 원형 필름코팅정',
            pillShape: 'round',
            pillColor: 'white',
            pillImprint: 'M',
            avoidConditions: [
              {
                category: 'food',
                label: '자극적·기름진 음식',
                reason: '위점막 회복을 방해하고 속쓰림을 악화시킬 수 있습니다.',
              },
            ],
          },
          {
            id: 'med-204',
            name: '씨잘정 5mg (레보세티리진)',
            category: '항히스타민제 (콧물·기침 완화)',
            dosage: '1정',
            timings: ['bedtime'],
            mealRelation: 'anytime',
            description:
              '알레르기성 비염, 콧물, 재채기 및 야간 기침 증상을 완화합니다.',
            precautions:
              '졸음이 올 수 있으므로 자기 전에 복용하며, 증상이 심할 때 임의로 용량을 늘리지 마세요.',
            pillAppearance: '흰색 타원형 작은 정제',
            pillShape: 'oval',
            pillColor: 'white',
            pillImprint: 'Y',
            avoidConditions: [
              {
                category: 'activity',
                label: '운전·기계조작 주의',
                reason: '졸음과 집중력 저하를 유발할 수 있습니다.',
              },
              {
                category: 'alcohol',
                label: '금주(술)',
                reason: '중추신경 억제 작용이 겹쳐 심한 졸음·현기증이 생깁니다.',
              },
              {
                category: 'food',
                label: '고등어·등푸른생선 주의',
                reason: '히스타민이 많은 음식은 알레르기·두드러기 증상을 악화시킬 수 있습니다.',
              },
            ],
          },
        ],
      },
      {
        id: 'rx-sample-3',
        profileId: 'profile-mother',
        title: '대학병원 순환기내과 정기처방 (60일분)',
        hospitalName: '서울대학교병원',
        pharmacyName: '대학로종로약국',
        prescribedDate: parentPrescribedDate,
        totalDays: 60,
        nextVisitDate: parentNextVisitDate,
        alertLeadDays: 7,
        status: 'active',
        memo: '외래 진료 예약일 오전 채혈 검사 예정 (전날 밤 10시 이후 금식)',
        createdAt: new Date().toISOString(),
        medications: [
          {
            id: 'med-301',
            name: '트윈스타정 40/5mg',
            category: '복합 혈압강하제',
            dosage: '1정',
            timings: ['morning'],
            mealRelation: 'after_30m',
            description:
              '두 가지 성분이 결합된 고혈압 치료제로 24시간 혈압을 일정하게 조절합니다.',
            precautions:
              '습기에 약하므로 복용 직전에 은박 포장에서 꺼내어 복용하세요.',
            pillAppearance: '파란색/흰색 이층 타원형 정제',
            pillShape: 'capsule',
            pillColor: 'blue',
            pillImprint: 'A1',
            avoidConditions: [
              {
                category: 'alcohol',
                label: '금주(술)',
                reason: '과도한 혈압 저하 및 기립성 어지러움을 유발할 수 있습니다.',
              },
              {
                category: 'activity',
                label: '뜨거운 목욕·사우나',
                reason: '혈관 확장으로 혈압이 급격히 떨어질 수 있습니다.',
              },
              {
                category: 'food',
                label: '고칼륨 식품 과다 섭취',
                reason: '칼륨 수치가 높아질 수 있어 칼륨 보충제·염분대체제를 피하세요.',
              },
            ],
          },
          {
            id: 'med-302',
            name: '아스피린프로텍트정 100mg',
            category: '혈전 생성 억제제',
            dosage: '1정',
            timings: ['morning'],
            mealRelation: 'after_30m',
            description:
              '혈소판 응집을 억제하여 혈전 생성을 막고 심근경색·뇌경색을 예방합니다.',
            precautions:
              '씹거나 부수지 말고 통째로 삼키세요. 멍이 쉽게 들거나 잇몸 출혈이 잦으면 의사와 상의하세요.',
            pillAppearance: '흰색 원형 장용 코팅정',
            pillShape: 'round',
            pillColor: 'white',
            pillImprint: '100',
            avoidConditions: [
              {
                category: 'medical',
                label: '수술·발치·헌혈 주의',
                reason: '지혈이 지연될 수 있으므로 치과·내시경·수술 전 반드시 의사에게 알리고 헌혈 기준을 확인하세요.',
              },
              {
                category: 'alcohol',
                label: '금주(술)',
                reason: '위장 출혈 위험이 크게 높아집니다.',
              },
            ],
          },
        ],
      },
    ],
    intakeChecklist: {},
  };
}
