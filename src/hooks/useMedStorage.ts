'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  AlarmSettings,
  AvoidCondition,
  DEFAULT_ALARM_SETTINGS,
  IntakeChecklistMap,
  IntakeTiming,
  MAX_ALARM_SLOTS,
  MealRelation,
  MedGuideStoreData,
  MedicationItem,
  PillColor,
  PillShape,
  Prescription,
  Profile,
} from '@/types/medication';
import type { Json } from '@/types/database';
import { createInitialSampleData } from '@/lib/sampleData';
import { addDaysToDateString, getTodayDateString } from '@/lib/dateCalc';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';

const LEGACY_STORAGE_KEY = 'med_guide_store_v1';
const ACTIVE_PROFILE_KEY = 'med_guide_active_profile_v1';
const LOCAL_MIGRATION_DISMISSED_KEY = 'med_guide_local_migration_dismissed_v1';
export const ALL_PROFILES_ID = '__all__';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value?: string | null): value is string {
  return Boolean(value && UUID_REGEX.test(value));
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const VALID_PILL_SHAPES: PillShape[] = [
  'round',
  'oval',
  'capsule',
  'oblong',
  'powder',
  'liquid',
  'patch',
  'other',
];

const VALID_PILL_COLORS: PillColor[] = [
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

function sanitizePillShape(value?: string | null): PillShape {
  return VALID_PILL_SHAPES.includes(value as PillShape)
    ? (value as PillShape)
    : 'round';
}

function sanitizePillColor(value?: string | null): PillColor {
  return VALID_PILL_COLORS.includes(value as PillColor)
    ? (value as PillColor)
    : 'white';
}

function sanitizeAvoidConditions(value: unknown): AvoidCondition[] {
  if (!Array.isArray(value)) return [];
  const validCategories = ['alcohol', 'smoking', 'food', 'activity', 'medical'];
  return value
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item && typeof item === 'object')
    )
    .map((item) => ({
      category: validCategories.includes(String(item.category))
        ? (String(item.category) as AvoidCondition['category'])
        : 'food',
      label: String(item.label || '').trim(),
      reason: String(item.reason || '').trim(),
    }))
    .filter((item) => item.label.length > 0);
}

function readLegacyLocalData(): MedGuideStoreData | null {
  try {
    const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MedGuideStoreData;
    if (
      parsed &&
      Array.isArray(parsed.profiles) &&
      Array.isArray(parsed.prescriptions)
    ) {
      // 기본 샘플 데이터(rx-sample-*)만 들어 있는 경우는 이관 대상에서 제외
      const realPrescriptions = parsed.prescriptions.filter(
        (rx) => rx && typeof rx.id === 'string' && !rx.id.startsWith('rx-sample-')
      );
      if (realPrescriptions.length > 0) {
        return {
          ...parsed,
          prescriptions: realPrescriptions,
        };
      }
    }
  } catch {
    // ignore malformed local data
  }
  return null;
}

export function useMedStorage() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [store, setStore] = useState<MedGuideStoreData | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [hasLegacyLocalData, setHasLegacyLocalData] = useState(false);
  const [alarmSettings, setAlarmSettings] = useState<AlarmSettings>(
    DEFAULT_ALARM_SETTINGS
  );
  const [pushDeviceCount, setPushDeviceCount] = useState<number>(0);
  const loadedUserIdRef = useRef<string | null>(null);

  const fetchUserData = useCallback(async (userId: string) => {
    const supabase = createClient();
    setSyncError(null);

    const [
      profilesRes,
      prescriptionsRes,
      medicationsRes,
      logsRes,
      alarmRes,
      pushSubRes,
    ] = await Promise.all([
      supabase
        .from('profiles')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: true }),
      supabase
        .from('prescriptions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('medications')
        .select('*')
        .eq('user_id', userId)
        .order('sort_order', { ascending: true }),
      supabase.from('intake_logs').select('*').eq('user_id', userId),
      supabase
        .from('alarm_settings')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('push_subscriptions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId),
    ]);

    if (profilesRes.error) throw profilesRes.error;
    if (prescriptionsRes.error) throw prescriptionsRes.error;
    if (medicationsRes.error) throw medicationsRes.error;
    if (logsRes.error) throw logsRes.error;

    if (!alarmRes.error && alarmRes.data) {
      const cleanedDays = Array.from(
        new Set(
          (alarmRes.data.days_before ?? [7, 3, 1])
            .map((d) => Math.round(Number(d)))
            .filter((d) => Number.isFinite(d) && d >= 0 && d <= 90)
        )
      )
        .sort((a, b) => b - a)
        .slice(0, MAX_ALARM_SLOTS);
      setAlarmSettings({
        enabled: Boolean(alarmRes.data.enabled),
        notifyHour: Number.isInteger(alarmRes.data.notify_hour)
          ? alarmRes.data.notify_hour
          : 9,
        notifyMinute: Number.isInteger(alarmRes.data.notify_minute)
          ? alarmRes.data.notify_minute
          : 0,
        daysBefore: cleanedDays.length > 0 ? cleanedDays : [7, 3, 1],
      });
    } else {
      setAlarmSettings(DEFAULT_ALARM_SETTINGS);
    }

    setPushDeviceCount(!pushSubRes.error ? pushSubRes.count ?? 0 : 0);

    let profileRows = profilesRes.data ?? [];

    // 신규 계정에 프로필이 없으면 가입 시 입력한 실명(또는 기본 '본인')으로 첫 프로필 자동 생성
    if (profileRows.length === 0) {
      let initialName = '본인';
      try {
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();
        const metaName =
          typeof authUser?.user_metadata?.full_name === 'string'
            ? authUser.user_metadata.full_name.trim()
            : typeof authUser?.user_metadata?.name === 'string'
            ? authUser.user_metadata.name.trim()
            : '';
        if (metaName) initialName = metaName;
      } catch {
        // fallback to '본인'
      }

      const { data: created, error: createErr } = await supabase
        .from('profiles')
        .insert({
          user_id: userId,
          name: initialName,
          relation: '본인',
          color: 'emerald',
          is_main: true,
        })
        .select('*')
        .single();
      if (createErr) throw createErr;
      profileRows = [created];
    }

    const profiles: Profile[] = profileRows.map((p) => ({
      id: p.id,
      name: p.name,
      relation: p.relation,
      color: p.color,
      isMain: Boolean(p.is_main),
      birthYear: p.birth_year ?? undefined,
      note: p.note ?? undefined,
    }));

    const medsByRxId = new Map<string, MedicationItem[]>();
    for (const m of medicationsRes.data ?? []) {
      const list = medsByRxId.get(m.prescription_id) ?? [];
      list.push({
        id: m.id,
        name: m.name,
        category: m.category,
        dosage: m.dosage,
        timings: (m.timings as IntakeTiming[]) || ['morning'],
        mealRelation: (m.meal_relation as MealRelation) || 'after_30m',
        description: m.description,
        precautions: m.precautions,
        pillAppearance: m.pill_appearance ?? undefined,
        pillShape: sanitizePillShape(m.pill_shape),
        pillColor: sanitizePillColor(m.pill_color),
        pillImprint: m.pill_imprint ?? undefined,
        avoidConditions: sanitizeAvoidConditions(m.avoid_conditions),
        isHidden: Boolean(m.is_hidden),
      });
      medsByRxId.set(m.prescription_id, list);
    }

    const prescriptions: Prescription[] = (prescriptionsRes.data ?? []).map(
      (rx) => ({
        id: rx.id,
        profileId: rx.profile_id,
        title: rx.title,
        hospitalName: rx.hospital_name,
        pharmacyName: rx.pharmacy_name,
        prescribedDate: rx.prescribed_date,
        totalDays: rx.total_days,
        nextVisitDate: rx.next_visit_date ?? undefined,
        alertLeadDays: rx.alert_lead_days,
        status: rx.status === 'completed' ? 'completed' : 'active',
        isHidden: Boolean(rx.is_hidden),
        memo: rx.memo ?? undefined,
        medications: medsByRxId.get(rx.id) ?? [],
        createdAt: rx.created_at,
      })
    );

    const intakeChecklist: IntakeChecklistMap = {};
    for (const log of logsRes.data ?? []) {
      const key = `${log.intake_date}__${log.prescription_id}__${log.medication_id}__${log.timing}`;
      intakeChecklist[key] = true;
    }

    let preferredProfileId =
      profiles.length > 1 ? ALL_PROFILES_ID : profiles[0].id;
    try {
      const savedActive = window.localStorage.getItem(ACTIVE_PROFILE_KEY);
      if (savedActive === ALL_PROFILES_ID && profiles.length > 1) {
        preferredProfileId = ALL_PROFILES_ID;
      } else if (savedActive && profiles.some((p) => p.id === savedActive)) {
        preferredProfileId = savedActive;
      }
    } catch {
      // ignore storage errors
    }

    setStore({
      profiles,
      activeProfileId: preferredProfileId,
      prescriptions,
      intakeChecklist,
    });
    setIsLoaded(true);

    // 기존 localStorage 실제 사용자 데이터 존재 여부 확인 (계정에 처방이 아직 없을 때만 안내)
    try {
      const dismissed =
        window.localStorage.getItem(LOCAL_MIGRATION_DISMISSED_KEY) === 'true';
      setHasLegacyLocalData(
        !dismissed &&
          prescriptions.length === 0 &&
          Boolean(readLegacyLocalData())
      );
    } catch {
      setHasLegacyLocalData(false);
    }
  }, []);

  // 인증 상태 구독 및 초기 데이터 로드
  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setSyncError('Supabase 환경변수가 설정되지 않았습니다.');
      setAuthReady(true);
      setIsLoaded(true);
      return;
    }

    let active = true;
    const supabase = createClient();

    const init = async () => {
      try {
        const {
          data: { user: currentUser },
        } = await supabase.auth.getUser();
        if (!active) return;

        setUser(currentUser);
        setAuthReady(true);

        if (currentUser) {
          if (loadedUserIdRef.current !== currentUser.id) {
            loadedUserIdRef.current = currentUser.id;
            await fetchUserData(currentUser.id);
          }
        } else {
          loadedUserIdRef.current = null;
          setStore(null);
          setIsLoaded(true);
        }
      } catch (err: unknown) {
        if (!active) return;
        loadedUserIdRef.current = null;
        setSyncError(
          err instanceof Error
            ? err.message
            : '데이터를 불러오는 중 오류가 발생했습니다.'
        );
        setAuthReady(true);
        setIsLoaded(true);
      }
    };

    init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const nextUser = session?.user ?? null;
      setAuthReady(true);

      if (nextUser) {
        setUser((prev) =>
          prev?.id === nextUser.id && prev?.email === nextUser.email
            ? prev
            : nextUser
        );

        // 같은 사용자가 이미 로드된 상태(탭 전환·창 포커스 복귀·토큰 갱신 등)에서는
        // 화면을 리셋하거나 열려 있는 스캔/입력 모달을 언마운트하지 않음
        if (loadedUserIdRef.current === nextUser.id) {
          return;
        }

        loadedUserIdRef.current = nextUser.id;
        setIsLoaded(false);
        fetchUserData(nextUser.id).catch((err: unknown) => {
          if (!active) return;
          loadedUserIdRef.current = null;
          setSyncError(
            err instanceof Error
              ? err.message
              : '데이터 동기화 중 오류가 발생했습니다.'
          );
          setIsLoaded(true);
        });
      } else {
        loadedUserIdRef.current = null;
        setUser(null);
        setStore(null);
        setIsLoaded(true);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [fetchUserData]);

  const setActiveProfile = useCallback(
    (profileId: string) => {
      setStore((prev) => (prev ? { ...prev, activeProfileId: profileId } : prev));
      try {
        window.localStorage.setItem(ACTIVE_PROFILE_KEY, profileId);
      } catch {
        // ignore storage errors
      }
    },
    []
  );

  const addProfile = useCallback(
    async (
      name: string,
      relation: string,
      color: string,
      note?: string
    ): Promise<Profile | null> => {
      if (!user) return null;
      setIsSyncing(true);
      setSyncError(null);
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from('profiles')
          .insert({
            user_id: user.id,
            name: name.trim(),
            relation: relation.trim() || '가족',
            color: color || 'emerald',
            note: note?.trim() || null,
          })
          .select('*')
          .single();

        if (error) throw error;

        const created: Profile = {
          id: data.id,
          name: data.name,
          relation: data.relation,
          color: data.color,
          isMain: Boolean(data.is_main),
          birthYear: data.birth_year ?? undefined,
          note: data.note ?? undefined,
        };

        setStore((prev) =>
          prev
            ? {
                ...prev,
                profiles: [...prev.profiles, created],
                activeProfileId: created.id,
              }
            : prev
        );
        try {
          window.localStorage.setItem(ACTIVE_PROFILE_KEY, created.id);
        } catch {
          // ignore
        }
        return created;
      } catch (err: unknown) {
        setSyncError(
          err instanceof Error ? err.message : '프로필 추가에 실패했습니다.'
        );
        return null;
      } finally {
        setIsSyncing(false);
      }
    },
    [user]
  );

  const updateProfile = useCallback(
    async (
      profileId: string,
      updates: { name: string; relation: string; color: string }
    ): Promise<boolean> => {
      if (!user) return false;
      const trimmedName = updates.name.trim();
      if (!trimmedName) return false;

      setIsSyncing(true);
      setSyncError(null);
      try {
        const supabase = createClient();
        const { error } = await supabase
          .from('profiles')
          .update({
            name: trimmedName,
            relation: updates.relation.trim() || '가족',
            color: updates.color || 'emerald',
          })
          .eq('id', profileId)
          .eq('user_id', user.id);

        if (error) throw error;

        setStore((prev) =>
          prev
            ? {
                ...prev,
                profiles: prev.profiles.map((p) =>
                  p.id === profileId
                    ? {
                        ...p,
                        name: trimmedName,
                        relation: updates.relation.trim() || '가족',
                        color: updates.color || 'emerald',
                      }
                    : p
                ),
              }
            : prev
        );
        return true;
      } catch (err: unknown) {
        setSyncError(
          err instanceof Error ? err.message : '프로필 수정에 실패했습니다.'
        );
        return false;
      } finally {
        setIsSyncing(false);
      }
    },
    [user]
  );

  const setMainProfile = useCallback(
    async (profileId: string): Promise<boolean> => {
      if (!user || !store) return false;
      const target = store.profiles.find((p) => p.id === profileId);
      if (!target) return false;
      if (target.isMain) return true;

      setIsSyncing(true);
      setSyncError(null);
      try {
        const supabase = createClient();
        // 부분 유니크 인덱스(계정당 Main 1명) 충돌 방지를 위해 기존 Main 먼저 해제
        const { error: clearErr } = await supabase
          .from('profiles')
          .update({ is_main: false })
          .eq('user_id', user.id)
          .eq('is_main', true);
        if (clearErr) throw clearErr;

        const { error: setErr } = await supabase
          .from('profiles')
          .update({ is_main: true })
          .eq('id', profileId)
          .eq('user_id', user.id);
        if (setErr) throw setErr;

        setStore((prev) =>
          prev
            ? {
                ...prev,
                profiles: prev.profiles.map((p) => ({
                  ...p,
                  isMain: p.id === profileId,
                })),
              }
            : prev
        );
        return true;
      } catch (err: unknown) {
        setSyncError(
          err instanceof Error
            ? err.message
            : 'Main 사용자 지정에 실패했습니다.'
        );
        await fetchUserData(user.id).catch(() => {});
        return false;
      } finally {
        setIsSyncing(false);
      }
    },
    [user, store, fetchUserData]
  );

  const deleteProfile = useCallback(
    async (profileId: string) => {
      if (!user || !store || store.profiles.length <= 1) return;
      const deletingMain = Boolean(
        store.profiles.find((p) => p.id === profileId)?.isMain
      );
      const nextMainCandidate = store.profiles.find((p) => p.id !== profileId);

      setIsSyncing(true);
      setSyncError(null);
      try {
        const supabase = createClient();
        const { error } = await supabase
          .from('profiles')
          .delete()
          .eq('id', profileId)
          .eq('user_id', user.id);

        if (error) throw error;

        if (deletingMain && nextMainCandidate) {
          await supabase
            .from('profiles')
            .update({ is_main: true })
            .eq('id', nextMainCandidate.id)
            .eq('user_id', user.id);
        }

        await fetchUserData(user.id);
      } catch (err: unknown) {
        setSyncError(
          err instanceof Error ? err.message : '프로필 삭제에 실패했습니다.'
        );
      } finally {
        setIsSyncing(false);
      }
    },
    [user, store, fetchUserData]
  );

  const upsertPrescription = useCallback(
    async (prescription: Prescription) => {
      if (!user || !store) return;
      setIsSyncing(true);
      setSyncError(null);
      try {
        const supabase = createClient();
        const existingRx = isUuid(prescription.id)
          ? store.prescriptions.find((rx) => rx.id === prescription.id)
          : undefined;

        const rxId = existingRx ? existingRx.id : generateUuid();

        const rxPayload = {
          id: rxId,
          user_id: user.id,
          profile_id: prescription.profileId,
          title: prescription.title,
          hospital_name: prescription.hospitalName,
          pharmacy_name: prescription.pharmacyName,
          prescribed_date: prescription.prescribedDate,
          total_days: prescription.totalDays,
          next_visit_date: prescription.nextVisitDate || null,
          alert_lead_days: prescription.alertLeadDays,
          status: prescription.status,
          is_hidden: Boolean(prescription.isHidden),
          memo: prescription.memo || null,
        };

        if (existingRx) {
          const { error: rxErr } = await supabase
            .from('prescriptions')
            .update(rxPayload)
            .eq('id', rxId)
            .eq('user_id', user.id);
          if (rxErr) throw rxErr;

          const existingMedIds = new Set(existingRx.medications.map((m) => m.id));
          const nextMedIds = new Set<string>();

          const medsToUpsert = prescription.medications.map((med, idx) => {
            const medId =
              isUuid(med.id) && existingMedIds.has(med.id)
                ? med.id
                : generateUuid();
            nextMedIds.add(medId);
            return {
              id: medId,
              user_id: user.id,
              prescription_id: rxId,
              name: med.name,
              category: med.category || '',
              dosage: med.dosage || '1정',
              timings: med.timings.length > 0 ? med.timings : ['morning'],
              meal_relation: med.mealRelation || 'after_30m',
              description: med.description || '',
              precautions: med.precautions || '',
              pill_appearance: med.pillAppearance || null,
              pill_shape: sanitizePillShape(med.pillShape),
              pill_color: sanitizePillColor(med.pillColor),
              pill_imprint: med.pillImprint?.trim() || null,
              avoid_conditions: sanitizeAvoidConditions(
                med.avoidConditions
              ) as unknown as Json,
              is_hidden: Boolean(med.isHidden),
              sort_order: idx,
            };
          });

          const removedMedIds = existingRx.medications
            .map((m) => m.id)
            .filter((id) => !nextMedIds.has(id));

          if (removedMedIds.length > 0) {
            const { error: delMedErr } = await supabase
              .from('medications')
              .delete()
              .in('id', removedMedIds)
              .eq('user_id', user.id);
            if (delMedErr) throw delMedErr;
          }

          if (medsToUpsert.length > 0) {
            const { error: medErr } = await supabase
              .from('medications')
              .upsert(medsToUpsert, { onConflict: 'id' });
            if (medErr) throw medErr;
          }
        } else {
          const { error: rxErr } = await supabase
            .from('prescriptions')
            .insert(rxPayload);
          if (rxErr) throw rxErr;

          if (prescription.medications.length > 0) {
            const medsToInsert = prescription.medications.map((med, idx) => ({
              id: generateUuid(),
              user_id: user.id,
              prescription_id: rxId,
              name: med.name,
              category: med.category || '',
              dosage: med.dosage || '1정',
              timings: med.timings.length > 0 ? med.timings : ['morning'],
              meal_relation: med.mealRelation || 'after_30m',
              description: med.description || '',
              precautions: med.precautions || '',
              pill_appearance: med.pillAppearance || null,
              pill_shape: sanitizePillShape(med.pillShape),
              pill_color: sanitizePillColor(med.pillColor),
              pill_imprint: med.pillImprint?.trim() || null,
              avoid_conditions: sanitizeAvoidConditions(
                med.avoidConditions
              ) as unknown as Json,
              is_hidden: Boolean(med.isHidden),
              sort_order: idx,
            }));

            const { error: medErr } = await supabase
              .from('medications')
              .insert(medsToInsert);
            if (medErr) throw medErr;
          }
        }

        await fetchUserData(user.id);
      } catch (err: unknown) {
        setSyncError(
          err instanceof Error ? err.message : '처방 저장에 실패했습니다.'
        );
      } finally {
        setIsSyncing(false);
      }
    },
    [user, store, fetchUserData]
  );

  const deletePrescription = useCallback(
    async (prescriptionId: string) => {
      if (!user) return;
      setIsSyncing(true);
      setSyncError(null);
      try {
        const supabase = createClient();
        const { error } = await supabase
          .from('prescriptions')
          .delete()
          .eq('id', prescriptionId)
          .eq('user_id', user.id);
        if (error) throw error;

        await fetchUserData(user.id);
      } catch (err: unknown) {
        setSyncError(
          err instanceof Error ? err.message : '처방 삭제에 실패했습니다.'
        );
      } finally {
        setIsSyncing(false);
      }
    },
    [user, fetchUserData]
  );

  const togglePrescriptionComplete = useCallback(
    async (prescriptionId: string) => {
      if (!user || !store) return;
      const target = store.prescriptions.find((rx) => rx.id === prescriptionId);
      if (!target) return;

      const nextStatus: 'active' | 'completed' =
        target.status === 'active' ? 'completed' : 'active';

      setIsSyncing(true);
      setSyncError(null);
      try {
        const supabase = createClient();
        const { error } = await supabase
          .from('prescriptions')
          .update({ status: nextStatus })
          .eq('id', prescriptionId)
          .eq('user_id', user.id);
        if (error) throw error;

        setStore((prev) =>
          prev
            ? {
                ...prev,
                prescriptions: prev.prescriptions.map((rx) =>
                  rx.id === prescriptionId ? { ...rx, status: nextStatus } : rx
                ),
              }
            : prev
        );
      } catch (err: unknown) {
        setSyncError(
          err instanceof Error ? err.message : '처방 상태 변경에 실패했습니다.'
        );
      } finally {
        setIsSyncing(false);
      }
    },
    [user, store]
  );

  const togglePrescriptionHidden = useCallback(
    async (prescriptionId: string) => {
      if (!user || !store) return;
      const target = store.prescriptions.find((rx) => rx.id === prescriptionId);
      if (!target) return;

      const nextHidden = !target.isHidden;
      setIsSyncing(true);
      setSyncError(null);
      try {
        const supabase = createClient();
        const { error } = await supabase
          .from('prescriptions')
          .update({ is_hidden: nextHidden })
          .eq('id', prescriptionId)
          .eq('user_id', user.id);
        if (error) throw error;

        setStore((prev) =>
          prev
            ? {
                ...prev,
                prescriptions: prev.prescriptions.map((rx) =>
                  rx.id === prescriptionId
                    ? { ...rx, isHidden: nextHidden }
                    : rx
                ),
              }
            : prev
        );
      } catch (err: unknown) {
        setSyncError(
          err instanceof Error ? err.message : '숨김 상태 변경에 실패했습니다.'
        );
      } finally {
        setIsSyncing(false);
      }
    },
    [user, store]
  );

  const toggleMedicationHidden = useCallback(
    async (prescriptionId: string, medicationId: string) => {
      if (!user || !store) return;
      const targetRx = store.prescriptions.find((rx) => rx.id === prescriptionId);
      const targetMed = targetRx?.medications.find((m) => m.id === medicationId);
      if (!targetRx || !targetMed) return;

      const nextHidden = !targetMed.isHidden;
      setIsSyncing(true);
      setSyncError(null);
      try {
        const supabase = createClient();
        const { error } = await supabase
          .from('medications')
          .update({ is_hidden: nextHidden })
          .eq('id', medicationId)
          .eq('user_id', user.id);
        if (error) throw error;

        setStore((prev) =>
          prev
            ? {
                ...prev,
                prescriptions: prev.prescriptions.map((rx) =>
                  rx.id === prescriptionId
                    ? {
                        ...rx,
                        medications: rx.medications.map((m) =>
                          m.id === medicationId
                            ? { ...m, isHidden: nextHidden }
                            : m
                        ),
                      }
                    : rx
                ),
              }
            : prev
        );
      } catch (err: unknown) {
        setSyncError(
          err instanceof Error
            ? err.message
            : '약품 숨김 상태 변경에 실패했습니다.'
        );
      } finally {
        setIsSyncing(false);
      }
    },
    [user, store]
  );

  const renewPrescriptionToday = useCallback(
    async (
      prescriptionId: string,
      newPrescribedDate?: string,
      newTotalDays?: number
    ) => {
      if (!user || !store) return;
      const target = store.prescriptions.find((rx) => rx.id === prescriptionId);
      if (!target) return;

      const baseDate = newPrescribedDate || getTodayDateString();
      const days = newTotalDays ?? target.totalDays;
      const nextVisitDate = addDaysToDateString(baseDate, days);

      setIsSyncing(true);
      setSyncError(null);
      try {
        const supabase = createClient();
        const { error } = await supabase
          .from('prescriptions')
          .update({
            prescribed_date: baseDate,
            total_days: days,
            next_visit_date: nextVisitDate,
            status: 'active',
          })
          .eq('id', prescriptionId)
          .eq('user_id', user.id);
        if (error) throw error;

        setStore((prev) =>
          prev
            ? {
                ...prev,
                prescriptions: prev.prescriptions.map((rx) =>
                  rx.id === prescriptionId
                    ? {
                        ...rx,
                        prescribedDate: baseDate,
                        totalDays: days,
                        nextVisitDate,
                        status: 'active',
                      }
                    : rx
                ),
              }
            : prev
        );
      } catch (err: unknown) {
        setSyncError(
          err instanceof Error ? err.message : '재처방 갱신에 실패했습니다.'
        );
      } finally {
        setIsSyncing(false);
      }
    },
    [user, store]
  );

  const toggleIntakeCheck = useCallback(
    async (
      dateStr: string,
      prescriptionId: string,
      medicationId: string,
      timing: IntakeTiming
    ) => {
      if (!user || !store) return;
      const key = `${dateStr}__${prescriptionId}__${medicationId}__${timing}`;
      const wasChecked = Boolean(store.intakeChecklist[key]);

      // 낙관적 업데이트
      setStore((prev) => {
        if (!prev) return prev;
        const nextMap = { ...prev.intakeChecklist };
        if (wasChecked) {
          delete nextMap[key];
        } else {
          nextMap[key] = true;
        }
        return { ...prev, intakeChecklist: nextMap };
      });

      try {
        const supabase = createClient();
        if (wasChecked) {
          const { error } = await supabase
            .from('intake_logs')
            .delete()
            .eq('user_id', user.id)
            .eq('prescription_id', prescriptionId)
            .eq('medication_id', medicationId)
            .eq('intake_date', dateStr)
            .eq('timing', timing);
          if (error) throw error;
        } else {
          const { error } = await supabase.from('intake_logs').upsert(
            {
              user_id: user.id,
              prescription_id: prescriptionId,
              medication_id: medicationId,
              intake_date: dateStr,
              timing,
            },
            {
              onConflict:
                'user_id,prescription_id,medication_id,intake_date,timing',
            }
          );
          if (error) throw error;
        }
      } catch (err: unknown) {
        // 실패 시 롤백
        setStore((prev) => {
          if (!prev) return prev;
          const reverted = { ...prev.intakeChecklist };
          if (wasChecked) {
            reverted[key] = true;
          } else {
            delete reverted[key];
          }
          return { ...prev, intakeChecklist: reverted };
        });
        setSyncError(
          err instanceof Error ? err.message : '복용 체크 저장에 실패했습니다.'
        );
      }
    },
    [user, store]
  );

  const setIntakeChecksBatch = useCallback(
    async (
      dateStr: string,
      prescriptionId: string,
      medicationIds: string[],
      timing: IntakeTiming,
      checked: boolean
    ) => {
      if (!user || !store || medicationIds.length === 0) return;

      const prevStates: Array<{ key: string; hadValue: boolean }> =
        medicationIds.map((medId) => {
          const key = `${dateStr}__${prescriptionId}__${medId}__${timing}`;
          return { key, hadValue: Boolean(store.intakeChecklist[key]) };
        });

      // 낙관적 일괄 업데이트
      setStore((prev) => {
        if (!prev) return prev;
        const nextMap = { ...prev.intakeChecklist };
        for (const { key } of prevStates) {
          if (checked) {
            nextMap[key] = true;
          } else {
            delete nextMap[key];
          }
        }
        return { ...prev, intakeChecklist: nextMap };
      });

      try {
        const supabase = createClient();
        if (checked) {
          const rows = medicationIds.map((medId) => ({
            user_id: user.id,
            prescription_id: prescriptionId,
            medication_id: medId,
            intake_date: dateStr,
            timing,
          }));
          const { error } = await supabase.from('intake_logs').upsert(rows, {
            onConflict:
              'user_id,prescription_id,medication_id,intake_date,timing',
          });
          if (error) throw error;
        } else {
          const { error } = await supabase
            .from('intake_logs')
            .delete()
            .eq('user_id', user.id)
            .eq('prescription_id', prescriptionId)
            .eq('intake_date', dateStr)
            .eq('timing', timing)
            .in('medication_id', medicationIds);
          if (error) throw error;
        }
      } catch (err: unknown) {
        // 실패 시 원래 상태로 롤백
        setStore((prev) => {
          if (!prev) return prev;
          const reverted = { ...prev.intakeChecklist };
          for (const { key, hadValue } of prevStates) {
            if (hadValue) {
              reverted[key] = true;
            } else {
              delete reverted[key];
            }
          }
          return { ...prev, intakeChecklist: reverted };
        });
        setSyncError(
          err instanceof Error
            ? err.message
            : '처방전 일괄 복용 체크 저장에 실패했습니다.'
        );
      }
    },
    [user, store]
  );

  const isIntakeChecked = useCallback(
    (
      dateStr: string,
      prescriptionId: string,
      medicationId: string,
      timing: IntakeTiming
    ): boolean => {
      if (!store) return false;
      const key = `${dateStr}__${prescriptionId}__${medicationId}__${timing}`;
      return Boolean(store.intakeChecklist[key]);
    },
    [store]
  );

  // MedGuideStoreData(백업 JSON, 샘플 데이터, 기존 로컬 데이터)를 Supabase에 일괄 업로드
  const replaceAccountDataInSupabase = useCallback(
    async (data: MedGuideStoreData, replaceExisting: boolean) => {
      if (!user) throw new Error('로그인이 필요합니다.');
      if (
        !data ||
        !Array.isArray(data.profiles) ||
        !Array.isArray(data.prescriptions)
      ) {
        throw new Error('올바르지 않은 백업 파일 형식입니다.');
      }

      setIsSyncing(true);
      setSyncError(null);
      try {
        const supabase = createClient();

        if (replaceExisting) {
          const { error: delErr } = await supabase
            .from('profiles')
            .delete()
            .eq('user_id', user.id);
          if (delErr) throw delErr;
        }

        const profileIdMap = new Map<string, string>();
        const sourceProfiles =
          data.profiles.length > 0
            ? data.profiles
            : [{ id: 'default', name: '본인', relation: '본인', color: 'emerald', isMain: true }];
        const mainIndex = replaceExisting
          ? Math.max(
              0,
              sourceProfiles.findIndex((p) => Boolean(p.isMain))
            )
          : -1;
        const profilesToInsert = sourceProfiles.map((p, idx) => {
          const newId = generateUuid();
          profileIdMap.set(p.id, newId);
          return {
            id: newId,
            user_id: user.id,
            name: p.name || '본인',
            relation: p.relation || '가족',
            color: ['emerald', 'violet', 'amber', 'blue', 'rose'].includes(p.color)
              ? p.color
              : 'emerald',
            is_main: replaceExisting ? idx === mainIndex : false,
            birth_year: p.birthYear || null,
            note: p.note || null,
          };
        });

        const { error: profErr } = await supabase
          .from('profiles')
          .insert(profilesToInsert);
        if (profErr) throw profErr;

        const fallbackProfileId = profilesToInsert[0].id;
        const rxIdMap = new Map<string, string>();
        const medIdMap = new Map<string, string>();

        const rxToInsert = data.prescriptions.map((rx) => {
          const newRxId = generateUuid();
          rxIdMap.set(rx.id, newRxId);
          return {
            id: newRxId,
            user_id: user.id,
            profile_id: profileIdMap.get(rx.profileId) || fallbackProfileId,
            title: rx.title || '처방전',
            hospital_name: rx.hospitalName || '',
            pharmacy_name: rx.pharmacyName || '',
            prescribed_date: rx.prescribedDate || getTodayDateString(),
            total_days: Math.min(365, Math.max(1, Number(rx.totalDays) || 7)),
            next_visit_date: rx.nextVisitDate || null,
            alert_lead_days: Math.min(
              30,
              Math.max(1, Number(rx.alertLeadDays) || 3)
            ),
            status: rx.status === 'completed' ? 'completed' : 'active',
            is_hidden: Boolean(rx.isHidden),
            memo: rx.memo || null,
          };
        });

        if (rxToInsert.length > 0) {
          const { error: rxErr } = await supabase
            .from('prescriptions')
            .insert(rxToInsert);
          if (rxErr) throw rxErr;
        }

        const medsToInsert: Array<{
          id: string;
          user_id: string;
          prescription_id: string;
          name: string;
          category: string;
          dosage: string;
          timings: string[];
          meal_relation: string;
          description: string;
          precautions: string;
          pill_appearance: string | null;
          pill_shape: string;
          pill_color: string;
          pill_imprint: string | null;
          avoid_conditions: Json;
          is_hidden: boolean;
          sort_order: number;
        }> = [];

        for (const rx of data.prescriptions) {
          const mappedRxId = rxIdMap.get(rx.id);
          if (!mappedRxId) continue;
          (rx.medications || []).forEach((med, idx) => {
            const newMedId = generateUuid();
            medIdMap.set(med.id, newMedId);
            medsToInsert.push({
              id: newMedId,
              user_id: user.id,
              prescription_id: mappedRxId,
              name: med.name || '처방약',
              category: med.category || '',
              dosage: med.dosage || '1정',
              timings:
                Array.isArray(med.timings) && med.timings.length > 0
                  ? med.timings
                  : ['morning'],
              meal_relation: med.mealRelation || 'after_30m',
              description: med.description || '',
              precautions: med.precautions || '',
              pill_appearance: med.pillAppearance || null,
              pill_shape: sanitizePillShape(med.pillShape),
              pill_color: sanitizePillColor(med.pillColor),
              pill_imprint: med.pillImprint?.trim() || null,
              avoid_conditions: sanitizeAvoidConditions(
                med.avoidConditions
              ) as unknown as Json,
              is_hidden: Boolean(med.isHidden),
              sort_order: idx,
            });
          });
        }

        if (medsToInsert.length > 0) {
          const { error: medErr } = await supabase
            .from('medications')
            .insert(medsToInsert);
          if (medErr) throw medErr;
        }

        const logsToInsert: Array<{
          user_id: string;
          prescription_id: string;
          medication_id: string;
          intake_date: string;
          timing: string;
        }> = [];

        for (const [key, checked] of Object.entries(data.intakeChecklist || {})) {
          if (!checked) continue;
          const [dateStr, oldRxId, oldMedId, timing] = key.split('__');
          const mappedRxId = rxIdMap.get(oldRxId);
          const mappedMedId = medIdMap.get(oldMedId);
          if (
            dateStr &&
            mappedRxId &&
            mappedMedId &&
            ['morning', 'lunch', 'dinner', 'bedtime'].includes(timing)
          ) {
            logsToInsert.push({
              user_id: user.id,
              prescription_id: mappedRxId,
              medication_id: mappedMedId,
              intake_date: dateStr,
              timing,
            });
          }
        }

        if (logsToInsert.length > 0) {
          const { error: logErr } = await supabase
            .from('intake_logs')
            .upsert(logsToInsert, {
              onConflict:
                'user_id,prescription_id,medication_id,intake_date,timing',
            });
          if (logErr) throw logErr;
        }

        if (replaceExisting) {
          const preferredProfile =
            profileIdMap.get(data.activeProfileId) || fallbackProfileId;
          try {
            window.localStorage.setItem(ACTIVE_PROFILE_KEY, preferredProfile);
          } catch {
            // ignore
          }
        }

        await fetchUserData(user.id);
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : '데이터 업로드에 실패했습니다.';
        setSyncError(msg);
        throw err;
      } finally {
        setIsSyncing(false);
      }
    },
    [user, fetchUserData]
  );

  const resetToSampleData = useCallback(async () => {
    const sample = createInitialSampleData();
    await replaceAccountDataInSupabase(sample, true);
  }, [replaceAccountDataInSupabase]);

  const importStoreData = useCallback(
    async (data: MedGuideStoreData) => {
      await replaceAccountDataInSupabase(data, true);
    },
    [replaceAccountDataInSupabase]
  );

  const migrateLegacyLocalData = useCallback(async () => {
    const legacy = readLegacyLocalData();
    if (!legacy) {
      setHasLegacyLocalData(false);
      return;
    }
    const hasExistingRx = Boolean(store && store.prescriptions.length > 0);
    await replaceAccountDataInSupabase(legacy, !hasExistingRx);
    try {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      window.localStorage.setItem(LOCAL_MIGRATION_DISMISSED_KEY, 'true');
    } catch {
      // ignore
    }
    setHasLegacyLocalData(false);
  }, [store, replaceAccountDataInSupabase]);

  const dismissLegacyLocalData = useCallback(() => {
    try {
      window.localStorage.setItem(LOCAL_MIGRATION_DISMISSED_KEY, 'true');
    } catch {
      // ignore
    }
    setHasLegacyLocalData(false);
  }, []);

  const clearIntakeLogsPermanently = useCallback(async () => {
    if (!user) return;
    setIsSyncing(true);
    setSyncError(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('intake_logs')
        .delete()
        .eq('user_id', user.id);
      if (error) throw error;

      setStore((prev) => (prev ? { ...prev, intakeChecklist: {} } : prev));
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : '복용 체크 기록 삭제에 실패했습니다.';
      setSyncError(msg);
      throw err;
    } finally {
      setIsSyncing(false);
    }
  }, [user]);

  const clearAllDataPermanently = useCallback(async () => {
    if (!user) return;
    setIsSyncing(true);
    setSyncError(null);
    try {
      const supabase = createClient();

      // DB에서 복용 기록 -> 처방(약품 Cascade) -> 프로필 순으로 영구 삭제
      const { error: logErr } = await supabase
        .from('intake_logs')
        .delete()
        .eq('user_id', user.id);
      if (logErr) throw logErr;

      const { error: rxErr } = await supabase
        .from('prescriptions')
        .delete()
        .eq('user_id', user.id);
      if (rxErr) throw rxErr;

      const { error: profErr } = await supabase
        .from('profiles')
        .delete()
        .eq('user_id', user.id);
      if (profErr) throw profErr;

      // 브라우저에 남아 있던 구 로컬 데이터도 함께 정리
      try {
        window.localStorage.removeItem(LEGACY_STORAGE_KEY);
        window.localStorage.removeItem(ACTIVE_PROFILE_KEY);
        window.localStorage.setItem(LOCAL_MIGRATION_DISMISSED_KEY, 'true');
      } catch {
        // ignore storage errors
      }
      setHasLegacyLocalData(false);

      // 깨끗한 빈 '본인' 프로필 1개만 재생성하여 즉시 사용 가능 상태 유지
      await fetchUserData(user.id);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : '전체 데이터 영구 삭제에 실패했습니다.';
      setSyncError(msg);
      throw err;
    } finally {
      setIsSyncing(false);
    }
  }, [user, fetchUserData]);

  const updateAlarmSettings = useCallback(
    async (next: AlarmSettings): Promise<boolean> => {
      if (!user) return false;
      const sanitizedDays = Array.from(
        new Set(
          (next.daysBefore ?? [7, 3, 1])
            .map((d) => Math.round(Number(d)))
            .filter((d) => Number.isFinite(d) && d >= 0 && d <= 90)
        )
      )
        .sort((a, b) => b - a)
        .slice(0, MAX_ALARM_SLOTS);

      const normalized: AlarmSettings = {
        enabled: Boolean(next.enabled),
        notifyHour: Math.min(23, Math.max(0, Math.round(next.notifyHour ?? 9))),
        notifyMinute: Math.min(
          59,
          Math.max(0, Math.round(next.notifyMinute ?? 0))
        ),
        daysBefore: sanitizedDays,
      };

      const prevSnapshot = alarmSettings;
      setAlarmSettings(normalized);
      setIsSyncing(true);
      setSyncError(null);

      try {
        const supabase = createClient();
        const { error } = await supabase.from('alarm_settings').upsert(
          {
            user_id: user.id,
            enabled: normalized.enabled,
            notify_hour: normalized.notifyHour,
            notify_minute: normalized.notifyMinute,
            days_before: normalized.daysBefore,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );
        if (error) throw error;
        return true;
      } catch (err: unknown) {
        setAlarmSettings(prevSnapshot);
        setSyncError(
          err instanceof Error ? err.message : '알람 설정 저장에 실패했습니다.'
        );
        return false;
      } finally {
        setIsSyncing(false);
      }
    },
    [user, alarmSettings]
  );

  const signOut = useCallback(async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    setStore(null);
  }, []);

  return {
    user,
    authReady,
    store,
    isLoaded,
    isSyncing,
    syncError,
    clearSyncError: () => setSyncError(null),
    hasLegacyLocalData,
    migrateLegacyLocalData,
    dismissLegacyLocalData,
    signOut,
    setActiveProfile,
    addProfile,
    updateProfile,
    setMainProfile,
    deleteProfile,
    upsertPrescription,
    deletePrescription,
    togglePrescriptionComplete,
    togglePrescriptionHidden,
    toggleMedicationHidden,
    renewPrescriptionToday,
    toggleIntakeCheck,
    setIntakeChecksBatch,
    isIntakeChecked,
    resetToSampleData,
    clearIntakeLogsPermanently,
    clearAllDataPermanently,
    importStoreData,
    alarmSettings,
    updateAlarmSettings,
    pushDeviceCount,
    setPushDeviceCount,
  };
}
