import { NavLink } from 'react-router-dom';
import { useI18n } from '../../lib/i18n';
import { mainNav } from './navItems';
import { cn } from '../../lib/utils';

/** Mobile bottom navigation, mirroring the phone layout in the reference. */
export function MobileNav() {
  const { t } = useI18n();

  // Bottom bar shows the 5 primary destinations; "More" opens Settings
  // (which contains profile, plans link, language, theme and logout).
  const items = [
    mainNav[0], // Home
    mainNav[1], // Chat
    mainNav[2], // Image
    mainNav[3], // Video
    { to: '/settings', labelKey: 'nav.more' as const, icon: mainNav[6].icon },
  ];

  return (
    <nav
      aria-label="Mobile"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="mx-auto flex max-w-lg items-stretch">
        {items.map(({ to, labelKey, icon: Icon }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-0.5 px-1 py-2 text-[10px] font-medium transition-colors',
                  isActive ? 'text-gold-400' : 'text-muted',
                )
              }
            >
              <Icon size={20} aria-hidden />
              {t(labelKey)}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
