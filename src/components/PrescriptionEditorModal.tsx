'use client';

import React, { useState, useRef } from 'react';
import {
  Camera,
  Check,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  AvoidCategory,
  AvoidCondition,
  IntakeTiming,
  MealRelation,
  MedicationItem,
  PillColor,
  PillShape,
  Prescription,
} from '@/types/medication';
import {
  addDaysToDateString,
  getTodayDateString,
  MEAL_RELATION_META,
  TIMING_META,
} from '@/lib/dateCalc';
import PillVisual, {
  AVOID_CATEGORY_META,
  COMMON_AVOID_PRESETS,
  PILL_COLOR_META,
  PILL_SHAPE_META,
} from '@/components/PillVisual';

interface PrescriptionEditorModalProps {
  profileId: string;
  initialPrescription?: Prescription | null;
  initialMode?: 'manual' | 'scan';
  onSave: (prescription: Prescription) => void;
  onClose: () => void;
}

const ALL_TIMINGS: IntakeTiming[] = ['morning', 'lunch', 'dinner', 'bedtime'];
const ALL_MEAL_RELATIONS: MealRelation[] = [
  'after_30m',
  'immediately_after',
  'before_30m',
  'empty_stomach',
  'anytime',
];
const ALL_PILL_SHAPES: PillShape[] = [
  'round',
  'oval',
  'capsule',
  'oblong',
  'powder',
  'liquid',
  'patch',
  'other',
];
const ALL_PILL_COLORS: PillColor[] = [
  'white',
  'yellow',
  'orange',
  'pink',
  'red',
  'green',
  'blue',
  'purple',
  'brown',
  'gray',
];
const ALL_AVOID_CATEGORIES: AvoidCategory[] = [
  'alcohol',
  'smoking',
  'food',
  'activity',
  'medical',
];

function createEmptyMedication(): MedicationItem {
  return {
    id: `med-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    category: '',
    dosage: '1정',
    timings: ['morning', 'dinner'],
    mealRelation: 'after_30m',
    description: '',
    precautions: '',
    pillAppearance: '',
    pillShape: 'round',
    pillColor: 'white',
    pillImprint: '',
    avoidConditions: [],
  };
}

export default function PrescriptionEditorModal({
  profileId,
  initialPrescription,
  initialMode = 'manual',
  onSave,
  onClose,
}: PrescriptionEditorModalProps) {
  const today = getTodayDateString();

  const [title, setTitle] = useState(initialPrescription?.title || '');
  const [hospitalName, setHospitalName] = useState(
    initialPrescription?.hospitalName || ''
  );
  const [pharmacyName, setPharmacyName] = useState(
    initialPrescription?.pharmacyName || ''
  );
  const [prescribedDate, setPrescribedDate] = useState(
    initialPrescription?.prescribedDate || today
  );
  const [totalDays, setTotalDays] = useState<number>(
    initialPrescription?.totalDays || 7
  );
  const [nextVisitDate, setNextVisitDate] = useState(
    initialPrescription?.nextVisitDate || addDaysToDateString(today, 7)
  );
  const [autoCalcVisitDate, setAutoCalcVisitDate] = useState<boolean>(
    !initialPrescription?.nextVisitDate ||
      initialPrescription.nextVisitDate ===
        addDaysToDateString(
          initialPrescription.prescribedDate,
          initialPrescription.totalDays
        )
  );
  const [alertLeadDays, setAlertLeadDays] = useState<number>(
    initialPrescription?.alertLeadDays ?? 3
  );
  const [memo, setMemo] = useState(initialPrescription?.memo || '');
  const [medications, setMedications] = useState<MedicationItem[]>(
    initialPrescription?.medications?.length
      ? initialPrescription.medications
      : [createEmptyMedication()]
  );

  // AI 스캔 상태
  const [isScanningImage, setIsScanningImage] = useState(false);
  const [scanStatusMsg, setScanStatusMsg] = useState<string | null>(null);
  const [scanErrorMsg, setScanErrorMsg] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [lookingUpMedId, setLookingUpMedId] = useState<string | null>(null);
  const [customAvoidDrafts, setCustomAvoidDrafts] = useState<
    Record<string, { category: AvoidCategory; label: string; reason: string }>
  >({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handlePrescribedDateChange = (newDate: string) => {
    setPrescribedDate(newDate);
    if (autoCalcVisitDate && newDate) {
      setNextVisitDate(addDaysToDateString(newDate, totalDays));
    }
  };

  const handleTotalDaysChange = (newDays: number) => {
    const validDays = Math.max(1, newDays || 1);
    setTotalDays(validDays);
    if (autoCalcVisitDate && prescribedDate) {
      setNextVisitDate(addDaysToDateString(prescribedDate, validDays));
    }
  };

  const handleMedicationChange = <K extends keyof MedicationItem>(
    medId: string,
    field: K,
    value: MedicationItem[K]
  ) => {
    setMedications((prev) =>
      prev.map((m) => (m.id === medId ? { ...m, [field]: value } : m))
    );
  };

  const toggleMedicationTiming = (medId: string, timing: IntakeTiming) => {
    setMedications((prev) =>
      prev.map((m) => {
        if (m.id !== medId) return m;
        const exists = m.timings.includes(timing);
        const nextTimings = exists
          ? m.timings.filter((t) => t !== timing)
          : [...m.timings, timing];
        return {
          ...m,
          timings: nextTimings.length > 0 ? nextTimings : [timing],
        };
      })
    );
  };

  const addMedicationRow = () => {
    setMedications((prev) => [...prev, createEmptyMedication()]);
  };

  const removeMedicationRow = (medId: string) => {
    if (medications.length <= 1) return;
    setMedications((prev) => prev.filter((m) => m.id !== medId));
  };

  const toggleAvoidPreset = (medId: string, preset: AvoidCondition) => {
    setMedications((prev) =>
      prev.map((m) => {
        if (m.id !== medId) return m;
        const current = m.avoidConditions ?? [];
        const exists = current.some((c) => c.label === preset.label);
        return {
          ...m,
          avoidConditions: exists
            ? current.filter((c) => c.label !== preset.label)
            : [...current, preset],
        };
      })
    );
  };

  const addCustomAvoidCondition = (medId: string) => {
    const draft = customAvoidDrafts[medId] || {
      category: 'food' as AvoidCategory,
      label: '',
      reason: '',
    };
    if (!draft.label.trim()) return;
    setMedications((prev) =>
      prev.map((m) =>
        m.id === medId
          ? {
              ...m,
              avoidConditions: [
                ...(m.avoidConditions ?? []),
                {
                  category: draft.category,
                  label: draft.label.trim(),
                  reason: draft.reason.trim(),
                },
              ],
            }
          : m
      )
    );
    setCustomAvoidDrafts((prev) => ({
      ...prev,
      [medId]: { category: draft.category, label: '', reason: '' },
    }));
  };

  const removeAvoidCondition = (medId: string, idx: number) => {
    setMedications((prev) =>
      prev.map((m) =>
        m.id === medId
          ? {
              ...m,
              avoidConditions: (m.avoidConditions ?? []).filter(
                (_, i) => i !== idx
              ),
            }
          : m
      )
    );
  };

  // 약품명 하나로 AI 효능·주의사항 자동 채우기
  const handleLookupMedicationByAI = async (med: MedicationItem) => {
    if (!med.name.trim()) {
      setScanErrorMsg('먼저 약품명을 입력한 후 [AI 효능 자동채우기]를 눌러주세요.');
      return;
    }
    setLookingUpMedId(med.id);
    setScanErrorMsg(null);
    try {
      const res = await fetch('/api/analyze-prescription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'medication-lookup',
          medicationName: med.name.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || '약품 정보 조회에 실패했습니다.');
      }

      const info = json.data;
      setMedications((prev) =>
        prev.map((item) => {
          if (item.id !== med.id) return item;
          return {
            ...item,
            name: info.name || item.name,
            category: info.category || item.category,
            dosage: info.dosage || item.dosage,
            timings:
              Array.isArray(info.timings) && info.timings.length > 0
                ? info.timings
                : item.timings,
            mealRelation: info.mealRelation || item.mealRelation,
            description: info.description || item.description,
            precautions: info.precautions || item.precautions,
            pillAppearance: info.pillAppearance || item.pillAppearance,
            pillShape: ALL_PILL_SHAPES.includes(info.pillShape)
              ? info.pillShape
              : item.pillShape || 'round',
            pillColor: ALL_PILL_COLORS.includes(info.pillColor)
              ? info.pillColor
              : item.pillColor || 'white',
            pillImprint:
              typeof info.pillImprint === 'string'
                ? info.pillImprint
                : item.pillImprint,
            avoidConditions:
              Array.isArray(info.avoidConditions) &&
              info.avoidConditions.length > 0
                ? info.avoidConditions
                : item.avoidConditions || [],
          };
        })
      );
      setScanStatusMsg(`'${med.name}'의 효능 및 복약지도 정보를 자동으로 채웠습니다.`);
    } catch (err: unknown) {
      setScanErrorMsg(
        err instanceof Error ? err.message : 'AI 약품 조회 중 오류가 발생했습니다.'
      );
    } finally {
      setLookingUpMedId(null);
    }
  };

  // 약봉투 / 처방전 사진 업로드 및 Gemini AI 판독
  const handleImageFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setScanErrorMsg(null);
    setScanStatusMsg('약봉투/처방전 이미지를 읽는 중입니다...');
    setIsScanningImage(true);

    try {
      const base64DataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('파일을 읽지 못했습니다.'));
        reader.readAsDataURL(file);
      });

      setPreviewImage(base64DataUrl);
      setScanStatusMsg(
        'Gemini AI가 처방일, 투약일수, 약품 목록과 효능·주의사항을 분석하고 있습니다...'
      );

      const res = await fetch('/api/analyze-prescription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'image-scan',
          imageBase64: base64DataUrl,
          mimeType: file.type || 'image/jpeg',
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || '약봉투 이미지 분석에 실패했습니다.');
      }

      const parsed = json.data;
      const detectedDate =
        parsed.prescribedDate && /^\d{4}-\d{2}-\d{2}$/.test(parsed.prescribedDate)
          ? parsed.prescribedDate
          : prescribedDate;
      const detectedDays = Math.max(1, Number(parsed.totalDays) || totalDays);

      if (parsed.title) setTitle(parsed.title);
      if (parsed.hospitalName) setHospitalName(parsed.hospitalName);
      if (parsed.pharmacyName) setPharmacyName(parsed.pharmacyName);
      setPrescribedDate(detectedDate);
      setTotalDays(detectedDays);
      setNextVisitDate(addDaysToDateString(detectedDate, detectedDays));
      if (parsed.memo) setMemo(parsed.memo);

      if (Array.isArray(parsed.medications) && parsed.medications.length > 0) {
        const mappedMeds: MedicationItem[] = parsed.medications.map(
          (m: Partial<MedicationItem>, idx: number) => ({
            id: `med-${Date.now()}-${idx}`,
            name: m.name || `처방약 ${idx + 1}`,
            category: m.category || '처방 의약품',
            dosage: m.dosage || '1정',
            timings:
              Array.isArray(m.timings) && m.timings.length > 0
                ? (m.timings as IntakeTiming[])
                : ['morning', 'dinner'],
            mealRelation: (m.mealRelation as MealRelation) || 'after_30m',
            description: m.description || '',
            precautions: m.precautions || '',
            pillAppearance: m.pillAppearance || '',
            pillShape: ALL_PILL_SHAPES.includes(m.pillShape as PillShape)
              ? (m.pillShape as PillShape)
              : 'round',
            pillColor: ALL_PILL_COLORS.includes(m.pillColor as PillColor)
              ? (m.pillColor as PillColor)
              : 'white',
            pillImprint: m.pillImprint || '',
            avoidConditions: Array.isArray(m.avoidConditions)
              ? m.avoidConditions
              : [],
          })
        );
        setMedications(mappedMeds);
      }

      setScanStatusMsg(
        `AI 분석 완료! 총 ${parsed.medications?.length || 0}개의 약품과 처방 일정을 자동으로 채웠습니다. 내용을 확인 후 저장하세요.`
      );
    } catch (err: unknown) {
      setScanErrorMsg(
        err instanceof Error
          ? err.message
          : '이미지 분석 중 오류가 발생했습니다. 직접 입력하거나 다시 시도해 주세요.'
      );
      setScanStatusMsg(null);
    } finally {
      setIsScanningImage(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validMeds = medications.filter((m) => m.name.trim().length > 0);
    if (validMeds.length === 0) {
      setScanErrorMsg('최소 1개 이상의 약품명을 입력해 주세요.');
      return;
    }

    const finalTitle =
      title.trim() ||
      `${hospitalName.trim() || '병원'} 처방 (${validMeds[0].name}${
        validMeds.length > 1 ? ` 외 ${validMeds.length - 1}종` : ''
      })`;

    const finalNextVisit =
      nextVisitDate && nextVisitDate.trim()
        ? nextVisitDate
        : addDaysToDateString(prescribedDate, totalDays);

    const saved: Prescription = {
      id: initialPrescription?.id || `rx-${Date.now()}`,
      profileId,
      title: finalTitle,
      hospitalName: hospitalName.trim(),
      pharmacyName: pharmacyName.trim(),
      prescribedDate,
      totalDays,
      nextVisitDate: finalNextVisit,
      alertLeadDays: Math.max(1, Number(alertLeadDays) || 3),
      status: initialPrescription?.status || 'active',
      isHidden: initialPrescription?.isHidden ?? false,
      memo: memo.trim(),
      medications: validMeds,
      createdAt: initialPrescription?.createdAt || new Date().toISOString(),
    };

    onSave(saved);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex h-[94dvh] sm:h-auto sm:max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-slate-700/80 bg-slate-900 text-slate-100 shadow-2xl"
      >
        {/* 상단 고정 헤더 */}
        <div className="shrink-0 border-b border-slate-800 px-4 pt-3 pb-3.5 sm:px-6 sm:py-4">
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-slate-700 sm:hidden" />
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold text-white truncate">
                {initialPrescription ? '처방 수정' : '새 처방 등록'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 truncate">
                사진 스캔 또는 약 이름 입력으로 빠르게 등록하세요
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-slate-800 p-2 text-slate-400 hover:bg-slate-700 hover:text-white shrink-0"
              aria-label="닫기"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* 본문 폼 영역 (스크롤 영역 + 하단 고정 액션 바) */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* AI 약봉투/처방전 사진 스캔 배너 */}
          <div
            className={`rounded-2xl border p-3.5 sm:p-4 transition ${
              initialMode === 'scan'
                ? 'border-emerald-500/50 bg-emerald-950/30'
                : 'border-slate-700/80 bg-slate-800/40'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="rounded-xl bg-emerald-500/20 p-2.5 text-emerald-300 border border-emerald-500/30 shrink-0">
                  <Camera className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white flex flex-wrap items-center gap-1.5">
                    AI 약봉투 · 처방전 스캔
                    <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      Gemini Vision
                    </span>
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    사진을 선택하면 처방일, 투약일수, 약품과 효능을 자동 입력합니다.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageFileSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isScanningImage}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-emerald-500 disabled:opacity-50 transition"
                >
                  {isScanningImage ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      AI 분석 중...
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4" />
                      사진 촬영 / 선택
                    </>
                  )}
                </button>
              </div>
            </div>

            {previewImage && (
              <div className="mt-3 flex items-center gap-3 rounded-xl bg-slate-900/70 p-2.5 border border-slate-800">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewImage}
                  alt="업로드된 처방전/약봉투 미리보기"
                  className="h-14 w-14 rounded-lg object-cover border border-slate-700"
                />
                <div className="text-xs text-slate-300 flex-1">
                  {isScanningImage
                    ? '사진에서 처방 정보와 의약품 목록을 추출하고 있습니다...'
                    : '스캔된 이미지가 적용되었습니다. 아래 입력란에서 상세 내용을 확인·수정할 수 있습니다.'}
                </div>
              </div>
            )}

            {scanStatusMsg && (
              <div className="mt-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3.5 py-2 text-xs text-emerald-200 flex items-center gap-2">
                <Sparkles className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{scanStatusMsg}</span>
              </div>
            )}

            {scanErrorMsg && (
              <div className="mt-3 rounded-xl bg-rose-500/15 border border-rose-500/30 px-3.5 py-2 text-xs text-rose-200">
                {scanErrorMsg}
              </div>
            )}
          </div>

          {/* 1. 처방 기본 정보 및 날짜 (언제 처방받았고 언제 다시 가야 하는지) */}
          <div className="rounded-2xl border border-slate-800 bg-slate-800/30 p-4 space-y-4">
            <h3 className="text-sm font-bold text-emerald-300">
              1. 처방 기본 정보 및 재처방(병원 방문) 일정
            </h3>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-1">
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  처방 별칭 (비워두면 자동 생성)
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="예: 내과 혈압약 정기처방, 감기약"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  처방 병원명
                </label>
                <input
                  type="text"
                  value={hospitalName}
                  onChange={(e) => setHospitalName(e.target.value)}
                  placeholder="예: 서울튼튼내과의원"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  조제 약국명
                </label>
                <input
                  type="text"
                  value={pharmacyName}
                  onChange={(e) => setPharmacyName(e.target.value)}
                  placeholder="예: 온누리약국"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  처방받은 날짜 (처방일)
                </label>
                <input
                  type="date"
                  required
                  value={prescribedDate}
                  onChange={(e) => handlePrescribedDateChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  총 투약 일수 (며칠분)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={365}
                    required
                    value={totalDays}
                    onChange={(e) => handleTotalDaysChange(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                  <span className="text-xs text-slate-400 shrink-0">일분</span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {[3, 5, 7, 14, 30, 60, 90].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleTotalDaysChange(d)}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                        totalDays === d
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                      }`}
                    >
                      {d}일
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-emerald-300">
                    재처방(병원 방문) 예정일
                  </label>
                  <label className="inline-flex items-center gap-1 text-[11px] text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoCalcVisitDate}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setAutoCalcVisitDate(checked);
                        if (checked) {
                          setNextVisitDate(
                            addDaysToDateString(prescribedDate, totalDays)
                          );
                        }
                      }}
                      className="rounded border-slate-600"
                    />
                    자동계산
                  </label>
                </div>
                <input
                  type="date"
                  value={nextVisitDate}
                  onChange={(e) => {
                    setAutoCalcVisitDate(false);
                    setNextVisitDate(e.target.value);
                  }}
                  className="w-full rounded-xl border border-emerald-500/40 bg-slate-900 px-3.5 py-2 text-sm text-emerald-200 focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  방문 임박 경고 기준
                </label>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-slate-400 shrink-0">방문</span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={alertLeadDays}
                    onChange={(e) => setAlertLeadDays(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                  />
                  <span className="text-xs text-slate-400 shrink-0">일 전부터 알림</span>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                전체 복약 메모 (선택)
              </label>
              <input
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="예: 다음 외래 방문 시 채혈 검사 있음 (금식 필요)"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {/* 2. 처방된 약 목록 및 복용 시간/효능 */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-sky-300">
                  2. 처방된 약 목록 및 복용 방법 ({medications.length}종)
                </h3>
                <p className="text-xs text-slate-400">
                  약 이름만 입력하고 <strong className="text-emerald-300">[AI 약효 자동채우기]</strong>를 누르면 효능과 주의사항이 자동으로 입력됩니다.
                </p>
              </div>
              <button
                type="button"
                onClick={addMedicationRow}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600/20 border border-sky-500/40 px-3.5 py-2 text-xs font-bold text-sky-300 hover:bg-sky-600/30 transition"
              >
                <Plus className="h-4 w-4" />
                약품 추가
              </button>
            </div>

            <div className="space-y-4">
              {medications.map((med, idx) => (
                <div
                  key={med.id}
                  className="rounded-2xl border border-slate-700/80 bg-slate-800/40 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-700/70 px-2.5 py-1 text-xs font-bold text-slate-200">
                      약품 #{idx + 1}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={lookingUpMedId === med.id}
                        onClick={() => handleLookupMedicationByAI(med)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 px-3 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-50 transition"
                      >
                        {lookingUpMedId === med.id ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            AI 조회 중...
                          </>
                        ) : (
                          <>
                            <Wand2 className="h-3.5 w-3.5" />
                            AI 약효 자동채우기
                          </>
                        )}
                      </button>

                      {medications.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeMedicationRow(med.id)}
                          className="rounded-lg bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500/30 transition"
                          title="이 약품 삭제"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 약품명 / 분류 / 1회 복용량 */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                    <div className="sm:col-span-5">
                      <label className="block text-xs text-slate-400 mb-1">
                        약품명 *
                      </label>
                      <input
                        type="text"
                        required
                        value={med.name}
                        onChange={(e) =>
                          handleMedicationChange(med.id, 'name', e.target.value)
                        }
                        placeholder="예: 타이레놀정 500mg, 아모디핀정"
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-xs text-slate-400 mb-1">
                        약물 분류 / 핵심 효능
                      </label>
                      <input
                        type="text"
                        value={med.category}
                        onChange={(e) =>
                          handleMedicationChange(med.id, 'category', e.target.value)
                        }
                        placeholder="예: 해열진통제, 혈압강하제, 위장약"
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-xs text-slate-400 mb-1">
                        1회 복용량
                      </label>
                      <input
                        type="text"
                        value={med.dosage}
                        onChange={(e) =>
                          handleMedicationChange(med.id, 'dosage', e.target.value)
                        }
                        placeholder="예: 1정, 1포, 5ml"
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* 언제 먹어야 하는지 (복용 시간대 + 식전/식후) */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">
                        복용 시간대 (중복 선택 가능)
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {ALL_TIMINGS.map((t) => {
                          const selected = med.timings.includes(t);
                          const meta = TIMING_META[t];
                          return (
                            <button
                              key={t}
                              type="button"
                              onClick={() => toggleMedicationTiming(med.id, t)}
                              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                                selected
                                  ? meta.badgeClass
                                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:bg-slate-800'
                              }`}
                            >
                              {selected && <Check className="h-3.5 w-3.5" />}
                              {meta.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">
                        식사 전·후 복용 기준
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {ALL_MEAL_RELATIONS.map((rel) => {
                          const selected = med.mealRelation === rel;
                          const meta = MEAL_RELATION_META[rel];
                          return (
                            <button
                              key={rel}
                              type="button"
                              onClick={() =>
                                handleMedicationChange(med.id, 'mealRelation', rel)
                              }
                              className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                                selected
                                  ? meta.badgeClass
                                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:bg-slate-800'
                              }`}
                            >
                              {meta.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* 상세 효능 및 주의사항 */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        상세 효능·효과 (무슨 약인가요?)
                      </label>
                      <textarea
                        rows={2}
                        value={med.description}
                        onChange={(e) =>
                          handleMedicationChange(med.id, 'description', e.target.value)
                        }
                        placeholder="이 약의 역할과 효능을 적어두세요 (AI 자동채우기 가능)"
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">
                        복용 주의사항 / 부작용
                      </label>
                      <textarea
                        rows={2}
                        value={med.precautions}
                        onChange={(e) =>
                          handleMedicationChange(med.id, 'precautions', e.target.value)
                        }
                        placeholder="졸음 주의, 속쓰림 시 식직후 복용 등"
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* 약 모양 · 색상 · 식별 각인 */}
                  <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-3 space-y-3">
                    <div className="flex items-center gap-3">
                      <PillVisual
                        shape={med.pillShape || 'round'}
                        color={med.pillColor || 'white'}
                        imprint={med.pillImprint}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-200">
                          약 모양 · 색상 구분
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {PILL_COLOR_META[med.pillColor || 'white'].label} ·{' '}
                          {PILL_SHAPE_META[med.pillShape || 'round'].label}
                          {med.pillImprint ? ` · 각인 ${med.pillImprint}` : ''}
                        </div>
                      </div>
                      <input
                        type="text"
                        maxLength={10}
                        value={med.pillImprint || ''}
                        onChange={(e) =>
                          handleMedicationChange(
                            med.id,
                            'pillImprint',
                            e.target.value
                          )
                        }
                        placeholder="각인(예: AM5)"
                        className="w-28 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {ALL_PILL_SHAPES.map((shape) => {
                        const selected = (med.pillShape || 'round') === shape;
                        return (
                          <button
                            key={shape}
                            type="button"
                            onClick={() =>
                              handleMedicationChange(med.id, 'pillShape', shape)
                            }
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                              selected
                                ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                                : 'border-slate-700 bg-slate-950 text-slate-400 hover:bg-slate-800'
                            }`}
                          >
                            {PILL_SHAPE_META[shape].label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {ALL_PILL_COLORS.map((c) => {
                        const selected = (med.pillColor || 'white') === c;
                        const meta = PILL_COLOR_META[c];
                        return (
                          <button
                            key={c}
                            type="button"
                            title={meta.label}
                            onClick={() =>
                              handleMedicationChange(med.id, 'pillColor', c)
                            }
                            className={`h-6 w-6 rounded-full border-2 transition ${
                              meta.swatchClass
                            } ${
                              selected
                                ? 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-slate-900 scale-110'
                                : 'opacity-75 hover:opacity-100'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* 효능 저해 · 피해야 할 조건 */}
                  <div className="rounded-xl border border-rose-500/25 bg-rose-950/15 p-3 space-y-2.5">
                    <div className="text-xs font-bold text-rose-200">
                      피해야 할 조건 (술·담배·음식·목욕·헌혈/수혈 등)
                    </div>

                    {/* 빠른 프리셋 선택 */}
                    <div className="flex flex-wrap gap-1.5">
                      {COMMON_AVOID_PRESETS.map((preset) => {
                        const active = (med.avoidConditions ?? []).some(
                          (c) => c.label === preset.label
                        );
                        const catMeta = AVOID_CATEGORY_META[preset.category];
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => toggleAvoidPreset(med.id, preset)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                              active
                                ? 'border-rose-400 bg-rose-500/25 text-rose-100'
                                : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            <span>{catMeta.emoji}</span>
                            <span>{preset.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* 등록된 조건 목록 */}
                    {(med.avoidConditions ?? []).length > 0 && (
                      <div className="space-y-1.5">
                        {(med.avoidConditions ?? []).map((cond, cIdx) => {
                          const catMeta =
                            AVOID_CATEGORY_META[cond.category] ||
                            AVOID_CATEGORY_META.food;
                          return (
                            <div
                              key={`${cond.label}-${cIdx}`}
                              className="flex items-start justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="font-bold text-white">
                                  {catMeta.emoji} {cond.label}
                                </span>
                                {cond.reason && (
                                  <p className="mt-0.5 text-[11px] text-slate-400">
                                    {cond.reason}
                                  </p>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => removeAvoidCondition(med.id, cIdx)}
                                className="rounded p-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300 shrink-0"
                                aria-label="조건 삭제"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* 직접 조건 추가 */}
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-12">
                      <select
                        value={customAvoidDrafts[med.id]?.category || 'food'}
                        onChange={(e) =>
                          setCustomAvoidDrafts((prev) => ({
                            ...prev,
                            [med.id]: {
                              category: e.target.value as AvoidCategory,
                              label: prev[med.id]?.label || '',
                              reason: prev[med.id]?.reason || '',
                            },
                          }))
                        }
                        className="sm:col-span-3 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
                      >
                        {ALL_AVOID_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {AVOID_CATEGORY_META[cat].emoji}{' '}
                            {AVOID_CATEGORY_META[cat].label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={customAvoidDrafts[med.id]?.label || ''}
                        onChange={(e) =>
                          setCustomAvoidDrafts((prev) => ({
                            ...prev,
                            [med.id]: {
                              category: prev[med.id]?.category || 'food',
                              label: e.target.value,
                              reason: prev[med.id]?.reason || '',
                            },
                          }))
                        }
                        placeholder="예: 고등어, 수혈, 카페인"
                        className="sm:col-span-4 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={customAvoidDrafts[med.id]?.reason || ''}
                        onChange={(e) =>
                          setCustomAvoidDrafts((prev) => ({
                            ...prev,
                            [med.id]: {
                              category: prev[med.id]?.category || 'food',
                              label: prev[med.id]?.label || '',
                              reason: e.target.value,
                            },
                          }))
                        }
                        placeholder="피해야 하는 이유 (선택)"
                        className="sm:col-span-3 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => addCustomAvoidCondition(med.id)}
                        className="sm:col-span-2 rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700 transition"
                      >
                        + 추가
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          </div>

          {/* 하단 고정 저장/취소 버튼 */}
          <div className="shrink-0 grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2.5 border-t border-slate-800 bg-slate-900/95 px-4 py-3.5 pb-safe sm:px-6">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-800 px-5 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-700"
            >
              취소
            </button>
            <button
              type="submit"
              className="rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-500 transition"
            >
              {initialPrescription ? '수정 저장' : '처방 저장'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

