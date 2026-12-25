import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MessageSquare, Image as ImageIcon, Clapperboard, ArrowRight, Crown, Infinity as InfinityIcon, ShieldCheck, Zap, LayoutGrid } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { getSupabase } from '../lib/supabase';
import type { Creation } from '../lib/types';
import { EmptyState } from '../components/ui/Primitives';
import { Badge } from '../components/ui/Primitives';
import { timeAgo, truncate } from '../lib/utils';

export default function Home() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [creations, setCreations] = useState<Creation[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { data, error } = await getSupabase()
          .from('creations')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(4);
        if (!cancelled) setCreations(error ? [] : ((data as Creation[]) ?? []));
      } catch {
        if (!cancelled) setCreations([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const featureCards = [
    {
      to: '/chat',
      title: t('home.aiChat.title'),
      desc: t('home.aiChat.desc'),
      cta: t('home.aiChat.cta'),
      icon: MessageSquare,
      tone: 'card-glow-blue',
      iconBg: 'bg-blue-accent',
    },
    {
      to: '/image',
      title: t('home.aiImage.title'),
      desc: t('home.aiImage.desc'),
      cta: t('home.aiImage.cta'),
      icon: ImageIcon,
      tone: 'card-glow-gold',
      iconBg: 'bg-gold-500',
    },
    {
      to: '/video',
      title: t('home.aiVideo.title'),
      desc: t('home.aiVideo.desc'),
      cta: t('home.aiVideo.cta'),
      icon: Clapperboard,
      tone: 'card-glow-purple',
      iconBg: 'bg-purple-accent',
    },
  ];

  return (
    <div className="space-y-6 animate-fade-up">
      {/* ------------------------------- Hero ------------------------------- */}
      <section className="hero-glow relative overflow-hidden rounded-3xl border border-border">
        <div className="relative z-10 flex flex-col gap-6 p-6 sm:p-9 lg:flex-row lg:items-center">
          <div className="max-w-xl">
            <h1 className="font-display text-4xl font-extrabold leading-none tracking-tight sm:text-5xl">
              <span className="text-cream-50">Create</span>
              <span className="text-gold-gradient">Mind</span>
            </h1>
            <p className="mt-3 font-display text-xl font-semibold text-cream-100 sm:text-2xl">
              {t('app.tagline')}
            </p>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-cream-100/85 sm:text-base">
              {t('app.description')}
            </p>
            <button
              type="button"
              onClick={() => navigate('/chat')}
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-gold-gradient px-6 text-sm font-bold text-navy-950 shadow-lg shadow-gold-500/25 transition hover:brightness-105 active:scale-[0.98]"
            >
              {t('home.startCreating')}
              <ArrowRight size={16} aria-hidden />
            </button>
          </div>

          <div className="relative mx-auto w-full max-w-sm lg:ml-auto lg:w-1/2">
            <img
              src="/images/hero-brain.webp"
              alt=""
              aria-hidden
              width={1280}
              height={1280}
              loading="eager"
              decoding="async"
              className="h-auto w-full rounded-2xl"
            />
          </div>
        </div>
        {/* Decorative wave */}
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full opacity-60"
          viewBox="0 0 1200 120"
          preserveAspectRatio="none"
        >
          <path
            d="M0 80 C300 20 500 120 800 60 C1000 20 1100 70 1200 50 L1200 120 L0 120 Z"
            fill="url(#wave)"
          />
          <defs>
            <linearGradient id="wave" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#edc189" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.18" />
            </linearGradient>
          </defs>
        </svg>
      </section>

      {/* --------------------------- Feature cards --------------------------- */}
      <section aria-label="AI tools" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {featureCards.map(({ to, title, desc, cta, icon: Icon, tone, iconBg }) => (
          <Link
            key={to}
            to={to}
            className={`${tone} group flex flex-col rounded-3xl border border-border p-5 transition duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-black/20`}
          >
            <span
              className={`flex size-12 items-center justify-center rounded-2xl ${iconBg} text-white shadow-lg`}
            >
              <Icon size={22} aria-hidden />
            </span>
            <h2 className="mt-4 font-display text-xl font-bold text-cream-50">{title}</h2>
            <p className="mt-1.5 min-h-10 text-sm text-cream-200/85">{desc}</p>
            <span className="mt-4 inline-flex h-10 w-fit items-center gap-2 rounded-xl bg-gold-gradient px-4 text-sm font-bold text-navy-950 transition group-hover:brightness-105">
              {cta}
              <ArrowRight size={15} aria-hidden />
            </span>
          </Link>
        ))}
      </section>

      {/* --------------------------- My Creations ---------------------------- */}
      <section aria-labelledby="creations-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="creations-heading" className="flex items-center gap-2 font-display text-lg font-bold text-ink">
            <LayoutGrid size={18} className="text-gold-400" aria-hidden />
            {t('home.myCreations')}
          </h2>
          <Link
            to="/creations"
            className="inline-flex items-center gap-1 text-sm font-semibold text-gold-400 hover:text-gold-300"
          >
            {t('common.viewAll')}
            <ArrowRight size={14} aria-hidden />
          </Link>
        </div>

        {creations === null && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="skeleton aspect-[4/3] rounded-2xl" />
            ))}
          </div>
        )}

        {creations !== null && creations.length === 0 && (
          <EmptyState
            title={t('creations.empty.title')}
            description={t('home.emptyCreations')}
            icon={<LayoutGrid size={30} />}
            action={
              <Link
                to="/image"
                className="inline-flex h-9 items-center rounded-xl bg-gold-gradient px-4 text-xs font-bold text-navy-950"
              >
                {t('home.emptyCreationsCta')}
              </Link>
            }
          />
        )}

        {creations !== null && creations.length > 0 && (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {creations.map((c) => (
              <li key={c.id} className="group relative overflow-hidden rounded-2xl border border-border bg-surface">
                {c.thumbnail_url || c.media_url ? (
                  <img
                    src={c.thumbnail_url ?? c.media_url ?? ''}
                    alt={truncate(c.prompt, 80)}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[4/3] w-full object-cover"
                  />
                ) : (
                  <div className="flex aspect-[4/3] items-center justify-center bg-surface-2 text-muted">
                    <ImageIcon size={26} aria-hidden />
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-navy-950/90 to-transparent p-2.5">
                  <span className="truncate text-[11px] font-medium text-cream-100">
                    {truncate(c.prompt, 32)}
                  </span>
                  <Badge tone="gold">{timeAgo(c.created_at)}</Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ---------------------------- Plans banner --------------------------- */}
      <section className="flex flex-col gap-5 rounded-3xl border border-border bg-surface p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Crown size={26} className="mt-0.5 shrink-0 text-gold-400" aria-hidden />
          <div>
            <h2 className="font-display text-base font-bold text-ink">{t('home.plansBanner.title')}</h2>
            <p className="text-sm text-muted">{t('home.plansBanner.desc')}</p>
          </div>
        </div>

        <Link
          to="/plans"
          className="inline-flex h-11 w-fit items-center gap-2 rounded-xl bg-gold-gradient px-6 text-sm font-bold text-navy-950 transition hover:brightness-105"
        >
          {t('home.plansBanner.cta')}
          <ArrowRight size={15} aria-hidden />
        </Link>

        <ul className="grid grid-cols-1 gap-2 text-sm text-muted sm:grid-cols-3">
          <li className="flex items-center gap-2">
            <InfinityIcon size={17} className="text-gold-400" aria-hidden />
            {t('home.feature.unlimited')}
          </li>
          <li className="flex items-center gap-2">
            <ShieldCheck size={17} className="text-gold-400" aria-hidden />
            {t('home.feature.secure')}
          </li>
          <li className="flex items-center gap-2">
            <Zap size={17} className="text-gold-400" aria-hidden />
            {t('home.feature.fast')}
          </li>
        </ul>
      </section>
    </div>
  );
}
