'use client';

import React, { useState } from 'react';
import {
  Ban,
  Building2,
  Calendar,
  Clock,
  Eye,
  EyeOff,
  Info,
  Pill,
  ShieldAlert,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react';
import { MedicationItem, Prescription } from '@/types/medication';
import {
  calculatePrescriptionStatus,
  formatKoreanDate,
  MEAL_RELATION_META,
  TIMING_META,
} from '@/lib/dateCalc';
import PillVisual, {
  AVOID_CATEGORY_META,
  PILL_COLOR_META,
  PILL_SHAPE_META,
} from '@/components/PillVisual';

interface MedicationDetailModalProps {
  medication: MedicationItem;
  prescription: Prescription;
  privacyMode?: boolean;
  onClose: () => void;
}

export default function MedicationDetailModal({
  medication,
  prescription,
  privacyMode = false,
  onClose,
}: MedicationDetailModalProps) {
  const [revealInModal, setRevealInModal] = useState(false);
  const status = calculatePrescriptionStatus(prescription);
  const mealMeta = MEAL_RELATION_META[medication.mealRelation];
  const shapeKey = medication.pillShape || 'round';
  const colorKey = medication.pillColor || 'white';
  const shapeMeta = PILL_SHAPE_META[shapeKey] || PILL_SHAPE_META.round;
  const colorMeta = PILL_COLOR_META[colorKey] || PILL_COLOR_META.white;
  const avoidList = medication.avoidConditions ?? [];

  if (privacyMode && !revealInModal) {
    return (
      <div
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-700/80 bg-slate-900 p-6 pb-safe text-center text-slate-100 shadow-2xl space-y-4"
        >
          <div className="mx-auto h-1 w-10 rounded-full bg-slate-700 sm:hidden" />
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/15 border border-violet-500/35 text-violet-300">
            <EyeOff className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-white">
              화면 가림 모드가 켜져 있습니다
            </h3>
            <p className="text-xs leading-relaxed text-slate-400">
              주변 시선을 확인한 뒤 아래 버튼을 누르면 이 약의 모양·효능·피해야
              할 조건을 잠시 확인할 수 있습니다.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-slate-800 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-700"
            >
              닫기
            </button>
            <button
              type="button"
              onClick={() => setRevealInModal(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 py-2.5 text-sm font-bold text-white hover:bg-violet-500"
            >
              <Eye className="h-4 w-4" />
              잠시 보기
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-slate-700/80 bg-slate-900 text-slate-100 shadow-2xl"
      >
        {/* 상단 고정 헤더 + 알약 모양·색상 시각 카드 */}
        <div className="shrink-0 border-b border-slate-800 px-5 pt-3 pb-4 sm:px-6 sm:pt-5">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-700 sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3.5 min-w-0">
              <PillVisual
                shape={shapeKey}
                color={colorKey}
                imprint={medication.pillImprint}
                size="lg"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-300 border border-emerald-500/30">
                    <Pill className="h-3 w-3" />
                    {medication.category || '처방 의약품'}
                  </span>
                </div>
                <h2 className="mt-1.5 text-lg sm:text-xl font-bold tracking-tight text-white break-keep leading-snug">
                  {medication.name}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400 truncate">
                  {prescription.title} · {prescription.hospitalName || '병원 미기재'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-slate-800 p-2 text-slate-400 hover:bg-slate-700 hover:text-white transition shrink-0"
              aria-label="닫기"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* 알약 구분 정보 한눈에 보기 (색상 · 모양 · 각인 · 외형) */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/90 bg-slate-950/70 px-2.5 py-1 text-xs font-medium text-slate-200">
              <span
                className={`h-2.5 w-2.5 rounded-full border ${colorMeta.swatchClass}`}
              />
              {colorMeta.label} · {shapeMeta.label}
            </span>
            {medication.pillImprint && (
              <span className="rounded-lg border border-slate-700/90 bg-slate-950/70 px-2.5 py-1 text-xs font-semibold text-sky-300">
                각인: {medication.pillImprint}
              </span>
            )}
            {medication.pillAppearance && (
              <span className="rounded-lg border border-slate-800 bg-slate-800/70 px-2.5 py-1 text-xs text-slate-300">
                {medication.pillAppearance}
              </span>
            )}
          </div>
        </div>

        {/* 스크롤 본문 */}
        <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 space-y-3.5">
          {/* 1. 효능·효과 (무슨 약인가요?) */}
          <div className="rounded-2xl border border-emerald-500/25 bg-emerald-950/20 p-3.5 sm:p-4">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-emerald-300">
              <Sparkles className="h-4 w-4" />
              <span>어떤 약인가요? (효능·효과)</span>
            </div>
            <p className="mt-2 text-[15px] leading-relaxed text-slate-100">
              {medication.description ||
                '등록된 상세 효능 설명이 없습니다. 처방 수정 화면에서 AI 약효 자동채우기를 실행해 보세요.'}
            </p>
          </div>

          {/* 2. 효능 저해 및 피해야 할 조건 (술·담배·음식·목욕·수혈 등) */}
          <div className="rounded-2xl border border-rose-500/35 bg-rose-950/20 p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-rose-300">
                <Ban className="h-4 w-4" />
                <span>효능 저해 · 피해야 할 조건</span>
              </div>
              {avoidList.length > 0 && (
                <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[11px] font-bold text-rose-200">
                  {avoidList.length}건 주의
                </span>
              )}
            </div>

            {avoidList.length === 0 ? (
              <p className="mt-2 text-xs leading-relaxed text-slate-400">
                등록된 특이 금기 조건(술·담배·음식·생활·의료)이 없습니다. 처방
                수정에서 AI 자동채우기 또는 직접 추가할 수 있습니다.
              </p>
            ) : (
              <div className="mt-2.5 space-y-2">
                {avoidList.map((cond, idx) => {
                  const catMeta =
                    AVOID_CATEGORY_META[cond.category] ||
                    AVOID_CATEGORY_META.food;
                  return (
                    <div
                      key={`${cond.category}-${cond.label}-${idx}`}
                      className="rounded-xl border border-rose-500/20 bg-slate-950/65 p-3"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${catMeta.badgeClass}`}
                        >
                          <span>{catMeta.emoji}</span>
                          <span>{catMeta.label}</span>
                        </span>
                        <span className="text-sm font-bold text-white">
                          {cond.label}
                        </span>
                      </div>
                      {cond.reason && (
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                          {cond.reason}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. 언제 어떻게 먹어야 하나요? (복용 시기 및 용법) */}
          <div className="rounded-2xl border border-sky-500/25 bg-sky-950/20 p-3.5 sm:p-4">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-sky-300">
              <Clock className="h-4 w-4" />
              <span>언제, 어떻게 복용하나요?</span>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {medication.timings.map((timing) => {
                const tMeta = TIMING_META[timing];
                return (
                  <span
                    key={timing}
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs sm:text-sm font-semibold ${tMeta.badgeClass}`}
                  >
                    {tMeta.label} ({tMeta.timeHint})
                  </span>
                );
              })}
              <span
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs sm:text-sm font-semibold ${mealMeta.badgeClass}`}
              >
                <Utensils className="h-3.5 w-3.5" />
                {mealMeta.label}
              </span>
              <span className="rounded-xl border border-slate-700 bg-slate-800/90 px-2.5 py-1 text-xs sm:text-sm font-semibold text-white">
                1회 {medication.dosage || '1정'} · 1일 {medication.timings.length}회
              </span>
            </div>
          </div>

          {/* 4. 일반 복용 주의사항 */}
          <div className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-3.5 sm:p-4">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-amber-300">
              <ShieldAlert className="h-4 w-4" />
              <span>복용 시 일반 주의사항</span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-amber-100/90">
              {medication.precautions ||
                '특이 주의사항이 기재되지 않았습니다. 이상 반응이 나타나면 복용을 중단하고 의사·약사와 상담하세요.'}
            </p>
          </div>

          {/* 5. 처방일 및 재처방 일정 */}
          <div className="rounded-2xl border border-slate-700/80 bg-slate-800/50 p-3.5 sm:p-4">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-200">
              <Calendar className="h-4 w-4 text-indigo-400" />
              <span>처방일 및 재처방 일정</span>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-slate-900/80 p-3 border border-slate-800">
                <div className="text-[11px] text-slate-400">
                  처방일 ({prescription.totalDays}일분)
                </div>
                <div className="mt-1 text-sm font-semibold text-slate-100">
                  {formatKoreanDate(prescription.prescribedDate, false)}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {status.elapsedDays}일차 진행 중
                </div>
              </div>

              <div className="rounded-xl bg-slate-900/80 p-3 border border-slate-800">
                <div className="text-[11px] text-slate-400">다시 갈 날</div>
                <div className="mt-1 text-sm font-semibold text-emerald-300">
                  {formatKoreanDate(status.recommendedVisitDate, false)}
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-amber-300">
                  {status.urgencyLabel}
                </div>
              </div>
            </div>

            {(prescription.hospitalName || prescription.pharmacyName) && (
              <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                {prescription.hospitalName && (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="h-3.5 w-3.5 text-slate-500" />
                    <strong className="text-slate-200">
                      {prescription.hospitalName}
                    </strong>
                  </span>
                )}
                {prescription.pharmacyName && (
                  <span className="inline-flex items-center gap-1">
                    <Info className="h-3.5 w-3.5 text-slate-500" />
                    조제:{' '}
                    <strong className="text-slate-200">
                      {prescription.pharmacyName}
                    </strong>
                  </span>
                )}
              </div>
            )}
          </div>

          <p className="text-center text-[11px] leading-relaxed text-slate-500 pt-1">
            안내된 약효·피해야 할 조건은 복약 참고 정보입니다. 개인 질환·병용
            약물에 따른 최종 판단은 담당 의사·약사와 상담하세요.
          </p>
        </div>

        {/* 하단 고정 닫기 버튼 */}
        <div className="shrink-0 border-t border-slate-800 bg-slate-900/95 px-5 py-3.5 pb-safe sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white hover:bg-emerald-500 transition"
          >
            확인 완료
          </button>
        </div>
      </div>
    </div>
  );
}
