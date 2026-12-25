import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Bell, Globe, LogOut, ShieldCheck, X } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { useAuth } from '../../hooks/useAuth';
import { getSupabase } from '../../lib/supabase';
import { mainNav, adminNavItem } from './navItems';
import { truncate, timeAgo, cn } from '../../lib/utils';
import type { UsageEvent } from '../../lib/types';

/** Top bar: global search, language switcher, activity bell, account menu. */
export function Topbar({ onMenuClick }: { onMenuClick?: () => void }) {
  const { t, locale, setLocale } = useI18n();
  const { user, profile, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border bg-bg/85 px-3 backdrop-blur-md sm:gap-3 sm:px-5">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label="Open menu"
        className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border text-ink lg:hidden"
      >
        ☰
      </button>

      <GlobalSearch />

      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        {/* Language switcher */}
        <div className="relative">
          <label className="sr-only" htmlFor="lang-switch">
            {t('common.language')}
          </label>
          <select
            id="lang-switch"
            value={locale}
            onChange={(e) => setLocale(e.target.value as 'en' | 'bn')}
            className="h-10 appearance-none rounded-xl border border-border bg-surface pl-9 pr-3 text-sm font-medium text-ink"
          >
            <option value="en">EN</option>
            <option value="bn">বাংলা</option>
          </select>
          <Globe size={16} aria-hidden className="pointer-events-none absolute left-3 top-3 text-muted" />
        </div>

        <NotificationsBell />

        {/* Account menu */}
        <div className="group relative">
          <button
            type="button"
            aria-label={t('nav.profile')}
            onClick={() => navigate('/settings')}
            className="flex size-10 items-center justify-center rounded-full bg-gold-gradient font-display text-sm font-bold text-navy-950"
          >
            {(profile?.display_name || profile?.username || user?.email || '?').charAt(0).toUpperCase()}
          </button>
        </div>

        {user && (
          <button
            type="button"
            onClick={() => void signOut().then(() => navigate('/login'))}
            aria-label={t('nav.logout')}
            title={t('nav.logout')}
            className="hidden size-10 items-center justify-center rounded-xl text-muted transition hover:bg-elevated hover:text-danger sm:flex"
          >
            <LogOut size={17} aria-hidden />
          </button>
        )}

        {/* Admin shortcut visible only after server-side role check passes */}
        {isAdmin && (
          <button
            type="button"
            onClick={() => navigate('/admin')}
            aria-label={t('nav.admin')}
            title={t('nav.admin')}
            className="hidden size-10 items-center justify-center rounded-xl text-gold-400 transition hover:bg-gold-500/10 sm:flex"
          >
            <ShieldCheck size={18} aria-hidden />
          </button>
        )}
      </div>
    </header>
  );
}

/* ----------------------------- Global search ----------------------------- */

interface SearchResults {
  pages: Array<{ to: string; label: string }>;
  conversations: Array<{ to: string; label: string }>;
}

function GlobalSearch() {
  const { t, locale } = useI18n();
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults | null>(null);
  const [open, setOpen] = useState(false);
  const [debounced, setDebounced] = useState('');
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(query.trim()), 250);
    return () => window.clearTimeout(id);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      if (debounced.length < 2 || !user) {
        setResults(null);
        return;
      }
      const q = debounced.toLowerCase();
      const pages: SearchResults['pages'] = [
        ...mainNav.map((n) => ({ to: n.to, label: t(n.labelKey) })),
        ...(isAdmin ? [{ to: adminNavItem.to, label: t(adminNavItem.labelKey) }] : []),
      ]
        .filter((p) => p.label.toLowerCase().includes(q))
        .map((p) => ({ to: p.to, label: p.label }));

      let conversations: SearchResults['conversations'] = [];
      try {
        const { data } = await getSupabase()
          .from('conversations')
          .select('id, title')
          .ilike('title', `%${debounced.replace(/[%_]/g, '')}%`)
          .order('updated_at', { ascending: false })
          .limit(5);
        conversations = (data ?? []).map((c) => ({
          to: `/chat?c=${c.id}`,
          label: truncate(c.title, 40),
        }));
      } catch {
        /* conversations search is best-effort */
      }
      if (!cancelled) setResults({ pages, conversations });
    }
    void run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced, user, locale, isAdmin]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const go = (to: string) => {
    setOpen(false);
    setQuery('');
    navigate(to);
  };

  const total = results ? results.pages.length + results.conversations.length : 0;

  return (
    <div ref={boxRef} className="relative w-full max-w-xl">
      <Search size={17} aria-hidden className="pointer-events-none absolute left-3.5 top-3 text-muted" />
      <input
        type="search"
        role="combobox"
        aria-expanded={open && !!results}
        aria-controls="global-search-results"
        aria-label={t('common.search')}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder={t('common.search')}
        className="h-10 w-full rounded-xl border border-border bg-surface pl-10 pr-9 text-sm text-ink placeholder:text-faint focus:border-gold-500/50 focus:outline-none focus:ring-2 focus:ring-gold-500/20"
      />
      {query && (
        <button
          type="button"
          aria-label={t('common.close')}
          onClick={() => setQuery('')}
          className="absolute right-2.5 top-2.5 text-muted hover:text-ink"
        >
          <X size={16} aria-hidden />
        </button>
      )}

      {open && results && (
        <div
          id="global-search-results"
          role="listbox"
          className="absolute inset-x-0 top-12 z-50 max-h-80 overflow-y-auto rounded-xl border border-border bg-elevated p-2 shadow-2xl scrollbar-thin"
        >
          {total === 0 && (
            <p className="px-3 py-4 text-sm text-muted">{t('search.noResults', { q: debounced })}</p>
          )}
          {results.pages.length > 0 && (
            <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-faint">
              {t('search.pages')}
            </p>
          )}
          {results.pages.map((p) => (
            <button
              key={p.to}
              type="button"
              role="option"
              onClick={() => go(p.to)}
              className="block w-full rounded-lg px-3 py-2 text-left text-sm text-ink hover:bg-surface-2"
            >
              {p.label}
            </button>
          ))}
          {results.conversations.length > 0 && (
            <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-faint">
              {t('search.conversations')}
            </p>
          )}
          {results.conversations.map((c) => (
            <button
              key={c.to}
              type="button"
              role="option"
              onClick={() => go(c.to)}
              className="block w-full rounded-lg px-3 py-2 text-left text-sm text-ink hover:bg-surface-2"
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* --------------------------- Notifications bell --------------------------- */

function NotificationsBell() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [events, setEvents] = useState<UsageEvent[] | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  useEffect(() => {
    if (!open || !user || events) return;
    void getSupabase()
      .from('usage_events')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(6)
      .then(({ data }) => setEvents((data as UsageEvent[]) ?? []));
  }, [open, user, events]);

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        aria-label={t('notifications.title')}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="relative flex size-10 items-center justify-center rounded-xl text-muted transition hover:bg-elevated hover:text-ink"
      >
        <Bell size={18} aria-hidden />
        {events && events.length > 0 && (
          <span aria-hidden className="absolute right-2.5 top-2.5 size-2 rounded-full bg-danger" />
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-72 rounded-xl border border-border bg-elevated p-2 shadow-2xl">
          <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-faint">
            {t('notifications.title')}
          </p>
          {events === null && <p className="px-3 py-3 text-sm text-muted">{t('common.loading')}</p>}
          {events?.length === 0 && (
            <p className="px-3 py-3 text-sm text-muted">{t('notifications.empty')}</p>
          )}
          {events?.map((ev) => (
            <div key={ev.id} className="flex items-start gap-2 rounded-lg px-3 py-2 text-sm">
              <span className={cn('mt-1.5 size-1.5 shrink-0 rounded-full', ev.status === 'success' ? 'bg-success' : 'bg-danger')} />
              <div className="min-w-0">
                <p className="truncate text-ink">
                  {ev.credits > 0
                    ? t('notifications.creditUsed', { n: ev.credits })
                    : ev.action}
                  {ev.model_key ? ` · ${ev.model_key}` : ''}
                </p>
                <p className="text-xs text-faint">{timeAgo(ev.created_at)}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
