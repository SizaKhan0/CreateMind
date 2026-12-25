import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LayoutGrid, Image as ImageIcon, Clapperboard, Download, Share2 } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { getSupabase } from '../lib/supabase';
import type { Creation, ModelModality } from '../lib/types';
import { Badge, EmptyState, Skeleton } from '../components/ui/Primitives';
import { timeAgo, truncate, cn } from '../lib/utils';
import { useToast } from '../components/ui/Toast';

type Filter = 'all' | Extract<ModelModality, 'image' | 'video'>;

export default function Creations() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [items, setItems] = useState<Creation[] | null>(null);
  const [filter, setFilter] = useState<Filter>('all');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { data, error } = await getSupabase()
          .from('creations')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(60);
        if (!cancelled) setItems(error ? [] : ((data as Creation[]) ?? []));
      } catch {
        if (!cancelled) setItems([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const visible = (items ?? []).filter((c) => filter === 'all' || c.kind === filter);

  const filters: Array<{ id: Filter; labelKey: 'creations.filter.all' | 'creations.filter.image' | 'creations.filter.video' }> = [
    { id: 'all', labelKey: 'creations.filter.all' },
    { id: 'image', labelKey: 'creations.filter.image' },
    { id: 'video', labelKey: 'creations.filter.video' },
  ];

  return (
    <div className="animate-fade-up">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-ink sm:text-3xl">
            <LayoutGrid className="text-gold-400" aria-hidden />
            {t('creations.title')}
          </h1>
          <p className="mt-1 text-sm text-muted">{t('creations.subtitle')}</p>
        </div>

        <div role="tablist" aria-label={t('creations.title')} className="flex gap-1 rounded-xl border border-border bg-surface p-1">
          {filters.map((f) => (
            <button
              key={f.id}
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cn(
                'rounded-lg px-3.5 py-1.5 text-xs font-semibold transition',
                filter === f.id ? 'bg-gold-gradient text-navy-950' : 'text-muted hover:text-ink',
              )}
            >
              {t(f.labelKey)}
            </button>
          ))}
        </div>
      </header>

      {items === null && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-hidden>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="aspect-[4/3]" />
          ))}
        </div>
      )}

      {items !== null && visible.length === 0 && (
        <EmptyState
          title={t('creations.empty.title')}
          description={t('creations.empty.desc')}
          icon={<Clapperboard size={30} />}
          action={
            <div className="flex gap-2">
              <Link
                to="/image"
                className="inline-flex h-9 items-center rounded-xl bg-gold-gradient px-4 text-xs font-bold text-navy-950"
              >
                {t('nav.image')}
              </Link>
              <Link
                to="/video"
                className="inline-flex h-9 items-center rounded-xl border border-border px-4 text-xs font-bold text-ink"
              >
                {t('nav.video')}
              </Link>
            </div>
          }
        />
      )}

      {items !== null && visible.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {visible.map((c) => (
            <li
              key={c.id}
              className="group overflow-hidden rounded-2xl border border-border bg-surface"
            >
              <div className="relative aspect-[4/3] bg-surface-2">
                {c.thumbnail_url || c.media_url ? (
                  <img
                    src={c.thumbnail_url ?? c.media_url ?? ''}
                    alt={truncate(c.prompt, 90)}
                    loading="lazy"
                    decoding="async"
                    className="size-full object-cover"
                  />
                ) : (
                  <div className="flex size-full items-center justify-center text-muted">
                    {c.kind === 'video' ? <Clapperboard size={28} /> : <ImageIcon size={28} />}
                  </div>
                )}
                <div className="absolute left-2 top-2">
                  <Badge tone="gold">{c.status}</Badge>
                </div>
              </div>
              <div className="p-3">
                <p className="line-clamp-2 text-xs text-ink">{truncate(c.prompt, 90)}</p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-[11px] text-faint">{timeAgo(c.created_at)}</span>
                  <span className="flex gap-1 opacity-0 transition group-hover:opacity-100">
                    {c.media_url && (
                      <a
                        href={c.media_url}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={t('creations.download')}
                        className="rounded-lg p-1.5 text-muted hover:bg-elevated hover:text-ink"
                      >
                        <Download size={14} aria-hidden />
                      </a>
                    )}
                    <button
                      type="button"
                      aria-label={t('creations.share')}
                      onClick={() => {
                        void navigator.clipboard
                          .writeText(c.media_url ?? window.location.href)
                          .then(() => toast(t('common.copied'), 'success'));
                      }}
                      className="rounded-lg p-1.5 text-muted hover:bg-elevated hover:text-ink"
                    >
                      <Share2 size={14} aria-hidden />
                    </button>
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
