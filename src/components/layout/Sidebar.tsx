import { NavLink } from 'react-router-dom';
import { Sun, Moon, Crown } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { useTheme } from '../../lib/theme';
import { useAuth } from '../../hooks/useAuth';
import { Logo } from '../Logo';
import { mainNav, adminNavItem } from './navItems';
import { cn } from '../../lib/utils';

/** Fixed desktop sidebar matching the design reference. */
export function Sidebar() {
  const { t } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const { isAdmin } = useAuth();

  const items = isAdmin ? [...mainNav, adminNavItem] : mainNav;

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-border bg-surface lg:flex">
      <div className="flex h-16 items-center px-5">
        <Logo />
      </div>

      <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto px-3 py-2 scrollbar-thin">
        {items.map(({ to, labelKey, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-gold-gradient text-navy-950 shadow-lg shadow-gold-500/15'
                  : 'text-muted hover:bg-elevated hover:text-ink',
              )
            }
          >
            <Icon size={18} aria-hidden />
            {t(labelKey)}
          </NavLink>
        ))}
      </nav>

      {/* Upgrade banner — links to the real Plans page */}
      <div className="mx-3 mb-3 rounded-2xl border border-gold-500/25 bg-gradient-to-b from-gold-500/10 to-transparent p-4 text-center">
        <Crown size={22} className="mx-auto text-gold-400" aria-hidden />
        <p className="mt-1.5 font-display text-sm font-semibold text-gold-300">
          {t('plans.premium.title')} · {t('nav.plans')}
        </p>
        <p className="mt-0.5 text-xs text-muted">{t('home.plansBanner.desc')}</p>
        <NavLink
          to="/plans"
          className="mt-3 inline-flex h-9 w-full items-center justify-center rounded-xl bg-gold-gradient text-xs font-bold text-navy-950 transition hover:brightness-105"
        >
          {t('home.plansBanner.cta')}
        </NavLink>
      </div>

      {/* Theme toggle — the "Light / Dark" control from the reference */}
      <button
        type="button"
        onClick={toggleTheme}
        aria-pressed={theme === 'light'}
        className="mx-3 mb-4 flex h-11 items-center justify-between rounded-xl border border-border bg-surface-2 px-4 text-sm font-medium text-ink transition hover:border-gold-500/40"
      >
        <span className="flex items-center gap-2">
          {theme === 'dark' ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}
          {theme === 'dark' ? t('common.theme.light') : t('common.theme.dark')}
        </span>
        <span
          aria-hidden
          className={cn(
            'relative h-5 w-9 rounded-full transition-colors',
            theme === 'dark' ? 'bg-navy-500' : 'bg-gold-500',
          )}
        >
          <span
            className={cn(
              'absolute top-0.5 size-4 rounded-full bg-white transition-all',
              theme === 'dark' ? 'left-0.5' : 'left-4.5',
            )}
          />
        </span>
      </button>
    </aside>
  );
}
