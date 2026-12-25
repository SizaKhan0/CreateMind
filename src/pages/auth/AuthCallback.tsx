import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '../../lib/i18n';
import { getSupabase } from '../../lib/supabase';
import { Spinner } from '../../components/ui/Primitives';

/**
 * OAuth / magic-link / recovery callback.
 *
 * Supabase's PKCE client (detectSessionInUrl) exchanges `?code=` during
 * initialization — awaiting getSession() therefore waits for that exchange.
 * We then route:
 *   - PASSWORD_RECOVERY event or type=recovery marker -> /reset-password
 *   - signed in -> /
 *   - failure   -> /login with an error notice
 */
export default function AuthCallback() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    const supabase = getSupabase();
    let finished = false;
    let recoverySeen = false;
    const finish = (path: string) => {
      if (finished) return;
      finished = true;
      navigate(path, { replace: true });
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        recoverySeen = true;
        finish('/reset-password');
      }
    });

    void (async () => {
      try {
        const url = new URL(window.location.href);
        const markers = `${url.search}${url.hash}`;
        const wantsRecovery = markers.includes('recovery') || markers.includes('type=recovery');

        // Waits for the automatic PKCE code exchange (if ?code= is present).
        const { data, error } = await supabase.auth.getSession();

        if (data.session) {
          finish(wantsRecovery || recoverySeen ? '/reset-password' : '/');
          return;
        }

        // Manual fallback exchange (e.g. when the client did not auto-exchange).
        const code = url.searchParams.get('code');
        if (code) {
          const { error: exchangeErr } = await supabase.auth.exchangeCodeForSession(code);
          if (!exchangeErr) {
            finish(wantsRecovery ? '/reset-password' : '/');
            return;
          }
        }

        if (error || url.searchParams.has('error') || url.searchParams.has('error_description')) {
          setFailed(true);
          return;
        }
        finish('/login');
      } catch {
        setFailed(true);
      }
    })();

    return () => subscription.unsubscribe();
  }, [navigate]);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg px-6 text-center">
      {failed ? (
        <>
          <p role="alert" className="text-sm text-danger">
            {t('common.error')}
          </p>
          <button
            type="button"
            onClick={() => navigate('/login', { replace: true })}
            className="font-semibold text-gold-400 underline"
          >
            {t('nav.login')}
          </button>
        </>
      ) : (
        <Spinner label={t('auth.redirecting')} />
      )}
    </div>
  );
}
