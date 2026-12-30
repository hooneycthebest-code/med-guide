'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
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
  Profile,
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
  profiles: Profile[];
  existingPrescriptions: Prescription[];
  initialPrescription?: Prescription | null;
  initialMode?: 'manual' | 'scan';
  onCreateProfile: (
    name: string,
    relation: string,
    color: string
  ) => Promise<Profile | null>;
  onSave: (prescription: Prescription) => void | Promise<void>;
  onClose: () => void;
}

function normalizeStr(value?: string | null): string {
  return (value || '').replace(/\s+/g, '').toLowerCase();
}

function normalizeMedKey(name: string): string {
  return name
    .replace(/\([^)]*\)/g, '')
    .replace(/[0-9.,]+\s*(mg|ml|mcg|g|iu|정|캡슐|포)/gi, '')
    .replace(/\s+/g, '')
    .toLowerCase()
    .trim();
}

function findDuplicatePrescription(
  existingPrescriptions: Prescription[],
  candidate: {
    editingId?: string | null;
    profileId: string;
    prescribedDate: string;
    hospitalName: string;
    pharmacyName: string;
    totalDays: number;
    medNames: string[];
  }
): Prescription | null {
  if (!candidate.prescribedDate) return null;

  const candHospital = normalizeStr(candidate.hospitalName);
  const candPharmacy = normalizeStr(candidate.pharmacyName);
  const candMeds = candidate.medNames
    .map(normalizeMedKey)
    .filter((k) => k.length > 0);

  for (const rx of existingPrescriptions) {
    if (candidate.editingId && rx.id === candidate.editingId) continue;
    if (rx.profileId !== candidate.profileId) continue;
    if (rx.prescribedDate !== candidate.prescribedDate) continue;

    const rxHospital = normalizeStr(rx.hospitalName);
    if (
      candHospital &&
      rxHospital &&
      (candHospital === rxHospital ||
        candHospital.includes(rxHospital) ||
        rxHospital.includes(candHospital))
    ) {
      return rx;
    }

    const rxPharmacy = normalizeStr(rx.pharmacyName);
    if (
      candPharmacy &&
      rxPharmacy &&
      candPharmacy === rxPharmacy &&
      rx.totalDays === candidate.totalDays
    ) {
      return rx;
    }

    const rxMeds = (rx.medications || [])
      .map((m) => normalizeMedKey(m.name))
      .filter((k) => k.length > 0);
    if (candMeds.length > 0 && rxMeds.length > 0) {
      let overlap = 0;
      for (const cm of candMeds) {
        if (rxMeds.some((rm) => rm === cm || rm.includes(cm) || cm.includes(rm))) {
          overlap += 1;
        }
      }
      const minLen = Math.min(candMeds.length, rxMeds.length);
      if (overlap > 0 && overlap / minLen >= 0.5) {
        return rx;
      }
    }
  }

  return null;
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
    isHidden: false,
  };
}

const AUTO_PROFILE_COLORS = ['violet', 'blue', 'amber', 'rose', 'emerald'] as const;

export default function PrescriptionEditorModal({
  profileId,
  profiles,
  existingPrescriptions,
  initialPrescription,
  initialMode = 'manual',
  onCreateProfile,
  onSave,
  onClose,
}: PrescriptionEditorModalProps) {
  const today = getTodayDateString();

  const [selectedProfileId, setSelectedProfileId] = useState<string>(
    initialPrescription?.profileId || profileId
  );
  const [createNewProfileName, setCreateNewProfileName] = useState<string | null>(
    null
  );
  const [detectedPatientName, setDetectedPatientName] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);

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
  const [lookingUpMedName, setLookingUpMedName] = useState<string>('');
  const [aiElapsedSec, setAiElapsedSec] = useState<number>(0);
  const [aiCompleteModal, setAiCompleteModal] = useState<{
    kind: 'scan' | 'lookup' | 'duplicate';
    headline: string;
    subtext: string;
    summaryLines: string[];
    medNames: string[];
  } | null>(null);
  const [customAvoidDrafts, setCustomAvoidDrafts] = useState<
    Record<string, { category: AvoidCategory; label: string; reason: string }>
  >({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isAiWorking = isScanningImage || lookingUpMedId !== null;

  const resetFormToEmpty = () => {
    const freshToday = getTodayDateString();
    setSelectedProfileId(profileId);
    setCreateNewProfileName(null);
    setDetectedPatientName('');
    setTitle('');
    setHospitalName('');
    setPharmacyName('');
    setPrescribedDate(freshToday);
    setTotalDays(7);
    setNextVisitDate(addDaysToDateString(freshToday, 7));
    setAutoCalcVisitDate(true);
    setAlertLeadDays(3);
    setMemo('');
    setMedications([createEmptyMedication()]);
    setPreviewImage(null);
    setScanStatusMsg(null);
    setScanErrorMsg(null);
    setAiCompleteModal(null);
    setCustomAvoidDrafts({});
  };

  // 현재 입력/스캔 내용 기준 중복 처방 실시간 판별 (새 프로필 생성 시에는 기존 처방이 없으므로 제외)
  const duplicatePrescription = useMemo(() => {
    if (createNewProfileName && createNewProfileName.trim()) return null;
    return findDuplicatePrescription(existingPrescriptions, {
      editingId: initialPrescription?.id,
      profileId: selectedProfileId || profileId,
      prescribedDate,
      hospitalName,
      pharmacyName,
      totalDays,
      medNames: medications.map((m) => m.name),
    });
  }, [
    createNewProfileName,
    existingPrescriptions,
    initialPrescription?.id,
    selectedProfileId,
    profileId,
    prescribedDate,
    hospitalName,
    pharmacyName,
    totalDays,
    medications,
  ]);

  useEffect(() => {
    if (!isAiWorking) {
      setAiElapsedSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setAiElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isAiWorking]);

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
    setLookingUpMedName(med.name.trim());
    setScanErrorMsg(null);
    setAiCompleteModal(null);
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
      const finalName = info.name || med.name;
      const avoidCount = Array.isArray(info.avoidConditions)
        ? info.avoidConditions.length
        : 0;
      setScanStatusMsg(`'${finalName}'의 효능 및 복약지도 정보를 자동으로 채웠습니다.`);
      setAiCompleteModal({
        kind: 'lookup',
        headline: 'AI 약품 정보 조회 완료!',
        subtext: `'${finalName}'의 복약지도 정보를 자동으로 채웠습니다.`,
        summaryLines: [
          info.category ? `분류: ${info.category}` : '',
          info.pillAppearance ? `외형: ${info.pillAppearance}` : '',
          avoidCount > 0 ? `피해야 할 조건: ${avoidCount}건 자동 반영` : '',
        ].filter(Boolean),
        medNames: [finalName],
      });
    } catch (err: unknown) {
      setScanErrorMsg(
        err instanceof Error ? err.message : 'AI 약품 조회 중 오류가 발생했습니다.'
      );
    } finally {
      setLookingUpMedId(null);
      setLookingUpMedName('');
    }
  };

  // 약봉투 / 처방전 사진 업로드 및 Gemini AI 판독
  const handleImageFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setScanErrorMsg(null);
    setAiCompleteModal(null);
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
      const fallbackDate = initialPrescription ? prescribedDate : getTodayDateString();
      const fallbackDays = initialPrescription ? totalDays : 7;
      const detectedDate =
        parsed.prescribedDate && /^\d{4}-\d{2}-\d{2}$/.test(parsed.prescribedDate)
          ? parsed.prescribedDate
          : fallbackDate;
      const rawDaysNum =
        typeof parsed.totalDays === 'number'
          ? parsed.totalDays
          : typeof parsed.totalDays === 'string'
          ? Number((parsed.totalDays.match(/(\d+)/) || [])[1])
          : NaN;
      const isDaysDetected =
        Boolean(parsed.totalDaysDetected) ||
        (Number.isFinite(rawDaysNum) && rawDaysNum >= 1 && rawDaysNum <= 365);
      const detectedDays =
        Number.isFinite(rawDaysNum) && rawDaysNum >= 1 && rawDaysNum <= 365
          ? Math.round(rawDaysNum)
          : fallbackDays;

      // 처방전 환자 이름 감지 및 프로필 자동 매칭 / 신규 생성 제안
      const rawPatientName =
        typeof parsed.patientName === 'string'
          ? parsed.patientName.replace(/(님|환자)$/g, '').trim()
          : '';
      let profileRoutingNote = '';
      let resolvedProfileId = initialPrescription
        ? selectedProfileId || profileId
        : profileId;
      let willCreateNewProfile = false;

      if (!initialPrescription) {
        if (rawPatientName) {
          setDetectedPatientName(rawPatientName);
          const normalized = rawPatientName.replace(/\s+/g, '');
          const matchedProfile = profiles.find((p) => {
            const pNorm = p.name.replace(/\s+/g, '');
            return pNorm === normalized || pNorm.includes(normalized);
          });

          if (matchedProfile) {
            resolvedProfileId = matchedProfile.id;
            setSelectedProfileId(matchedProfile.id);
            setCreateNewProfileName(null);
            profileRoutingNote = `환자명 '${rawPatientName}' → 기존 프로필 '${matchedProfile.name}'로 지정됨`;
          } else {
            willCreateNewProfile = true;
            setCreateNewProfileName(rawPatientName);
            profileRoutingNote = `환자명 '${rawPatientName}' → 저장 시 새 프로필 '${rawPatientName}' 자동 생성`;
          }
        } else {
          setDetectedPatientName('');
          setCreateNewProfileName(null);
          setSelectedProfileId(profileId);
        }
      }

      if (initialPrescription) {
        if (parsed.title) setTitle(parsed.title);
        if (parsed.hospitalName) setHospitalName(parsed.hospitalName);
        if (parsed.pharmacyName) setPharmacyName(parsed.pharmacyName);
        if (parsed.memo) setMemo(parsed.memo);
      } else {
        setTitle(parsed.title || '');
        setHospitalName(parsed.hospitalName || '');
        setPharmacyName(parsed.pharmacyName || '');
        setMemo(parsed.memo || '');
      }
      setPrescribedDate(detectedDate);
      setTotalDays(detectedDays);
      setNextVisitDate(addDaysToDateString(detectedDate, detectedDays));

      let extractedMedNames: string[] = [];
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
        extractedMedNames = mappedMeds.map((m) => m.name);
      }

      const scannedDuplicate = willCreateNewProfile
        ? null
        : findDuplicatePrescription(existingPrescriptions, {
            editingId: initialPrescription?.id,
            profileId: resolvedProfileId,
            prescribedDate: detectedDate,
            hospitalName: parsed.hospitalName || hospitalName,
            pharmacyName: parsed.pharmacyName || pharmacyName,
            totalDays: detectedDays,
            medNames: extractedMedNames,
          });

      if (scannedDuplicate) {
        setScanStatusMsg(null);
        setScanErrorMsg(
          `이미 동일한 처방('${scannedDuplicate.title}', 처방일 ${scannedDuplicate.prescribedDate})이 등록되어 있어 중복 저장할 수 없습니다.`
        );
        setAiCompleteModal({
          kind: 'duplicate',
          headline: '이미 등록된 동일한 처방전입니다',
          subtext:
            '같은 프로필에 동일한 날짜·병원(또는 동일 약품) 처방이 이미 있어 중복 저장이 차단되었습니다.',
          summaryLines: [
            `기존 처방명: ${scannedDuplicate.title}`,
            scannedDuplicate.hospitalName
              ? `기존 처방 병원: ${scannedDuplicate.hospitalName}`
              : '',
            `기존 처방일: ${scannedDuplicate.prescribedDate} (${scannedDuplicate.totalDays}일분)`,
          ].filter(Boolean),
          medNames: extractedMedNames,
        });
      } else {
        setScanStatusMsg(
          isDaysDetected
            ? `AI 분석 완료! 약품 ${extractedMedNames.length}종 · ${detectedDays}일분 처방 일정을 자동으로 채웠습니다. 내용을 확인 후 저장하세요.`
            : `AI 분석 완료! 약품 ${extractedMedNames.length}종을 인식했습니다. 이미지에서 투약일수(몇 일분)가 확인되지 않아 기본 ${detectedDays}일로 설정되었으니 확인해 주세요.`
        );
        setAiCompleteModal({
          kind: 'scan',
          headline: '처방전 AI 읽기가 완료되었습니다!',
          subtext:
            '인식된 내용을 아래 입력란에 자동으로 채워두었습니다. 약품명·투약일수·복용 대상 프로필을 확인한 뒤 [처방 저장]을 눌러주세요.',
          summaryLines: [
            profileRoutingNote,
            parsed.hospitalName ? `처방 병원: ${parsed.hospitalName}` : '',
            parsed.pharmacyName ? `조제 약국: ${parsed.pharmacyName}` : '',
            isDaysDetected
              ? `처방일 · 투약일수: ${detectedDate} (${detectedDays}일분 인식)`
              : `처방일 · 투약일수: ${detectedDate} (${detectedDays}일 기본값 · 일수 확인 필요)`,
          ].filter(Boolean),
          medNames: extractedMedNames,
        });
      }
    } catch (err: unknown) {
      setScanErrorMsg(
        err instanceof Error
          ? err.message
          : '이미지 분석 중 오류가 발생했습니다. 직접 입력하거나 다시 시도해 주세요.'
      );
      setScanStatusMsg(null);
    } finally {
      setIsScanningImage(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    if (duplicatePrescription) {
      setScanErrorMsg(
        `이미 동일한 처방('${duplicatePrescription.title}', 처방일 ${duplicatePrescription.prescribedDate})이 등록되어 있어 저장할 수 없습니다.`
      );
      setAiCompleteModal({
        kind: 'duplicate',
        headline: '중복 처방은 저장할 수 없습니다',
        subtext:
          '이미 등록된 동일한 처방전이 존재합니다. 수정이 필요하면 기존 처방 카드의 [수정] 버튼을 이용해 주세요.',
        summaryLines: [
          `기존 처방명: ${duplicatePrescription.title}`,
          duplicatePrescription.hospitalName
            ? `기존 처방 병원: ${duplicatePrescription.hospitalName}`
            : '',
          `기존 처방일: ${duplicatePrescription.prescribedDate} (${duplicatePrescription.totalDays}일분)`,
        ].filter(Boolean),
        medNames: [],
      });
      return;
    }

    const validMeds = medications.filter((m) => m.name.trim().length > 0);
    if (validMeds.length === 0) {
      setScanErrorMsg('최소 1개 이상의 약품명을 입력해 주세요.');
      return;
    }

    setIsSaving(true);
    try {
      let targetProfileId = selectedProfileId || profileId;

      if (createNewProfileName && createNewProfileName.trim()) {
        const usedColors = new Set(profiles.map((p) => p.color));
        const nextColor =
          AUTO_PROFILE_COLORS.find((c) => !usedColors.has(c)) ||
          AUTO_PROFILE_COLORS[profiles.length % AUTO_PROFILE_COLORS.length];

        const created = await onCreateProfile(
          createNewProfileName.trim(),
          '가족',
          nextColor
        );
        if (!created) {
          setScanErrorMsg(
            `'${createNewProfileName.trim()}' 새 프로필 생성에 실패했습니다. 다시 시도해 주세요.`
          );
          return;
        }
        targetProfileId = created.id;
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
        profileId: targetProfileId,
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

      await onSave(saved);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-xs sm:items-center sm:p-6">
      <div className="relative flex h-[94dvh] sm:h-auto sm:max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-emerald-100 bg-white text-slate-900 shadow-2xl">
        {/* 상단 고정 헤더 */}
        <div className="shrink-0 border-b border-slate-100 bg-gradient-to-r from-emerald-50/70 via-white to-sky-50/60 px-4 pt-3 pb-3.5 sm:px-6 sm:py-4">
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-slate-300/70 sm:hidden" />
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">
                {initialPrescription ? '처방 수정' : '새 처방 등록'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                사진 스캔 또는 약 이름 입력으로 빠르게 등록하세요
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {!initialPrescription && (
                <button
                  type="button"
                  disabled={isAiWorking || isSaving}
                  onClick={resetFormToEmpty}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
                >
                  비우기
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-full bg-slate-100 p-2 text-slate-500 hover:bg-slate-200 hover:text-slate-900 shrink-0"
                aria-label="닫기"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        {/* 본문 폼 영역 (스크롤 영역 + 하단 고정 액션 바) */}
        <form
          onSubmit={handleSubmit}
          autoComplete="off"
          className="flex flex-1 flex-col min-h-0"
        >
          <div className="flex-1 overflow-y-auto bg-slate-50/50 p-4 sm:p-6 space-y-5">
          {/* AI 약봉투/처방전 사진 스캔 배너 */}
          <div
            className={`rounded-2xl border p-3.5 sm:p-4 transition ${
              initialMode === 'scan'
                ? 'border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50/70'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="rounded-xl bg-emerald-100 p-2.5 text-emerald-700 border border-emerald-200 shrink-0">
                  <Camera className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                    AI 약봉투 · 처방전 스캔
                    <span className="rounded-full bg-emerald-100 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      Gemini Vision
                    </span>
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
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
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-500/20 hover:from-emerald-600 hover:to-teal-600 disabled:opacity-50 transition"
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
              <div className="mt-3 flex items-center gap-3 rounded-xl bg-white p-2.5 border border-emerald-100 shadow-2xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewImage}
                  alt="업로드된 처방전/약봉투 미리보기"
                  className="h-14 w-14 rounded-lg object-cover border border-slate-200"
                />
                <div className="text-xs text-slate-600 flex-1">
                  {isScanningImage
                    ? '사진에서 처방 정보와 의약품 목록을 추출하고 있습니다...'
                    : '스캔된 이미지가 적용되었습니다. 아래 입력란에서 상세 내용을 확인·수정할 수 있습니다.'}
                </div>
              </div>
            )}

            {scanStatusMsg && (
              <div className="mt-3 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs text-emerald-800 flex items-center gap-2">
                <Sparkles className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{scanStatusMsg}</span>
              </div>
            )}

            {scanErrorMsg && (
              <div className="mt-3 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs text-rose-700">
                {scanErrorMsg}
              </div>
            )}
          </div>

          {/* 1. 처방 기본 정보 및 날짜 (언제 처방받았고 언제 다시 가야 하는지) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4 shadow-2xs">
            <h3 className="text-sm font-bold text-emerald-700">
              1. 처방 기본 정보 및 재처방(병원 방문) 일정
            </h3>

            {/* 복약 대상 프로필 선택 (처방전 환자명 자동 인식 연동) */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Users className="h-3.5 w-3.5 text-emerald-600" />
                  복약 대상 프로필
                </span>
                {detectedPatientName && (
                  <span className="rounded-full bg-violet-100 border border-violet-200 px-2.5 py-0.5 text-[11px] font-bold text-violet-700">
                    처방전 환자명: {detectedPatientName}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {profiles.map((prof) => {
                  const isChosen =
                    !createNewProfileName && selectedProfileId === prof.id;
                  return (
                    <button
                      key={prof.id}
                      type="button"
                      onClick={() => {
                        setSelectedProfileId(prof.id);
                        setCreateNewProfileName(null);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        isChosen
                          ? 'border-emerald-500 bg-emerald-500 text-white shadow-xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {isChosen && <Check className="h-3 w-3" />}
                      <span>{prof.name}</span>
                    </button>
                  );
                })}

                {detectedPatientName &&
                  !profiles.some(
                    (p) =>
                      p.name.replace(/\s+/g, '') ===
                        detectedPatientName.replace(/\s+/g, '') ||
                      p.name
                        .replace(/\s+/g, '')
                        .includes(detectedPatientName.replace(/\s+/g, ''))
                  ) && (
                    <button
                      type="button"
                      onClick={() =>
                        setCreateNewProfileName(detectedPatientName)
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        createNewProfileName
                          ? 'border-violet-500 bg-violet-600 text-white shadow-xs'
                          : 'border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100'
                      }`}
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>새 프로필 &apos;{detectedPatientName}&apos; 생성</span>
                    </button>
                  )}
              </div>

              {createNewProfileName !== null && (
                <div className="rounded-xl border border-violet-200 bg-violet-50/70 p-2.5 space-y-1.5">
                  <div className="text-[11px] font-semibold text-violet-800">
                    저장 시 아래 이름으로 새 프로필을 만들고 이 처방을 따로 관리합니다:
                  </div>
                  <input
                    type="text"
                    value={createNewProfileName}
                    onChange={(e) => setCreateNewProfileName(e.target.value)}
                    placeholder="새 프로필 이름"
                    className="w-full rounded-lg border border-violet-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-violet-500 focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  처방 별칭 (비워두면 자동 생성)
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="예: 내과 혈압약 정기처방, 감기약"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  처방 병원명
                </label>
                <input
                  type="text"
                  value={hospitalName}
                  onChange={(e) => setHospitalName(e.target.value)}
                  placeholder="예: 서울튼튼내과의원"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  조제 약국명
                </label>
                <input
                  type="text"
                  value={pharmacyName}
                  onChange={(e) => setPharmacyName(e.target.value)}
                  placeholder="예: 온누리약국"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  처방받은 날짜 (처방일)
                </label>
                <input
                  type="date"
                  required
                  value={prescribedDate}
                  onChange={(e) => handlePrescribedDateChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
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
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                  <span className="text-xs text-slate-500 shrink-0">일분</span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {[3, 5, 7, 14, 30, 60, 90].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleTotalDaysChange(d)}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                        totalDays === d
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {d}일
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-emerald-700">
                    재처방(병원 방문) 예정일
                  </label>
                  <label className="inline-flex items-center gap-1 text-[11px] text-slate-500 cursor-pointer">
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
                      className="rounded border-slate-300 accent-emerald-600"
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
                  className="w-full rounded-xl border border-emerald-200 bg-emerald-50/50 px-3.5 py-2 text-sm font-semibold text-emerald-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  방문 임박 경고 기준
                </label>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-slate-500 shrink-0">방문</span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={alertLeadDays}
                    onChange={(e) => setAlertLeadDays(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none"
                  />
                  <span className="text-xs text-slate-500 shrink-0">일 전부터 알림</span>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                전체 복약 메모 (선택)
              </label>
              <input
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="예: 다음 외래 방문 시 채혈 검사 있음 (금식 필요)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* 2. 처방된 약 목록 및 복용 시간/효능 */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-sky-700">
                  2. 처방된 약 목록 및 복용 방법 ({medications.length}종)
                </h3>
                <p className="text-xs text-slate-500">
                  약 이름만 입력하고 <strong className="text-emerald-700">[AI 약효 자동채우기]</strong>를 누르면 효능과 주의사항이 자동으로 입력됩니다.
                </p>
              </div>
              <button
                type="button"
                onClick={addMedicationRow}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2 text-xs font-bold text-sky-700 hover:bg-sky-100 transition"
              >
                <Plus className="h-4 w-4" />
                약품 추가
              </button>
            </div>

            <div className="space-y-4">
              {medications.map((med, idx) => (
                <div
                  key={med.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                      약품 #{idx + 1}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={lookingUpMedId === med.id}
                        onClick={() => handleLookupMedicationByAI(med)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 transition"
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
                          className="rounded-lg bg-rose-50 border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-100 transition"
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
                      <label className="block text-xs font-medium text-slate-600 mb-1">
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
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        약물 분류 / 핵심 효능
                      </label>
                      <input
                        type="text"
                        value={med.category}
                        onChange={(e) =>
                          handleMedicationChange(med.id, 'category', e.target.value)
                        }
                        placeholder="예: 해열진통제, 혈압강하제, 위장약"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        1회 복용량
                      </label>
                      <input
                        type="text"
                        value={med.dosage}
                        onChange={(e) =>
                          handleMedicationChange(med.id, 'dosage', e.target.value)
                        }
                        placeholder="예: 1정, 1포, 5ml"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* 언제 먹어야 하는지 (복용 시간대 + 식전/식후) */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1.5">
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
                              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                                selected
                                  ? meta.badgeClass
                                  : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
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
                      <label className="block text-xs font-medium text-slate-600 mb-1.5">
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
                              className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                                selected
                                  ? meta.badgeClass
                                  : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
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
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        상세 효능·효과 (무슨 약인가요?)
                      </label>
                      <textarea
                        rows={2}
                        value={med.description}
                        onChange={(e) =>
                          handleMedicationChange(med.id, 'description', e.target.value)
                        }
                        placeholder="이 약의 역할과 효능을 적어두세요 (AI 자동채우기 가능)"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        복용 주의사항 / 부작용
                      </label>
                      <textarea
                        rows={2}
                        value={med.precautions}
                        onChange={(e) =>
                          handleMedicationChange(med.id, 'precautions', e.target.value)
                        }
                        placeholder="졸음 주의, 속쓰림 시 식직후 복용 등"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* 약 모양 · 색상 · 식별 각인 */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-3">
                    <div className="flex items-center gap-3">
                      <PillVisual
                        shape={med.pillShape || 'round'}
                        color={med.pillColor || 'white'}
                        imprint={med.pillImprint}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-800">
                          약 모양 · 색상 구분
                        </div>
                        <div className="text-[11px] text-slate-500">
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
                        className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:outline-none"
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
                                ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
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
                                ? 'ring-2 ring-emerald-500 ring-offset-2 ring-offset-white scale-110'
                                : 'opacity-80 hover:opacity-100'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* 효능 저해 · 피해야 할 조건 */}
                  <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3 space-y-2.5">
                    <div className="text-xs font-bold text-rose-700">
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
                                ? 'border-rose-400 bg-rose-100 text-rose-800'
                                : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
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
                              className="flex items-start justify-between gap-2 rounded-lg border border-rose-200/70 bg-white px-2.5 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="font-bold text-slate-900">
                                  {catMeta.emoji} {cond.label}
                                </span>
                                {cond.reason && (
                                  <p className="mt-0.5 text-[11px] text-slate-600">
                                    {cond.reason}
                                  </p>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => removeAvoidCondition(med.id, cIdx)}
                                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 shrink-0"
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
                        className="sm:col-span-3 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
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
                        className="sm:col-span-4 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:outline-none"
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
                        className="sm:col-span-3 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => addCustomAvoidCondition(med.id)}
                        className="sm:col-span-2 rounded-lg bg-white border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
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
          {duplicatePrescription && (
            <div className="shrink-0 flex items-center gap-2 border-t border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 sm:px-6">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
              <span className="truncate">
                중복 처방 감지: 이미 등록된{' '}
                <strong className="text-rose-900">
                  {duplicatePrescription.title}
                </strong>{' '}
                ({duplicatePrescription.prescribedDate})과 동일해 저장할 수
                없습니다.
              </span>
            </div>
          )}
          <div className="shrink-0 grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2.5 border-t border-slate-100 bg-white px-4 py-3.5 pb-safe sm:px-6">
            <button
              type="button"
              disabled={isAiWorking || isSaving}
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-slate-100 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={isAiWorking || isSaving || Boolean(duplicatePrescription)}
              className={`rounded-xl px-6 py-2.5 text-sm font-bold text-white shadow-md transition disabled:opacity-50 ${
                duplicatePrescription
                  ? 'bg-rose-400 shadow-none cursor-not-allowed'
                  : 'bg-gradient-to-r from-emerald-500 to-teal-500 shadow-emerald-500/20 hover:from-emerald-600 hover:to-teal-600'
              }`}
            >
              {isSaving
                ? '저장 중...'
                : duplicatePrescription
                ? '중복 처방 (저장 불가)'
                : createNewProfileName
                ? `'${createNewProfileName}' 프로필로 저장`
                : initialPrescription
                ? '수정 저장'
                : '처방 저장'}
            </button>
          </div>
        </form>

        {/* AI 분석 진행 중 로딩 오버레이 */}
        {isAiWorking && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/85 backdrop-blur-sm p-6">
            <div className="w-full max-w-sm rounded-3xl border border-emerald-200 bg-white p-6 text-center shadow-2xl shadow-emerald-900/10 space-y-4">
              <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
                <div className="absolute inset-0 rounded-full border-4 border-emerald-100" />
                <div className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-t-emerald-500" />
                <Sparkles className="h-7 w-7 text-emerald-500 animate-pulse" />
              </div>

              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-0.5 text-[11px] font-bold text-emerald-700">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>AI 분석 중 · {aiElapsedSec}초 경과</span>
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  {isScanningImage
                    ? '약봉투 · 병원 처방전을 읽고 있습니다'
                    : `'${lookingUpMedName || '약품'}' 정보를 조회하고 있습니다`}
                </h3>
                <p className="text-xs leading-relaxed text-slate-600">
                  {isScanningImage
                    ? aiElapsedSec < 3
                      ? '사진 속 병원명, 처방일, 투약일수를 판독하고 있습니다...'
                      : aiElapsedSec < 7
                      ? '처방된 약품 목록과 복용 시간(식전·식후)을 추출하고 있습니다...'
                      : '각 약의 효능, 모양·색상, 피해야 할 조건을 정리하고 있습니다...'
                    : '약물 분류, 효능, 알약 모양·색상, 피해야 할 조건을 분석 중입니다...'}
                </p>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-emerald-100">
                <div className="h-full w-2/3 animate-pulse rounded-full bg-gradient-to-r from-emerald-400 via-teal-400 to-sky-400" />
              </div>

              <p className="text-[11px] text-slate-500">
                잠시만 기다려 주세요. 완료되면 팝업으로 안내해 드립니다.
              </p>
            </div>
          </div>
        )}

        {/* AI 분석 완료 / 중복 차단 팝업 */}
        {aiCompleteModal && !isAiWorking && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-5">
            <div
              className={`w-full max-w-sm rounded-3xl border bg-white p-5 text-slate-900 shadow-2xl space-y-4 ${
                aiCompleteModal.kind === 'duplicate'
                  ? 'border-rose-200'
                  : 'border-emerald-200'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${
                    aiCompleteModal.kind === 'duplicate'
                      ? 'bg-rose-50 border-rose-200 text-rose-600'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-600'
                  }`}
                >
                  {aiCompleteModal.kind === 'duplicate' ? (
                    <AlertTriangle className="h-6 w-6" />
                  ) : (
                    <CheckCircle2 className="h-6 w-6" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900">
                    {aiCompleteModal.headline}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {aiCompleteModal.subtext}
                  </p>
                </div>
              </div>

              {(aiCompleteModal.summaryLines.length > 0 ||
                aiCompleteModal.medNames.length > 0) && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                  {aiCompleteModal.summaryLines.map((line, i) => (
                    <div key={i} className="text-xs text-slate-700">
                      • {line}
                    </div>
                  ))}
                  {aiCompleteModal.medNames.length > 0 && (
                    <div className="pt-1">
                      <div className="text-[11px] font-bold text-emerald-700 mb-1.5">
                        인식된 약품 ({aiCompleteModal.medNames.length}종)
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {aiCompleteModal.medNames.map((name, idx) => (
                          <span
                            key={`${name}-${idx}`}
                            className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800"
                          >
                            {name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {aiCompleteModal.kind === 'duplicate' ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAiCompleteModal(null)}
                    className="rounded-xl bg-slate-100 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    내용만 확인
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAiCompleteModal(null);
                      onClose();
                    }}
                    className="rounded-xl bg-rose-600 py-3 text-xs font-bold text-white hover:bg-rose-500"
                  >
                    등록 창 닫기
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setAiCompleteModal(null)}
                  className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 py-3 text-sm font-bold text-white shadow-md shadow-emerald-500/20 hover:from-emerald-600 hover:to-teal-600 transition"
                >
                  확인하고 내용 검토하기
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

