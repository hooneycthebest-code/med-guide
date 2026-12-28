'use client';

import React from 'react';
import { AvoidCategory, AvoidCondition, PillColor, PillShape } from '@/types/medication';

export const PILL_SHAPE_META: Record<PillShape, { label: string }> = {
  round: { label: '원형 정제' },
  oval: { label: '타원형 정제' },
  capsule: { label: '캡슐' },
  oblong: { label: '장방형 정제' },
  powder: { label: '가루약(포)' },
  liquid: { label: '시럽·물약' },
  patch: { label: '패치·파스' },
  other: { label: '기타' },
};

export const PILL_COLOR_META: Record<
  PillColor,
  { label: string; fill: string; stroke: string; text: string; swatchClass: string }
> = {
  white: {
    label: '흰색',
    fill: '#ffffff',
    stroke: '#94a3b8',
    text: '#334155',
    swatchClass: 'bg-white border-slate-300',
  },
  yellow: {
    label: '노랑',
    fill: '#fde047',
    stroke: '#ca8a04',
    text: '#713f12',
    swatchClass: 'bg-yellow-300 border-yellow-500',
  },
  orange: {
    label: '주황',
    fill: '#fb923c',
    stroke: '#c2410c',
    text: '#431407',
    swatchClass: 'bg-orange-400 border-orange-600',
  },
  pink: {
    label: '분홍',
    fill: '#f9a8d4',
    stroke: '#db2777',
    text: '#831843',
    swatchClass: 'bg-pink-300 border-pink-500',
  },
  red: {
    label: '빨강',
    fill: '#f87171',
    stroke: '#b91c1c',
    text: '#ffffff',
    swatchClass: 'bg-red-400 border-red-600',
  },
  green: {
    label: '초록',
    fill: '#4ade80',
    stroke: '#15803d',
    text: '#052e16',
    swatchClass: 'bg-green-400 border-green-600',
  },
  blue: {
    label: '파랑',
    fill: '#60a5fa',
    stroke: '#1d4ed8',
    text: '#0f172a',
    swatchClass: 'bg-blue-400 border-blue-600',
  },
  purple: {
    label: '보라',
    fill: '#c084fc',
    stroke: '#7e22ce',
    text: '#ffffff',
    swatchClass: 'bg-purple-400 border-purple-600',
  },
  brown: {
    label: '갈색',
    fill: '#b45309',
    stroke: '#78350f',
    text: '#fef3c7',
    swatchClass: 'bg-amber-700 border-amber-900',
  },
  gray: {
    label: '회색',
    fill: '#94a3b8',
    stroke: '#475569',
    text: '#0f172a',
    swatchClass: 'bg-slate-400 border-slate-600',
  },
};

export const AVOID_CATEGORY_META: Record<
  AvoidCategory,
  { label: string; emoji: string; badgeClass: string }
> = {
  alcohol: {
    label: '술·음주',
    emoji: '🍷',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  smoking: {
    label: '담배·흡연',
    emoji: '🚬',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
  },
  food: {
    label: '음식·음료',
    emoji: '🍽️',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  activity: {
    label: '생활·활동',
    emoji: '🛁',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  medical: {
    label: '의료·특수',
    emoji: '🩸',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
  },
};

export const COMMON_AVOID_PRESETS: AvoidCondition[] = [
  {
    category: 'alcohol',
    label: '금주(술)',
    reason: '약효가 과도하게 변하거나 간 손상·위장 출혈 위험이 높아집니다.',
  },
  {
    category: 'smoking',
    label: '금연(담배)',
    reason: '니코틴이 약물 대사를 촉진하거나 혈관을 수축시켜 약효를 떨어뜨립니다.',
  },
  {
    category: 'food',
    label: '기름진 음식',
    reason: '약물 흡수 속도나 콜레스테롤·위장 부담에 영향을 줄 수 있습니다.',
  },
  {
    category: 'food',
    label: '고등어·등푸른생선',
    reason: '히스타민 성분이 알레르기 반응(두드러기·홍조)을 유발할 수 있습니다.',
  },
  {
    category: 'food',
    label: '자몽·자몽주스',
    reason: '약물 분해 효소를 억제해 부작용 위험을 높일 수 있습니다.',
  },
  {
    category: 'food',
    label: '우유·유제품',
    reason: '칼슘 성분이 약과 결합해 체내 흡수를 방해할 수 있습니다.',
  },
  {
    category: 'activity',
    label: '뜨거운 목욕·사우나',
    reason: '혈관이 급격히 확장되어 어지러움이나 기립성 저혈압이 생길 수 있습니다.',
  },
  {
    category: 'activity',
    label: '운전·기계조작 주의',
    reason: '졸음이나 집중력 저하를 유발할 수 있습니다.',
  },
  {
    category: 'medical',
    label: '헌혈·수혈 주의',
    reason: '복용 중 또는 중단 후 일정 기간 헌혈이 제한되거나 출혈 관리가 필요합니다.',
  },
];

interface PillVisualProps {
  shape?: PillShape;
  color?: PillColor;
  imprint?: string;
  size?: 'sm' | 'md' | 'lg';
}

export default function PillVisual({
  shape = 'round',
  color = 'white',
  imprint,
  size = 'md',
}: PillVisualProps) {
  const palette = PILL_COLOR_META[color] || PILL_COLOR_META.white;
  const dims =
    size === 'sm'
      ? 'h-9 w-9'
      : size === 'lg'
      ? 'h-16 w-16'
      : 'h-11 w-11';
  const shortImprint = imprint ? imprint.trim().slice(0, 5) : '';

  return (
    <div
      className={`flex ${dims} shrink-0 items-center justify-center rounded-2xl border border-emerald-100 bg-gradient-to-br from-slate-50 to-emerald-50/50 p-1.5 shadow-xs`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="h-full w-full drop-shadow-sm">
        {shape === 'round' && (
          <>
            <circle
              cx="32"
              cy="32"
              r="22"
              fill={palette.fill}
              stroke={palette.stroke}
              strokeWidth="3"
            />
            <path
              d="M17 24 A18 18 0 0 1 38 14"
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.45"
              strokeWidth="3"
              strokeLinecap="round"
            />
            {shortImprint ? (
              <text
                x="32"
                y="36"
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill={palette.text}
              >
                {shortImprint}
              </text>
            ) : (
              <line
                x1="16"
                y1="32"
                x2="48"
                y2="32"
                stroke={palette.stroke}
                strokeWidth="2"
                strokeOpacity="0.65"
              />
            )}
          </>
        )}

        {shape === 'oval' && (
          <>
            <ellipse
              cx="32"
              cy="32"
              rx="25"
              ry="16"
              transform="rotate(-18 32 32)"
              fill={palette.fill}
              stroke={palette.stroke}
              strokeWidth="3"
            />
            <path
              d="M16 29 Q28 19 42 22"
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.45"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            {shortImprint && (
              <text
                x="32"
                y="36"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill={palette.text}
              >
                {shortImprint}
              </text>
            )}
          </>
        )}

        {shape === 'capsule' && (
          <g transform="rotate(-25 32 32)">
            <rect
              x="9"
              y="20"
              width="46"
              height="24"
              rx="12"
              fill="#f8fafc"
              stroke={palette.stroke}
              strokeWidth="3"
            />
            <path
              d="M21 20 H32 V44 H21 A12 12 0 0 1 21 20 Z"
              fill={palette.fill}
            />
            <line
              x1="32"
              y1="20"
              x2="32"
              y2="44"
              stroke={palette.stroke}
              strokeWidth="2"
            />
            <line
              x1="17"
              y1="26"
              x2="28"
              y2="26"
              stroke="#ffffff"
              strokeOpacity="0.55"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>
        )}

        {shape === 'oblong' && (
          <>
            <rect
              x="8"
              y="21"
              width="48"
              height="22"
              rx="11"
              fill={palette.fill}
              stroke={palette.stroke}
              strokeWidth="3"
            />
            <line
              x1="32"
              y1="22"
              x2="32"
              y2="42"
              stroke={palette.stroke}
              strokeWidth="2"
              strokeOpacity="0.65"
            />
            <line
              x1="15"
              y1="27"
              x2="27"
              y2="27"
              stroke="#ffffff"
              strokeOpacity="0.45"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </>
        )}

        {shape === 'powder' && (
          <>
            <rect
              x="14"
              y="10"
              width="36"
              height="44"
              rx="6"
              fill={palette.fill}
              stroke={palette.stroke}
              strokeWidth="3"
            />
            <line
              x1="14"
              y1="18"
              x2="50"
              y2="18"
              stroke={palette.stroke}
              strokeWidth="2"
              strokeDasharray="3 2"
            />
            <circle cx="26" cy="34" r="2.2" fill={palette.text} opacity="0.6" />
            <circle cx="34" cy="31" r="2" fill={palette.text} opacity="0.6" />
            <circle cx="38" cy="39" r="2.2" fill={palette.text} opacity="0.6" />
            <circle cx="29" cy="41" r="1.8" fill={palette.text} opacity="0.6" />
          </>
        )}

        {shape === 'liquid' && (
          <>
            <rect
              x="25"
              y="9"
              width="14"
              height="8"
              rx="2"
              fill="#cbd5e1"
              stroke="#64748b"
              strokeWidth="2"
            />
            <path
              d="M24 17 H40 L44 26 V50 A5 5 0 0 1 39 55 H25 A5 5 0 0 1 20 50 V26 Z"
              fill={palette.fill}
              stroke={palette.stroke}
              strokeWidth="3"
            />
            <rect
              x="25"
              y="32"
              width="14"
              height="12"
              rx="2"
              fill="#ffffff"
              fillOpacity="0.55"
            />
          </>
        )}

        {shape === 'patch' && (
          <>
            <rect
              x="12"
              y="12"
              width="40"
              height="40"
              rx="10"
              fill={palette.fill}
              stroke={palette.stroke}
              strokeWidth="3"
            />
            <rect
              x="21"
              y="21"
              width="22"
              height="22"
              rx="4"
              fill="#ffffff"
              fillOpacity="0.45"
              stroke={palette.stroke}
              strokeWidth="1.5"
              strokeDasharray="3 2"
            />
          </>
        )}

        {shape === 'other' && (
          <>
            <polygon
              points="32,10 52,22 52,42 32,54 12,42 12,22"
              fill={palette.fill}
              stroke={palette.stroke}
              strokeWidth="3"
            />
            {shortImprint && (
              <text
                x="32"
                y="36"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill={palette.text}
              >
                {shortImprint}
              </text>
            )}
          </>
        )}
      </svg>
    </div>
  );
}
