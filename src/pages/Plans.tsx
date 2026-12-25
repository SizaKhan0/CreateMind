import { useEffect, useState } from 'react';
import { Crown, Zap, Check, Info } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../hooks/useAuth';
import { getSupabase } from '../lib/supabase';
import { formatCredits } from '../lib/credits';
import type { CreditTransaction, Plan } from '../lib/types';
import { Badge, Card, Skeleton } from '../components/ui/Primitives';
import { cn, formatDate } from '../lib/utils';

export default function Plans() {
  const { t } = useI18n();
  const { user, profile } = useAuth();
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [lifetimeUsed, setLifetimeUsed] = useState(0);
  const [history, setHistory] = useState<CreditTransaction[] | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void (async () => {
      const supabase = getSupabase();
      const [plansRes, accountRes, historyRes] = await Promise.all([
        supabase.from('plans').select('*').eq('is_active', true).order('sort_order'),
        supabase.from('credit_accounts').select('*').eq('user_id', user.id).maybeSingle(),
        supabase
          .from('credit_transactions')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(20),
      ]);
      if (cancelled) return;
      setPlans((plansRes.data as Plan[]) ?? []);
      if (accountRes.data) {
        setBalance((accountRes.data as { balance: number }).balance);
        setLifetimeUsed((accountRes.data as { lifetime_used: number }).lifetime_used);
      }
      setHistory((historyRes.data as CreditTransaction[]) ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const currentPlan = profile?.plan_code ?? 'free';

  return (
    <div className="mx-auto max-w-5xl animate-fade-up">
      <header className="mb-6">
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-ink sm:text-3xl">
          <Crown className="text-gold-400" aria-hidden />
          {t('plans.title')}
        </h1>
        <p className="mt-1 text-sm text-muted">{t('plans.subtitle')}</p>
      </header>

      {/* Balance summary */}
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Card className="bg-gradient-to-br from-gold-500/15 to-transparent">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">{t('plans.balance')}</p>
          <p className="mt-1 flex items-baseline gap-1.5 font-display text-3xl font-bold text-ink">
            <Zap size={20} className="text-gold-400" aria-hidden />
            {balance === null ? <Skeleton className="h-8 w-20" /> : formatCredits(balance)}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">{t('plans.used')}</p>
          <p className="mt-1 font-display text-3xl font-bold text-ink">{formatCredits(lifetimeUsed)}</p>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">{t('plans.currentPlan')}</p>
          <p className="mt-1 font-display text-3xl font-bold text-ink capitalize">{currentPlan}</p>
        </Card>
      </div>

      {/* Plan cards */}
      <div className="grid gap-4 sm:grid-cols-2">
        {(plans ?? [null, null]).map((plan, i) =>
          plan === null ? (
            <Card key={i} className="min-h-52">
              <Skeleton className="h-full w-full" />
            </Card>
          ) : (
            <Card
              key={plan.code}
              className={cn(
                'relative flex flex-col',
                plan.code === currentPlan && 'border-gold-500/60 shadow-lg shadow-gold-500/10',
              )}
            >
              {plan.code === currentPlan && (
                <span className="absolute right-4 top-4">
                  <Badge tone="gold">{t('plans.currentPlan')}</Badge>
                </span>
              )}
              <h2 className="font-display text-xl font-bold text-ink">{t(plan.code === 'premium' ? 'plans.premium.title' : 'plans.free.title')}</h2>
              <p className="mt-0.5 text-sm text-muted">
                {t(plan.code === 'premium' ? 'plans.premium.desc' : 'plans.free.desc')}
              </p>
              <p className="mt-4 font-display text-2xl font-bold text-gold-400">
                {t('plans.monthlyCredits', { n: formatCredits(plan.monthly_credits) })}
              </p>
              <ul className="mt-4 flex-1 space-y-2 text-sm text-muted">
                {(plan.features ?? []).map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check size={15} className="mt-0.5 shrink-0 text-success" aria-hidden />
                    {f}
                  </li>
                ))}
              </ul>
              {plan.code === 'premium' && (
                <p className="mt-4 flex items-start gap-2 rounded-xl border border-gold-500/30 bg-gold-500/10 px-3 py-2.5 text-xs text-ink">
                  <Info size={14} className="mt-0.5 shrink-0 text-gold-400" aria-hidden />
                  {t('plans.premiumNote')}
                </p>
              )}
            </Card>
          ),
        )}
      </div>

      {/* Usage history */}
      <section className="mt-8" aria-labelledby="usage-heading">
        <h2 id="usage-heading" className="mb-3 font-display text-lg font-bold text-ink">
          {t('plans.usageHistory')}
        </h2>
        <Card className="overflow-x-auto p-0">
          {history === null && <Skeleton className="m-4 h-32 w-full" />}
          {history?.length === 0 && (
            <p className="p-6 text-sm text-muted">{t('plans.noUsage')}</p>
          )}
          {history && history.length > 0 && (
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wider text-faint">
                  <th scope="col" className="px-4 py-3 font-semibold">Date</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Type</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Amount</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Balance</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Note</th>
                </tr>
              </thead>
              <tbody>
                {history.map((tx) => (
                  <tr key={tx.id} className="border-b border-border/60 last:border-0">
                    <td className="px-4 py-2.5 text-muted">{formatDate(tx.created_at)}</td>
                    <td className="px-4 py-2.5 capitalize text-ink">{tx.kind.replace('_', ' ')}</td>
                    <td
                      className={cn(
                        'px-4 py-2.5 font-semibold',
                        tx.amount >= 0 ? 'text-success' : 'text-danger',
                      )}
                    >
                      {tx.amount >= 0 ? '+' : ''}
                      {formatCredits(tx.amount)}
                    </td>
                    <td className="px-4 py-2.5 text-ink">{formatCredits(tx.balance_after)}</td>
                    <td className="max-w-48 truncate px-4 py-2.5 text-muted">{tx.note ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </section>
    </div>
  );
}
