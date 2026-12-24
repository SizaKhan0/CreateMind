import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from './AuthLayout';
import { useI18n } from '../../lib/i18n';
import { getSupabase } from '../../lib/supabase';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Field';
import { useToast } from '../../components/ui/Toast';

export default function Signup() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError(t('auth.error.weakPassword'));
      return;
    }
    if (password !== confirm) {
      setError(t('auth.error.mismatch'));
      return;
    }
    setLoading(true);
    const { data, error: err } = await getSupabase().auth.signUp({
      email,
      password,
      options: {
        data: { display_name: displayName.trim() || null },
        emailRedirectTo: import.meta.env.VITE_AUTH_REDIRECT_URL || undefined,
      },
    });
    setLoading(false);
    if (err) {
      setError(err.message.includes('already registered') ? t('auth.error.emailTaken') : err.message);
      return;
    }
    // If email confirmation is disabled on the project, a session comes back
    // immediately — go straight to the app; otherwise send to verify screen.
    if (data.session) {
      toast(t('common.success'), 'success');
      navigate('/', { replace: true });
    } else {
      navigate('/verify-email', { state: { email } });
    }
  };

  return (
    <AuthLayout
      title={t('auth.signup.title')}
      subtitle={t('auth.signup.subtitle')}
      footer={
        <>
          {t('auth.haveAccount')}{' '}
          <Link to="/login" className="font-semibold text-gold-400 underline">
            {t('nav.login')}
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Input
          label={t('auth.displayName')}
          name="name"
          autoComplete="name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          maxLength={60}
        />
        <Input
          label={t('auth.email')}
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
        />
        <Input
          label={t('auth.password')}
          type="password"
          name="new-password"
          autoComplete="new-password"
          required
          minLength={8}
          hint={t('auth.error.weakPassword')}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Input
          label={t('auth.confirmPassword')}
          type="password"
          name="confirm-password"
          autoComplete="new-password"
          required
          minLength={8}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />

        {error && (
          <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">
            {error}
          </p>
        )}

        <Button type="submit" loading={loading} className="w-full" size="lg">
          {t('nav.signup')}
        </Button>
      </form>
    </AuthLayout>
  );
}
