import { NavLink } from 'react-router-dom';
import { X, Sun, Moon, LogOut } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import { useTheme } from '../../lib/theme';
import { useAuth } from '../../hooks/useAuth';
import { Logo } from '../Logo';
import { mainNav, adminNavItem } from './navItems';
import { cn } from '../../lib/utils';

/** Mobile slide-in menu (opened by the hamburger in the top bar). */
export function Drawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const { isAdmin, signOut } = useAuth();

  if (!open) return null;
  const items = isAdmin ? [...mainNav, adminNavItem] : mainNav;

  return (
    <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
      <div className="absolute inset-0 bg-navy-950/70" onClick={onClose} aria-hidden />
      <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-border bg-surface shadow-2xl">
        <div className="flex h-16 items-center justify-between px-5">
          <Logo />
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="flex size-9 items-center justify-center rounded-lg text-muted hover:bg-elevated"
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        <nav aria-label="Mobile menu" className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {items.map(({ to, labelKey, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={onClose}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium',
                  isActive
                    ? 'bg-gold-gradient text-navy-950'
                    : 'text-muted hover:bg-elevated hover:text-ink',
                )
              }
            >
              <Icon size={18} aria-hidden />
              {t(labelKey)}
            </NavLink>
          ))}
        </nav>

        <div className="space-y-1 border-t border-border p-3">
          <button
            type="button"
            onClick={() => {
              toggleTheme();
              onClose();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-muted hover:bg-elevated hover:text-ink"
          >
            {theme === 'dark' ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
            {theme === 'dark' ? t('common.theme.light') : t('common.theme.dark')}
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              void signOut();
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-danger hover:bg-danger/10"
          >
            <LogOut size={18} aria-hidden />
            {t('nav.logout')}
          </button>
        </div>
      </div>
    </div>
  );
}
