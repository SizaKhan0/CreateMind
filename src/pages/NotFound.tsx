import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-bg px-6 text-center">
      <Compass size={40} className="text-gold-400" aria-hidden />
      <h1 className="mt-4 font-display text-3xl font-bold text-ink">404</h1>
      <p className="mt-2 text-muted">This page does not exist.</p>
      <Link
        to="/"
        className="mt-6 inline-flex h-11 items-center rounded-xl bg-gold-gradient px-6 text-sm font-bold text-navy-950"
      >
        Go home
      </Link>
    </div>
  );
}
