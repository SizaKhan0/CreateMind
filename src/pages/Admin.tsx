import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Users,
  ShieldCheck,
  Boxes,
  Crown,
  Zap,
  Activity,
  Search,
  Check,
  X,
  Plus,
} from 'lucide-react';
import { useI18n, type MessageKey } from '../lib/i18n';
import { useAuth } from '../hooks/useAuth';
import { getSupabase } from '../lib/supabase';
import type {
  CreditTransaction,
  ModelCatalogItem,
  Plan,
  Profile,
  UsageEvent,
  UserRoleRow,
} from '../lib/types';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Input, Select, Textarea } from '../components/ui/Field';
import { Badge, Card, EmptyState, Spinner } from '../components/ui/Primitives';
import { useToast } from '../components/ui/Toast';
import { cn, formatDate, truncate, timeAgo } from '../lib/utils';
import { formatCredits } from '../lib/credits';

type Tab = 'users' | 'roles' | 'models' | 'plans' | 'credits' | 'usage';

const TABS: Array<{ id: Tab; labelKey: MessageKey; icon: typeof Users }> = [
  { id: 'users', labelKey: 'admin.tab.users', icon: Users },
  { id: 'roles', labelKey: 'admin.tab.roles', icon: ShieldCheck },
  { id: 'models', labelKey: 'admin.tab.models', icon: Boxes },
  { id: 'plans', labelKey: 'admin.tab.plans', icon: Crown },
  { id: 'credits', labelKey: 'admin.tab.credits', icon: Zap },
  { id: 'usage', labelKey: 'admin.tab.usage', icon: Activity },
];

export default function Admin() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>('users');

  return (
    <div className="animate-fade-up">
      <header className="mb-5">
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-ink sm:text-3xl">
          <ShieldCheck className="text-gold-400" aria-hidden />
          {t('admin.title')}
        </h1>
        <p className="mt-1 text-sm text-muted">{t('admin.subtitle')}</p>
      </header>

      <div role="tablist" aria-label={t('admin.title')} className="mb-5 flex flex-wrap gap-1 rounded-xl border border-border bg-surface p-1">
        {TABS.map(({ id, labelKey, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition sm:text-sm',
              tab === id ? 'bg-gold-gradient text-navy-950' : 'text-muted hover:text-ink',
            )}
          >
            <Icon size={14} aria-hidden />
            {t(labelKey)}
          </button>
        ))}
      </div>

      {/* Each panel queries data protected by admin-only RLS policies —
          access is enforced in the database, not just hidden in the UI. */}
      {tab === 'users' && <UsersPanel />}
      {tab === 'roles' && <RolesPanel />}
      {tab === 'models' && <ModelsPanel />}
      {tab === 'plans' && <PlansPanel />}
      {tab === 'credits' && <CreditsPanel />}
      {tab === 'usage' && <UsagePanel />}
    </div>
  );
}

/* --------------------------------- Users ---------------------------------- */

function UsersPanel() {
  const { t } = useI18n();
  const [profiles, setProfiles] = useState<Profile[] | null>(null);
  const [roles, setRoles] = useState<UserRoleRow[]>([]);
  const [accounts, setAccounts] = useState<Record<string, number>>({});
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const supabase = getSupabase();
      const [p, r, a] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(100),
        supabase.from('user_roles').select('*'),
        supabase.from('credit_accounts').select('user_id, balance'),
      ]);
      if (cancelled) return;
      if (p.error) setError(p.error.message);
      setProfiles((p.data as Profile[]) ?? []);
      setRoles((r.data as UserRoleRow[]) ?? []);
      setAccounts(
        Object.fromEntries(((a.data as Array<{ user_id: string; balance: number }>) ?? []).map((x) => [x.user_id, x.balance])),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const adminIds = new Set(roles.filter((r) => r.role === 'admin').map((r) => r.user_id));
  const filtered = (profiles ?? []).filter((p) => {
    if (!query) return true;
    const q = query.toLowerCase();
    return (
      (p.email ?? '').toLowerCase().includes(q) ||
      (p.display_name ?? '').toLowerCase().includes(q) ||
      (p.username ?? '').toLowerCase().includes(q)
    );
  });

  if (profiles === null) return <Spinner label={t('common.loading')} />;
  if (error) return <p className="text-sm text-danger">{error}</p>;

  return (
    <Card className="p-0">
      <div className="flex items-center gap-2 border-b border-border p-3">
        <Search size={16} className="text-muted" aria-hidden />
        <label htmlFor="admin-user-search" className="sr-only">
          {t('admin.users.search')}
        </label>
        <input
          id="admin-user-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('admin.users.search')}
          className="w-full bg-transparent text-sm text-ink placeholder:text-faint focus:outline-none"
        />
      </div>
      {filtered.length === 0 ? (
        <div className="p-4">
          <EmptyState title={t('admin.users.empty')} />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wider text-faint">
                <th scope="col" className="px-4 py-3 font-semibold">User</th>
                <th scope="col" className="px-4 py-3 font-semibold">Role</th>
                <th scope="col" className="px-4 py-3 font-semibold">Plan</th>
                <th scope="col" className="px-4 py-3 font-semibold">Credits</th>
                <th scope="col" className="px-4 py-3 font-semibold">{t('admin.users.joined')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-3">
                    <p className="font-medium text-ink">{p.display_name ?? p.username ?? '—'}</p>
                    <p className="text-xs text-muted">{p.email ?? p.id.slice(0, 8)}</p>
                  </td>
                  <td className="px-4 py-3">
                    {adminIds.has(p.id) ? (
                      <Badge tone="gold">{t('admin.roles.admin')}</Badge>
                    ) : (
                      <Badge>{t('admin.roles.user')}</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 capitalize text-ink">{p.plan_code}</td>
                  <td className="px-4 py-3 font-semibold text-ink">
                    {formatCredits(accounts[p.id] ?? 0)}
                  </td>
                  <td className="px-4 py-3 text-muted">{formatDate(p.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/* --------------------------------- Roles ---------------------------------- */

function RolesPanel() {
  const { t } = useI18n();
  const { user: self, refresh } = useAuth();
  const { toast } = useToast();
  const [profiles, setProfiles] = useState<Profile[] | null>(null);
  const [roles, setRoles] = useState<UserRoleRow[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const supabase = getSupabase();
    const [p, r] = await Promise.all([
      supabase.from('profiles').select('id, email, display_name, username').order('created_at', { ascending: false }).limit(100),
      supabase.from('user_roles').select('*'),
    ]);
    setProfiles((p.data as Profile[]) ?? []);
    setRoles((r.data as UserRoleRow[]) ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const adminIds = new Set(roles.filter((r) => r.role === 'admin').map((r) => r.user_id));

  const grant = async (userId: string) => {
    setBusy(userId);
    const { error } = await getSupabase().rpc('admin_assign_role', {
      p_user_id: userId,
      p_role: 'admin',
    });
    setBusy(null);
    if (error) toast(error.message, 'error');
    else {
      toast(t('common.success'), 'success');
      await load();
      if (userId === self?.id) await refresh();
    }
  };

  const revoke = async (userId: string) => {
    setBusy(userId);
    const { error } = await getSupabase().rpc('admin_remove_role', {
      p_user_id: userId,
      p_role: 'admin',
    });
    setBusy(null);
    if (error) toast(error.message, 'error');
    else {
      toast(t('common.success'), 'success');
      await load();
      if (userId === self?.id) await refresh();
    }
  };

  if (profiles === null) return <Spinner label={t('common.loading')} />;

  return (
    <Card className="p-0">
      <p className="border-b border-border px-4 py-3 text-xs text-muted">{t('admin.roles.warn')}</p>
      <ul className="divide-y divide-border/60">
        {profiles.map((p) => {
          const isAdminUser = adminIds.has(p.id);
          const isSelf = p.id === self?.id;
          return (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">
                  {p.display_name ?? p.username ?? p.email ?? p.id.slice(0, 8)}
                  {isSelf && <span className="ml-2 text-xs text-faint">(you)</span>}
                </p>
                <p className="truncate text-xs text-muted">{p.email ?? p.id}</p>
              </div>
              {isAdminUser ? (
                <Button
                  size="sm"
                  variant="danger"
                  loading={busy === p.id}
                  onClick={() => void revoke(p.id)}
                >
                  <X size={13} aria-hidden />
                  {t('admin.roles.revoke')}
                </Button>
              ) : (
                <Button size="sm" variant="secondary" loading={busy === p.id} onClick={() => void grant(p.id)}>
                  <Check size={13} aria-hidden />
                  {t('admin.roles.grant')}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/* -------------------------------- Models ---------------------------------- */

function ModelsPanel() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [models, setModels] = useState<ModelCatalogItem[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({
    provider: 'openai-compatible',
    model_key: '',
    display_name: '',
    modality: 'chat',
    license: '',
    credit_cost: 1,
  });

  const load = useCallback(async () => {
    const { data, error } = await getSupabase()
      .from('model_catalog')
      .select('*')
      .order('modality')
      .order('sort_order');
    if (error) toast(error.message, 'error');
    setModels((data as ModelCatalogItem[]) ?? []);
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const patch = async (model: ModelCatalogItem, changes: Partial<ModelCatalogItem>) => {
    const { error } = await getSupabase()
      .from('model_catalog')
      .update(changes)
      .eq('id', model.id);
    if (error) toast(error.message, 'error');
    else await load();
  };

  const addModel = async () => {
    if (!form.model_key.trim() || !form.display_name.trim()) return;
    const { error } = await getSupabase().from('model_catalog').insert({
      provider: form.provider,
      model_key: form.model_key.trim(),
      display_name: form.display_name.trim(),
      modality: form.modality,
      license: form.license.trim() || null,
      credit_cost: Math.max(0, Number(form.credit_cost) || 0),
      enabled: false,
    });
    if (error) toast(error.message, 'error');
    else {
      toast(t('common.success'), 'success');
      setAdding(false);
      setForm({ ...form, model_key: '', display_name: '', license: '' });
      await load();
    }
  };

  if (models === null) return <Spinner label={t('common.loading')} />;

  return (
    <>
      <div className="mb-3 flex justify-end">
        <Button onClick={() => setAdding(true)} size="sm">
          <Plus size={14} aria-hidden />
          {t('admin.models.add')}
        </Button>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {models.map((m) => (
          <Card key={m.id} className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-display text-sm font-bold text-ink">{m.display_name}</p>
                <p className="font-mono text-xs text-muted">{m.model_key}</p>
              </div>
              <Badge tone="info">{m.modality}</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <span>{m.provider}</span>
              {m.license && <Badge>{m.license}</Badge>}
              {m.requires_premium && <Badge tone="gold">{t('common.premium')}</Badge>}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-muted">
                {t('admin.models.cost')}
                <input
                  type="number"
                  min={0}
                  value={m.credit_cost}
                  onChange={(e) => void patch(m, { credit_cost: Math.max(0, Number(e.target.value) || 0) })}
                  className="h-8 w-16 rounded-lg border border-border bg-surface px-2 text-sm text-ink"
                />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={m.requires_premium}
                  onChange={(e) => void patch(m, { requires_premium: e.target.checked })}
                  className="size-4 accent-[#e3ab6b]"
                />
                {t('admin.models.premium')}
              </label>
              <button
                type="button"
                role="switch"
                aria-checked={m.enabled}
                onClick={() => void patch(m, { enabled: !m.enabled })}
                className={cn(
                  'ml-auto inline-flex h-7 items-center rounded-full px-3 text-xs font-bold transition',
                  m.enabled ? 'bg-success/20 text-success' : 'bg-elevated text-muted',
                )}
              >
                {m.enabled ? t('admin.models.enabled') : t('admin.models.disabled')}
              </button>
            </div>
          </Card>
        ))}
        {models.length === 0 && <EmptyState title={t('admin.models.title')} description={t('chat.noModels.hint')} />}
      </div>

      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title={t('admin.models.add')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAdding(false)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={() => void addModel()}>{t('common.save')}</Button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void addModel();
          }}
          className="space-y-3"
        >
          <Input
            label="Model key"
            value={form.model_key}
            onChange={(e) => setForm({ ...form, model_key: e.target.value })}
            placeholder="llama-3.3-70b-versatile"
            required
          />
          <Input
            label="Display name"
            value={form.display_name}
            onChange={(e) => setForm({ ...form, display_name: e.target.value })}
            placeholder="Llama 3.3 70B"
            required
          />
          <Select
            label="Provider"
            value={form.provider}
            onChange={(e) => setForm({ ...form, provider: e.target.value })}
          >
            <option value="openai-compatible">openai-compatible</option>
            <option value="groq">groq</option>
            <option value="openrouter">openrouter</option>
            <option value="mistral">mistral</option>
            <option value="mock">mock (dev only)</option>
          </Select>
          <Select
            label="Modality"
            value={form.modality}
            onChange={(e) => setForm({ ...form, modality: e.target.value })}
          >
            <option value="chat">chat</option>
            <option value="image">image</option>
            <option value="video">video</option>
          </Select>
          <Input
            label="License"
            value={form.license}
            onChange={(e) => setForm({ ...form, license: e.target.value })}
            placeholder="e.g. Llama 3.3 Community License"
          />
          <Input
            label={t('admin.models.cost')}
            type="number"
            min={0}
            value={form.credit_cost}
            onChange={(e) => setForm({ ...form, credit_cost: Number(e.target.value) })}
          />
        </form>
      </Modal>
    </>
  );
}

/* --------------------------------- Plans ---------------------------------- */

function PlansPanel() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [plans, setPlans] = useState<Plan[] | null>(null);

  const load = useCallback(async () => {
    const { data } = await getSupabase().from('plans').select('*').order('sort_order');
    setPlans((data as Plan[]) ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (plan: Plan, changes: Partial<Plan>) => {
    const { error } = await getSupabase().from('plans').update(changes).eq('code', plan.code);
    if (error) toast(error.message, 'error');
    else {
      toast(t('common.success'), 'success');
      await load();
    }
  };

  if (plans === null) return <Spinner label={t('common.loading')} />;

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {plans.map((plan) => (
        <PlanCard key={plan.code} plan={plan} onSave={save} />
      ))}
    </div>
  );
}

function PlanCard({ plan, onSave }: { plan: Plan; onSave: (p: Plan, c: Partial<Plan>) => Promise<void> }) {
  const { t } = useI18n();
  const [monthly, setMonthly] = useState(String(plan.monthly_credits));
  const [features, setFeatures] = useState((plan.features ?? []).join('\n'));
  const [active, setActive] = useState(plan.is_active);

  return (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-display text-lg font-bold capitalize text-ink">{plan.code}</h3>
        <label className="flex items-center gap-2 text-xs text-muted">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="size-4 accent-[#e3ab6b]"
          />
          {plan.is_active ? t('admin.models.enabled') : t('admin.models.disabled')}
        </label>
      </div>
      <div className="space-y-3">
        <Input
          label={t('admin.plans.monthly')}
          type="number"
          min={0}
          value={monthly}
          onChange={(e) => setMonthly(e.target.value)}
        />
        <Textarea
          label={t('admin.plans.features')}
          value={features}
          onChange={(e) => setFeatures(e.target.value)}
          rows={4}
        />
        <Button
          size="sm"
          onClick={() =>
            void onSave(plan, {
              monthly_credits: Math.max(0, Number(monthly) || 0),
              features: features.split('\n').map((f) => f.trim()).filter(Boolean),
              is_active: active,
            })
          }
        >
          {t('common.save')}
        </Button>
      </div>
    </Card>
  );
}

/* -------------------------------- Credits --------------------------------- */

function CreditsPanel() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [target, setTarget] = useState('');
  const [amount, setAmount] = useState('100');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<CreditTransaction[] | null>(null);

  useEffect(() => {
    void getSupabase()
      .from('credit_transactions')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(15)
      .then(({ data }) => setRecent((data as CreditTransaction[]) ?? []));
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    // Resolve target by email if needed.
    let userId = target.trim();
    if (!/^[0-9a-f-]{36}$/i.test(userId)) {
      const { data } = await getSupabase()
        .from('profiles')
        .select('id')
        .ilike('email', userId)
        .limit(1)
        .maybeSingle();
      if (!data) {
        toast(t('admin.users.empty'), 'error');
        return;
      }
      userId = (data as { id: string }).id;
    }
    setBusy(true);
    const { error } = await getSupabase().rpc('admin_adjust_credits', {
      p_user_id: userId,
      p_amount: Number(amount),
      p_note: note.trim() || null,
    });
    setBusy(false);
    if (error) toast(error.message, 'error');
    else {
      toast(t('common.success'), 'success');
      setNote('');
      const { data } = await getSupabase()
        .from('credit_transactions')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(15);
      setRecent((data as CreditTransaction[]) ?? []);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <h3 className="mb-4 font-display text-base font-bold text-ink">{t('admin.credits.title')}</h3>
        <form onSubmit={submit} className="space-y-3">
          <Input
            label={t('admin.credits.user')}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="user@example.com or uuid"
            required
          />
          <Input
            label={t('admin.credits.amount')}
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
          <Input
            label={t('admin.credits.note')}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
          />
          <Button type="submit" loading={busy}>
            {t('admin.credits.apply')}
          </Button>
        </form>
      </Card>

      <Card className="p-0">
        <h3 className="border-b border-border px-4 py-3 font-display text-base font-bold text-ink">
          {t('plans.usageHistory')}
        </h3>
        {recent === null && <Spinner className="m-4" />}
        {recent?.length === 0 && <p className="p-4 text-sm text-muted">{t('plans.noUsage')}</p>}
        <ul className="max-h-80 divide-y divide-border/60 overflow-y-auto scrollbar-thin">
          {recent?.map((tx) => (
            <li key={tx.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="truncate text-ink">
                  {tx.note ?? tx.kind}{' '}
                  <span className="text-xs text-faint">· {timeAgo(tx.created_at)}</span>
                </p>
                <p className="text-xs text-muted">{truncate(tx.user_id, 13)}</p>
              </div>
              <span className={cn('font-semibold', tx.amount >= 0 ? 'text-success' : 'text-danger')}>
                {tx.amount >= 0 ? '+' : ''}
                {tx.amount}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/* --------------------------------- Usage ---------------------------------- */

function UsagePanel() {
  const { t } = useI18n();
  const [events, setEvents] = useState<UsageEvent[] | null>(null);

  useEffect(() => {
    void getSupabase()
      .from('usage_events')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => setEvents((data as UsageEvent[]) ?? []));
  }, []);

  if (events === null) return <Spinner label={t('common.loading')} />;

  const totalCredits = events.reduce((sum, e) => sum + e.credits, 0);

  return (
    <Card className="p-0">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <h3 className="font-display text-base font-bold text-ink">{t('admin.usage.title')}</h3>
        <Badge tone="gold">
          {events.length} · {formatCredits(totalCredits)} ⚡
        </Badge>
      </div>
      {events.length === 0 ? (
        <div className="p-4">
          <EmptyState title={t('admin.usage.empty')} />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wider text-faint">
                <th scope="col" className="px-4 py-3 font-semibold">Event</th>
                <th scope="col" className="px-4 py-3 font-semibold">Model</th>
                <th scope="col" className="px-4 py-3 font-semibold">Credits</th>
                <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                <th scope="col" className="px-4 py-3 font-semibold">When</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id} className="border-b border-border/60 last:border-0">
                  <td className="px-4 py-2.5 text-ink">{e.action}</td>
                  <td className="px-4 py-2.5 font-mono text-xs text-muted">{e.model_key ?? '—'}</td>
                  <td className="px-4 py-2.5 font-semibold text-ink">{e.credits}</td>
                  <td className="px-4 py-2.5">
                    <Badge tone={e.status === 'success' ? 'success' : 'danger'}>{e.status}</Badge>
                  </td>
                  <td className="px-4 py-2.5 text-muted">{formatDate(e.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
