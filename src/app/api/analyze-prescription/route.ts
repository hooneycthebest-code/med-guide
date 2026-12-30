import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const CANDIDATE_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-2.0-flash-exp',
];

let cachedActiveModel: string | null = null;
const delay = (ms: number) => new Promise((res) => setTimeout(res, ms));

const VALID_TIMINGS = ['morning', 'lunch', 'dinner', 'bedtime'] as const;
type ValidTiming = (typeof VALID_TIMINGS)[number];

/**
 * AI가 인식한 약품별 1일 투여 횟수(dailyFrequency) 및 timings 배열을 정규화합니다.
 * - 1일 1회: 무조건 ['dinner'] (저녁)
 * - 1일 2회: 무조건 ['morning', 'dinner'] (아침, 저녁)
 * - 1일 3회: ['morning', 'lunch', 'dinner']
 * - 1일 4회: ['morning', 'lunch', 'dinner', 'bedtime']
 */
function normalizeMedicationTimings(med: Record<string, unknown>): ValidTiming[] {
  const rawTimings = Array.isArray(med.timings)
    ? Array.from(
        new Set(
          med.timings.filter(
            (t): t is ValidTiming =>
              typeof t === 'string' &&
              (VALID_TIMINGS as readonly string[]).includes(t)
          )
        )
      )
    : [];

  const parsedFreq = Number(med.dailyFrequency);
  const count =
    Number.isInteger(parsedFreq) && parsedFreq >= 1 && parsedFreq <= 4
      ? parsedFreq
      : rawTimings.length;

  if (count === 1) return ['dinner'];
  if (count === 2) return ['morning', 'dinner'];
  if (count === 3) return ['morning', 'lunch', 'dinner'];
  if (count >= 4) return ['morning', 'lunch', 'dinner', 'bedtime'];
  return ['morning', 'dinner'];
}

function extractPositiveDays(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) {
    const rounded = Math.round(val);
    return rounded >= 1 && rounded <= 365 ? rounded : null;
  }
  if (typeof val === 'string') {
    const m = val.match(/(\d+)/);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n >= 1 && n <= 365) return n;
    }
  }
  return null;
}

function extractDaysFromKoreanText(text: unknown): number | null {
  if (typeof text !== 'string' || !text.trim()) return null;
  const m = text.match(/(\d+)\s*(?:일분|일치|일간|일\s*처방|일\s*투약|일\s*복용)/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 1 && n <= 365 ? n : null;
}

function normalizeParsedAiResponse(mode: string, parsed: unknown): unknown {
  if (!parsed || typeof parsed !== 'object') return parsed;
  const obj = parsed as Record<string, unknown>;

  if (mode === 'medication-lookup') {
    return {
      ...obj,
      timings: normalizeMedicationTimings(obj),
    };
  }

  const normalizedMeds = Array.isArray(obj.medications)
    ? obj.medications.map((med) => {
        if (!med || typeof med !== 'object') return med;
        const medObj = med as Record<string, unknown>;
        return {
          ...medObj,
          days: extractPositiveDays(medObj.days),
          timings: normalizeMedicationTimings(medObj),
        };
      })
    : [];

  const headerDays = extractPositiveDays(obj.totalDays);
  const medDaysList = normalizedMeds
    .map((m) =>
      m && typeof m === 'object'
        ? extractPositiveDays((m as Record<string, unknown>).days)
        : null
    )
    .filter((d): d is number => d !== null);
  const maxMedDays = medDaysList.length > 0 ? Math.max(...medDaysList) : null;
  const textDays =
    extractDaysFromKoreanText(obj.title) ?? extractDaysFromKoreanText(obj.memo);

  let resolvedTotalDays: number | null = null;
  if (headerDays !== null && maxMedDays !== null) {
    resolvedTotalDays = Math.max(headerDays, maxMedDays);
  } else {
    resolvedTotalDays = headerDays ?? maxMedDays ?? textDays;
  }

  return {
    ...obj,
    totalDays: resolvedTotalDays,
    totalDaysDetected: resolvedTotalDays !== null,
    medications: normalizedMeds,
  };
}

async function callGeminiWithRetry(
  modelName: string,
  apiKey: string,
  parts: Array<Record<string, unknown>>,
  maxRetries = 2
) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: {
              temperature: 0.15,
              maxOutputTokens: 4096,
              responseMimeType: 'application/json',
            },
          }),
        }
      );

      if ((res.status === 503 || res.status === 429) && attempt < maxRetries) {
        await delay(1000);
        continue;
      }
      return res;
    } catch (err) {
      if (attempt < maxRetries) {
        await delay(1000);
        continue;
      }
      throw err;
    }
  }
  return null;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { mode, imageBase64, mimeType, medicationName, customApiKey } = body;

    const apiKey = (customApiKey && customApiKey.trim()) || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            'GEMINI_API_KEY가 설정되어 있지 않습니다. .env.local 파일 또는 화면 우측 상단 AI 키 설정에 Gemini API 키를 입력해 주세요.',
        },
        { status: 500 }
      );
    }

    let parts: Array<Record<string, unknown>> = [];

    if (mode === 'medication-lookup') {
      if (!medicationName || !medicationName.trim()) {
        return NextResponse.json(
          { error: '조회할 약품명을 입력해 주세요.' },
          { status: 400 }
        );
      }

      const lookupPrompt = `
당신은 대한민국 전문 약사이자 복약지도 도우미입니다.
사용자가 입력한 약품명: "${medicationName.trim()}"

해당 의약품(또는 가장 유사한 국내 처방/일반 의약품)의 복약지도 정보를 분석하여 아래 JSON 스키마로만 응답하세요 (마크다운 코드블록 없이 순수 JSON만 반환).

JSON Schema:
{
  "name": "정확한 약품명 (용량 포함 가능 시 표기)",
  "category": "약물 분류 및 핵심 효능 요약 (예: 소염진통제, 위점막보호제, 혈압강하제, 항생제 등 10자 이내)",
  "dosage": "일반적인 1회 복용량 (예: 1정, 1캡슐, 1포)",
  "dailyFrequency": 2,
  "timings": ["morning", "dinner"],
  "mealRelation": "after_30m | immediately_after | before_30m | empty_stomach | anytime 중 가장 적절한 값 1개",
  "description": "환자가 이해하기 쉬운 상세 효능·효과 및 복용 안내 (2~3문장, 한국어)",
  "precautions": "복용 시 주의사항, 흔한 부작용 안내 (2~3문장, 한국어)",
  "pillAppearance": "대표적인 외형/색상 특징 (예: 흰색 원형 정제, 연분홍색 타원형 필름코팅정 등)",
  "pillShape": "round | oval | capsule | oblong | powder | liquid | patch | other 중 가장 알맞은 1개",
  "pillColor": "white | yellow | orange | pink | red | green | blue | purple | brown | gray 중 가장 알맞은 1개",
  "pillImprint": "대표적인 식별 각인 문자/숫자 (모르면 빈 문자열)",
  "avoidConditions": [
    {
      "category": "alcohol | smoking | food | activity | medical 중 1개",
      "label": "피해야 할 조건 짧은 이름 (예: 금주(술), 금연(담배), 자몽·자몽주스, 기름진 음식, 고등어·등푸른생선, 우유·유제품, 뜨거운 목욕·사우나, 운전·기계조작, 헌혈·수혈 주의)",
      "reason": "약효가 떨어지거나 부작용이 생기는 구체적인 이유 (1문장, 한국어)"
    }
  ]
}
규칙:
1. dailyFrequency에는 일반적인 1일 복용 횟수(1, 2, 3, 4 중 숫자)를 넣고, timings는 아래 규칙을 반드시 따르세요:
   - 1일 1회(dailyFrequency=1)면 무조건 ["dinner"]
   - 1일 2회(dailyFrequency=2)면 무조건 ["morning", "dinner"]
   - 1일 3회(dailyFrequency=3)면 ["morning", "lunch", "dinner"]
   - 1일 4회(dailyFrequency=4)면 ["morning", "lunch", "dinner", "bedtime"]
2. avoidConditions에는 이 약의 효능을 저해하거나 부작용을 일으키는 대표적인 피해야 할 조건(술, 담배, 특정 음식·음료, 목욕·사우나·운전, 헌혈·수혈·임신 등)을 중요도 순으로 1~4개 포함하세요. 특별히 해당 사항이 없으면 빈 배열([])로 두세요.
`;
      parts = [{ text: lookupPrompt }];
    } else {
      // mode === 'image-scan' (약봉투 / 처방전 사진 스캔)
      if (!imageBase64) {
        return NextResponse.json(
          { error: '분석할 약봉투 또는 처방전 이미지 데이터가 없습니다.' },
          { status: 400 }
        );
      }

      const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
      const scanPrompt = `
당신은 대한민국 약국의 약봉투(복약안내문) 및 병원 처방전을 정확하게 판독하는 전문 AI 약사입니다.
첨부된 이미지(약봉투, 복약지도서, 처방전, 또는 약 포장 사진)에서 아래 정보를 정밀하게 추출하여 순수 JSON 객체로만 반환하세요.

규칙:
1. 처방일자(prescribedDate)가 이미지에 있으면 YYYY-MM-DD 형식으로 변환하세요. 연도가 생략된 경우 2026년을 기준으로 작성하고, 날짜를 전혀 찾을 수 없으면 빈 문자열("")로 두세요.
2. **총 투약일수(totalDays, 몇 일분)**를 매우 주의 깊게 찾으세요:
   - 약봉투 상단/하단의 "총 투약일수", "투약일수", "조제일수", "복용일수", "N일분", "N일치" 표기를 우선 확인하세요.
   - 약품 목록 표의 **"투약일수" / "총일수" / "일수"** 열(보통 1회 투약량, 1일 투여횟수 오른쪽에 적힌 숫자)도 약별로 반드시 읽어 각 약품의 days(숫자)에 기록하세요.
   - 약마다 일수가 다르면 가장 긴 투약일수를 totalDays에 숫자로 넣으세요. (예: 7일분 -> 7, 14일분 -> 14, 30일분 -> 30)
   - 이미지 어디에도 일수 정보가 전혀 보이지 않을 때만 totalDays를 null로 두세요 (임의로 3을 넣지 마세요).
3. 약품 목록(medications)의 각 약품에 대해 이미지에 적힌 복약 안내가 있다면 그대로 반영하고, 이미지에 약 이름만 적혀 있더라도 대한민국 의약품 지식을 바탕으로 해당 약의 정확한 효능(category, description)과 복용 주의사항(precautions)을 친절하고 상세하게 채워주세요.
4. 처방전/약봉투 표에서 **약별로 서로 다른 1일 투여횟수(1일 1회, 1일 2회, 1일 3회 등)**를 각 약 행(row)마다 정확히 구분하여 dailyFrequency(숫자 1~4)로 추출하세요. 그리고 timings 배열은 반드시 아래 고정 규칙을 따르세요:
   - 1일 1회(dailyFrequency=1)인 약은 아침/취침전 여부와 상관없이 무조건 ["dinner"] (저녁)
   - 1일 2회(dailyFrequency=2)인 약은 무조건 ["morning", "dinner"] (아침, 저녁)
   - 1일 3회(dailyFrequency=3)인 약은 ["morning", "lunch", "dinner"] (아침, 점심, 저녁)
   - 1일 4회(dailyFrequency=4)인 약은 ["morning", "lunch", "dinner", "bedtime"]
5. mealRelation에는 "after_30m" (식후 30분), "immediately_after" (식직후), "before_30m" (식전 30분), "empty_stomach" (공복), "anytime" (식사 무관) 중 가장 알맞은 1개를 선택하세요.
6. 약봉투나 처방전에 적힌 환자 성명(patientName)을 추출하세요 ("님", "환자" 같은 호칭은 제외하고 순수 이름만 예: "홍길동"). 가려져 있거나 이름이 보이지 않으면 빈 문자열("")로 두세요.
7. 약봉투에 인쇄된 알약 사진이나 약품 지식을 바탕으로 각 약의 모양(pillShape), 색상(pillColor), 식별 각인(pillImprint)을 추정해 채워주세요.
8. 각 약마다 효능을 저해하거나 부작용 위험을 높이는 피해야 할 조건(avoidConditions: 술, 담배, 기름진 음식, 고등어·등푸른생선, 자몽, 우유, 뜨거운 목욕·사우나, 운전, 헌혈·수혈·수술·임신 등)이 있다면 중요도 순으로 1~4개 포함하세요.

JSON Schema:
{
  "patientName": "처방전/약봉투에 적힌 환자 성명 (호칭 제외, 미확인 시 빈 문자열)",
  "title": "처방 요약 제목 (예: 내과 감기·몸살 처방 (3일분), 정형외과 소염진통 처방 등)",
  "hospitalName": "병원/의원 이름 (미확인 시 빈 문자열)",
  "pharmacyName": "약국 이름 (미확인 시 빈 문자열)",
  "prescribedDate": "YYYY-MM-DD 또는 빈 문자열",
  "totalDays": 14,
  "memo": "약봉투에 적힌 전체 복약 특이사항 요약",
  "medications": [
    {
      "name": "약품명",
      "category": "약물 분류/효능 요약 (예: 해열진통제, 항생제, 위장약)",
      "dosage": "1회 투여량 (예: 1정, 1캡슐, 1포)",
      "dailyFrequency": 3,
      "days": 14,
      "timings": ["morning", "lunch", "dinner"],
      "mealRelation": "after_30m",
      "description": "이 약이 어떤 증상에 쓰이는 무엇인지 알기 쉽게 설명",
      "precautions": "복용 시 주의해야 할 점 (졸음, 위장장애 등)",
      "pillAppearance": "외형이나 색상 특징 (예: 흰색 타원형 정제)",
      "pillShape": "round | oval | capsule | oblong | powder | liquid | patch | other",
      "pillColor": "white | yellow | orange | pink | red | green | blue | purple | brown | gray",
      "pillImprint": "알약 각인 (모르면 빈 문자열)",
      "avoidConditions": [
        {
          "category": "alcohol | smoking | food | activity | medical",
          "label": "피해야 할 조건 (예: 금주(술), 자몽·자몽주스, 뜨거운 목욕·사우나, 헌혈 주의)",
          "reason": "피해야 하는 이유 (1문장)"
        }
      ]
    }
  ]
}
`;
      parts = [
        { text: scanPrompt },
        {
          inlineData: {
            mimeType: mimeType || 'image/jpeg',
            data: cleanBase64,
          },
        },
      ];
    }

    const modelsToTry = cachedActiveModel
      ? [cachedActiveModel, ...CANDIDATE_MODELS.filter((m) => m !== cachedActiveModel)]
      : CANDIDATE_MODELS;

    let parsedData: unknown = null;
    let modelUsed: string | null = null;
    let lastError = '';

    for (const model of modelsToTry) {
      try {
        const res = await callGeminiWithRetry(model, apiKey, parts);
        if (res && res.ok) {
          const resJson = await res.json();
          const rawText = resJson.candidates?.[0]?.content?.parts?.[0]?.text || '';
          if (!rawText.trim()) {
            lastError = `${model}: 빈 응답`;
            continue;
          }
          let cleaned = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
          const match = cleaned.match(/\{[\s\S]*\}/);
          if (match) cleaned = match[0];

          parsedData = JSON.parse(cleaned);
          modelUsed = model;
          cachedActiveModel = model;
          break;
        } else if (res) {
          const errBody = await res.text();
          lastError = `${model} (HTTP ${res.status}): ${errBody.slice(0, 180)}`;
        }
      } catch (err: unknown) {
        lastError = err instanceof Error ? err.message : String(err);
      }
    }

    if (!parsedData) {
      return NextResponse.json(
        {
          error: 'AI 분석에 실패했습니다. 잠시 후 다시 시도하거나 직접 입력해 주세요.',
          details: lastError,
        },
        { status: 502 }
      );
    }

    const normalizedData = normalizeParsedAiResponse(
      mode === 'medication-lookup' ? 'medication-lookup' : 'image-scan',
      parsedData
    );

    return NextResponse.json({
      success: true,
      data: normalizedData,
      modelUsed,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : '처방전/약봉투 AI 분석 중 오류가 발생했습니다.',
      },
      { status: 500 }
    );
  }
}

