import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../../components/Logo';
import { useI18n } from '../../lib/i18n';

/** Shared chrome for login / signup / reset screens. */
export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <div className="hero-glow flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <Link to="/login" className="mb-6" aria-label="CreateMind home">
        <Logo onDark />
      </Link>
      <div className="w-full max-w-md animate-fade-up rounded-3xl border border-border bg-surface/90 p-6 shadow-2xl shadow-black/30 backdrop-blur sm:p-8">
        <h1 className="font-display text-2xl font-bold text-ink">{title}</h1>
        <p className="mt-1 text-sm text-muted">{subtitle}</p>
        <div className="mt-6">{children}</div>
        {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
      </div>
      <p className="mt-6 text-center text-xs text-faint">{t('app.tagline')}</p>
    </div>
  );
}
