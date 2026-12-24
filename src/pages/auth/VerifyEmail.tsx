import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { useI18n } from '../../lib/i18n';
import { getSupabase } from '../../lib/supabase';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../components/ui/Toast';

export default function VerifyEmail() {
  const { t } = useI18n();
  const location = useLocation();
  const { toast } = useToast();
  const email = (location.state as { email?: string } | null)?.email;
  const [resending, setResending] = useState(false);

  const resend = async () => {
    if (!email) return;
    setResending(true);
    const { error } = await getSupabase().auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: import.meta.env.VITE_AUTH_REDIRECT_URL || undefined },
    });
    setResending(false);
    toast(error ? error.message : t('auth.verify.resend'), error ? 'error' : 'success');
  };

  return (
    <AuthLayout
      title={t('auth.verify.title')}
      subtitle={t('auth.verify.subtitle')}
      footer={
        <Link to="/login" className="font-semibold text-gold-400 underline">
          {t('nav.login')}
        </Link>
      }
    >
      <div className="flex flex-col items-center gap-4 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-gold-500/15">
          <MailCheck size={26} className="text-gold-400" aria-hidden />
        </span>
        {email && <p className="text-sm text-ink">{email}</p>}
        {email && (
          <Button variant="secondary" loading={resending} onClick={() => void resend()}>
            {t('auth.verify.resend')}
          </Button>
        )}
      </div>
    </AuthLayout>
  );
}
