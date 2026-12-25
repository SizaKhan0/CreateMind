import { cn } from '../lib/utils';

/**
 * CreateMind brand mark — gold orbital ring with a sparkle, matching the
 * design reference. Pure SVG so it stays crisp and weighs nothing.
 */
export function LogoMark({ className, size = 28 }: { className?: string; size?: number }) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      className={cn('shrink-0', className)}
      role="img"
      aria-label="CreateMind logo"
    >
      <defs>
        <linearGradient id="cm-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f6dcae" />
          <stop offset="55%" stopColor="#edc189" />
          <stop offset="100%" stopColor="#d99a5e" />
        </linearGradient>
      </defs>
      {/* Orbital ring */}
      <path
        d="M38 14.5A17 17 0 1 0 41.5 27"
        fill="none"
        stroke="url(#cm-gold)"
        strokeWidth="5"
        strokeLinecap="round"
      />
      {/* Inner swoosh */}
      <path
        d="M30 24c-4.5 0-8-3-8-7"
        fill="none"
        stroke="url(#cm-gold)"
        strokeWidth="3.4"
        strokeLinecap="round"
        opacity="0.9"
      />
      {/* Sparkle */}
      <path
        d="M35.5 8.5l1.35 3.15L40 13l-3.15 1.35L35.5 17.5l-1.35-3.15L31 13l3.15-1.35z"
        fill="url(#cm-gold)"
      />
    </svg>
  );
}

export function Logo({
  className,
  compact = false,
  onDark = false,
}: {
  className?: string;
  compact?: boolean;
  /** Force light wordmark text (for permanently dark surfaces). */
  onDark?: boolean;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      {!compact && (
        <span className="font-display text-lg font-bold tracking-tight">
          <span className={onDark ? 'text-cream-50' : 'text-ink'}>Create</span>
          <span className="text-gold-gradient">Mind</span>
        </span>
      )}
    </span>
  );
}
