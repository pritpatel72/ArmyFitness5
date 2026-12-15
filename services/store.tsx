import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { Member, Plan } from '../types';
import { getMemberPhotoMap, removeLocalMemberPhoto } from './memberPhotos';

export type GymSettings = {
  id: string;
  gym_name: string;
  whatsapp_template: string;
  welcome_template: string;
  upgrade_template: string;
  whatsapp_type: 'whatsapp' | 'business';
  expiry_threshold_days: number;
  notifications_enabled: boolean;
};

type Payment = {
  id: string;
  member_id: string;
  amount: number;
  method: string;
  note: string;
  paid_at: string;
};

type UpgradeInput = {
  memberId: string;
  planId: string;
  start: string;
  end: string;
  discount: number;
  paidAmount: number;
};

type Ctx = {
  members: Member[];
  plans: Plan[];
  payments: Payment[];
  settings: GymSettings | null;
  session: Session | null;
  loading: boolean;
  reload: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  addMember: (m: Omit<Member, 'id' | 'memberCode'>) => Promise<string>;
  updateMember: (m: Member) => Promise<void>;
  upgradeMember: (upgrade: UpgradeInput) => Promise<void>;
  deleteMember: (id: string) => Promise<void>;
  addPlan: (p: Omit<Plan, 'id'>) => Promise<void>;
  updatePlan: (p: Plan) => Promise<void>;
  deletePlan: (id: string) => Promise<{ archived: boolean; memberCount: number }>;
  updateSettings: (s: Partial<GymSettings>) => Promise<void>;
  restore: (tables: BackupTables) => Promise<void>;
};

export type BackupTables = {
  members: any[];
  membership_plans: any[];
  payments: any[];
  attendance: any[];
  app_settings: any[];
};

const Context = createContext<Ctx | null>(null);

const mapPlan = (p: any): Plan => ({
  id: p.id,
  name: p.name,
  duration: p.duration_days,
  price: Number(p.price),
});

const mapMember = (m: any): Member => ({
  id: m.id,
  memberCode: m.member_code,
  name: m.full_name,
  phone: m.mobile,
  plan: m.membership_plans?.name || m.plan_name || 'Membership',
  planId: m.plan_id,
  start: m.start_date,
  end: m.end_date,
  fee: Number(m.total_fee || 0),
  paid: Number(m.paid_amount || 0),
  discount: Number(m.discount || 0),
  notes: m.notes || '',
  photo: m.photo_url,
});

const batch = async (table: keyof BackupTables, rows: any[]) => {
  for (let i = 0; i < rows.length; i += 250) {
    const { error } = await supabase.from(table).upsert(rows.slice(i, i + 250), { onConflict: 'id' });
    if (error) throw error;
  }
};

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [settings, setSettings] = useState<GymSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [restoring, setRestoring] = useState(false);

  const reload = useCallback(async () => {
    if (!session) {
      setMembers([]);
      setPlans([]);
      setPayments([]);
      setSettings(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [{ data: ps, error: pe }, { data: ss, error: se }] = await Promise.all([
        supabase.from('membership_plans').select('*').eq('is_active', true).order('duration_days'),
        supabase.from('app_settings').select('*').limit(1).maybeSingle(),
      ]);
      if (pe) throw pe;
      if (se) throw se;

      const memberRows: any[] = [];
      const paymentRows: Payment[] = [];

      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from('members')
          .select('*,membership_plans(name)')
          .order('created_at', { ascending: false })
          .range(from, from + 999);
        if (error) throw error;
        memberRows.push(...(data || []));
        if ((data || []).length < 1000) break;
      }

      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from('payments')
          .select('*')
          .order('paid_at', { ascending: false })
          .range(from, from + 999);
        if (error) throw error;
        paymentRows.push(...((data || []) as Payment[]));
        if ((data || []).length < 1000) break;
      }

      const localPhotos = await getMemberPhotoMap();
      setPlans((ps || []).map(mapPlan));
      setMembers(
        memberRows.map((row) => ({
          ...mapMember(row),
          photo: localPhotos[row.id] || row.photo_url || undefined,
        }))
      );
      setPayments(paymentRows);
      setSettings(ss);
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      .catch(() => setLoading(false));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    reload().catch((e) => console.warn('Supabase refresh failed', e.message));
  }, [reload]);

  useEffect(() => {
    if (!session || restoring) return;
    const ch = supabase
      .channel(`gym-data-${session.user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public' }, (payload) => {
        if (payload.table === 'app_settings' && payload.eventType !== 'DELETE') {
          setSettings(payload.new as GymSettings);
          return;
        }
        reload().catch((e) => console.warn(e.message));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [session, reload, restoring]);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  };

  const addMember = async (m: Omit<Member, 'id' | 'memberCode'>) => {
    const p = plans.find((x) => x.name === m.plan);
    const { data: created, error } = await supabase
      .from('members')
      .insert({
        member_code: `TAF-${Date.now().toString().slice(-7)}${Math.floor(Math.random() * 10)}`,
        full_name: m.name,
        mobile: m.phone,
        photo_url: m.photo || null,
        plan_id: p?.id || m.planId || null,
        start_date: m.start,
        end_date: m.end,
        total_fee: m.fee,
        discount: m.discount,
        paid_amount: m.paid,
        remaining_balance: Math.max(0, m.fee - m.discount - m.paid),
        notes: m.notes,
      })
      .select('id')
      .single();
    if (error) throw error;

    if (Number(m.paid) > 0) {
      const { error: paymentError } = await supabase.from('payments').insert({
        member_id: created.id,
        amount: m.paid,
        method: 'cash',
        note: 'Initial membership payment',
      });
      if (paymentError) {
        await supabase.from('members').delete().eq('id', created.id);
        throw paymentError;
      }
    }

    await reload();
    return created.id;
  };

  const updateMember = async (m: Member) => {
    const p = plans.find((x) => x.name === m.plan);
    const { error } = await supabase
      .from('members')
      .update({
        full_name: m.name,
        mobile: m.phone,
        photo_url: m.photo?.startsWith('http') ? m.photo : undefined,
        plan_id: p?.id || m.planId || null,
        start_date: m.start,
        end_date: m.end,
        total_fee: m.fee,
        discount: m.discount,
        paid_amount: m.paid,
        remaining_balance: Math.max(0, m.fee - m.discount - m.paid),
        notes: m.notes,
      })
      .eq('id', m.id);
    if (error) throw error;
    await reload();
  };

  const upgradeMember = async (upgrade: UpgradeInput) => {
    const { error } = await (supabase as any).rpc('upgrade_member_membership', {
      p_member_id: upgrade.memberId,
      p_plan_id: upgrade.planId,
      p_start_date: upgrade.start,
      p_end_date: upgrade.end,
      p_discount: upgrade.discount,
      p_paid_amount: upgrade.paidAmount,
    });

    if (error) {
      const missingFunction =
        error.code === 'PGRST202' ||
        String(error.message || '')
          .toLowerCase()
          .includes('could not find the function');
      if (!missingFunction) throw error;

      const plan = plans.find((item) => item.id === upgrade.planId);
      if (!plan) {
        throw new Error('The selected plan is no longer available. Refresh the app and try again.');
      }

      const { data: previous, error: readError } = await supabase
        .from('members')
        .select('plan_id,start_date,end_date,total_fee,discount,paid_amount,remaining_balance')
        .eq('id', upgrade.memberId)
        .single();
      if (readError) throw readError;

      const { data: updated, error: updateError } = await supabase
        .from('members')
        .update({
          plan_id: plan.id,
          start_date: upgrade.start,
          end_date: upgrade.end,
          total_fee: plan.price,
          discount: upgrade.discount,
          paid_amount: upgrade.paidAmount,
          remaining_balance: Math.max(0, plan.price - upgrade.discount - upgrade.paidAmount),
        })
        .eq('id', upgrade.memberId)
        .lt('end_date', upgrade.start)
        .select('id')
        .maybeSingle();
      if (updateError) throw updateError;
      if (!updated) {
        throw new Error('This member is no longer expired. Refresh the profile and try again.');
      }

      if (upgrade.paidAmount > 0) {
        const { error: paymentError } = await supabase.from('payments').insert({
          member_id: upgrade.memberId,
          amount: upgrade.paidAmount,
          method: 'cash',
          note: 'Membership upgrade payment',
        });
        if (paymentError) {
          const { error: rollbackError } = await supabase
            .from('members')
            .update(previous)
            .eq('id', upgrade.memberId);
          if (rollbackError) {
            throw new Error(
              `Payment recording failed and membership rollback also failed: ${rollbackError.message}`
            );
          }
          throw paymentError;
        }
      }
    }

    await reload();
  };

  const deleteMember = async (id: string) => {
    const { error } = await supabase.from('members').delete().eq('id', id);
    if (error) throw error;
    await removeLocalMemberPhoto(id);
    await reload();
  };

  const addPlan = async (p: Omit<Plan, 'id'>) => {
    const { error } = await supabase
      .from('membership_plans')
      .insert({ name: p.name, duration_days: p.duration, price: p.price });
    if (error) throw error;
    await reload();
  };

  const updatePlan = async (p: Plan) => {
    const { error } = await supabase
      .from('membership_plans')
      .update({ name: p.name, duration_days: p.duration, price: p.price })
      .eq('id', p.id);
    if (error) throw error;
    await reload();
  };

  const deletePlan = async (id: string) => {
    const { count, error: countError } = await supabase
      .from('members')
      .select('id', { count: 'exact', head: true })
      .eq('plan_id', id);
    if (countError) throw countError;

    const memberCount = count || 0;
    if (memberCount > 0) {
      const { error } = await supabase
        .from('membership_plans')
        .update({ is_active: false })
        .eq('id', id);
      if (error) throw error;
      await reload();
      return { archived: true, memberCount };
    }

    const { error } = await supabase.from('membership_plans').delete().eq('id', id);
    if (error) throw error;
    await reload();
    return { archived: false, memberCount: 0 };
  };

  const updateSettings = async (patch: Partial<GymSettings>) => {
    const next: GymSettings = {
      id: '00000000-0000-0000-0000-000000000001',
      gym_name: settings?.gym_name || 'The Army Fitness',
      whatsapp_template:
        settings?.whatsapp_template ||
        'Hello {name}, your membership will expire on {expiry_date}. Your balance is {balance}.',
      welcome_template:
        settings?.welcome_template ||
        'Hi {name}, welcome to The Army Fitness! Your {plan} membership is active from {start_date} to {expiry_date}. We are excited to support your fitness journey. See you at the gym!',
      upgrade_template:
        settings?.upgrade_template ||
        'Hi {name}, your membership has been upgraded to {plan}! Your new membership is valid through {expiry_date}. We look forward to helping you reach your fitness goals. Thank you, The Army Fitness.',
      whatsapp_type: settings?.whatsapp_type || 'whatsapp',
      expiry_threshold_days: settings?.expiry_threshold_days ?? 7,
      notifications_enabled: settings?.notifications_enabled ?? true,
      ...patch,
    };

    const { error } = await supabase.from('app_settings').upsert(next, { onConflict: 'id' });
    if (error) throw error;
    setSettings(next);
  };

  const restore = async (tables: BackupTables) => {
    setRestoring(true);
    try {
      for (const key of [
        'membership_plans',
        'members',
        'payments',
        'attendance',
        'app_settings',
      ] as const) {
        await batch(key, tables[key]);
      }
      await reload();
    } finally {
      setRestoring(false);
    }
  };

  const value = useMemo(
    () => ({
      members,
      plans,
      payments,
      settings,
      session,
      loading,
      reload,
      signIn,
      signOut,
      addMember,
      updateMember,
      upgradeMember,
      deleteMember,
      addPlan,
      updatePlan,
      deletePlan,
      updateSettings,
      restore,
    }),
    [members, plans, payments, settings, session, loading, reload]
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const useData = () => {
  const c = useContext(Context);
  if (!c) throw new Error('DataProvider missing');
  return c;
};
