import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Palette, Lock, Info, LogOut, ShieldCheck } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useTheme } from '../lib/theme';
import { useAuth } from '../hooks/useAuth';
import { getSupabase } from '../lib/supabase';
import type { Locale, ThemeMode } from '../lib/types';
import { Button } from '../components/ui/Button';
import { Card, Badge } from '../components/ui/Primitives';
import { useToast } from '../components/ui/Toast';
import { cn } from '../lib/utils';

const USERNAME_RE = /^[a-z0-9_]{3,30}$/;

export default function Settings() {
  const { t, locale, setLocale } = useI18n();
  const { theme, setTheme } = useTheme();
  const { user, profile, isAdmin, refresh, signOut } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setPasswordSaving] = useState(false);

  // Sync local state once profile loads.
  const [synced, setSynced] = useState(false);
  if (profile && !synced) {
    setSynced(true);
    setDisplayName(profile.display_name ?? '');
    setUsername(profile.username ?? '');
  }

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    if (username && !USERNAME_RE.test(username)) {
      setProfileError(t('settings.usernameHint'));
      return;
    }
    if (!user) return;
    setSavingProfile(true);
    const { error } = await getSupabase()
      .from('profiles')
      .update({
        display_name: displayName.trim() || null,
        username: username.trim() || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id);
    setSavingProfile(false);
    if (error) {
      setProfileError(error.message.includes('username') ? t('settings.usernameHint') : error.message);
      return;
    }
    await refresh();
    toast(t('settings.profileSaved'), 'success');
  };

  const savePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast(t('auth.error.weakPassword'), 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast(t('auth.error.mismatch'), 'error');
      return;
    }
    setPasswordSaving(true);
    const { error } = await getSupabase().auth.updateUser({ password: newPassword });
    setPasswordSaving(false);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    setNewPassword('');
    setConfirmPassword('');
    toast(t('settings.passwordUpdated'), 'success');
  };

  const savePreference = async (patch: { locale?: Locale; theme?: ThemeMode }) => {
    if (!user) return;
    try {
      await getSupabase()
        .from('profiles')
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('id', user.id);
    } catch {
      /* preference persists locally even if remote sync fails */
    }
    await refresh();
  };

  return (
    <div className="mx-auto max-w-3xl animate-fade-up space-y-5">
      <header>
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-ink sm:text-3xl">
          <User className="text-gold-400" aria-hidden />
          {t('settings.title')}
        </h1>
        <p className="mt-1 text-sm text-muted">{user?.email}</p>
        {isAdmin && (
          <span className="mt-2 inline-flex items-center gap-1.5">
            <Badge tone="gold">
              <ShieldCheck size={11} aria-hidden /> {t('admin.roles.admin')}
            </Badge>
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="text-xs font-semibold text-gold-400 underline"
            >
              {t('nav.admin')}
            </button>
          </span>
        )}
      </header>

      {/* Profile */}
      <Card>
        <h2 className="mb-4 flex items-center gap-2 font-display text-base font-bold text-ink">
          <User size={17} className="text-gold-400" aria-hidden />
          {t('settings.profile')}
        </h2>
        <form onSubmit={saveProfile} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="settings-display" className="block text-sm font-medium text-ink">
                {t('auth.displayName')}
              </label>
              <input
                id="settings-display"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={60}
                className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-gold-500/60 focus:outline-none focus:ring-2 focus:ring-gold-500/20"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="settings-username" className="block text-sm font-medium text-ink">
                {t('settings.username')}
              </label>
              <input
                id="settings-username"
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase())}
                maxLength={30}
                pattern="[a-z0-9_]{3,30}"
                aria-describedby="settings-username-hint"
                className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-gold-500/60 focus:outline-none focus:ring-2 focus:ring-gold-500/20"
              />
              <p id="settings-username-hint" className="text-xs text-muted">
                {t('settings.usernameHint')}
              </p>
            </div>
          </div>
          {profileError && (
            <p role="alert" className="text-sm text-danger">
              {profileError}
            </p>
          )}
          <Button type="submit" loading={savingProfile}>
            {savingProfile ? t('common.saving') : t('common.save')}
          </Button>
        </form>
      </Card>

      {/* Appearance & language */}
      <Card>
        <h2 className="mb-4 flex items-center gap-2 font-display text-base font-bold text-ink">
          <Palette size={17} className="text-gold-400" aria-hidden />
          {t('settings.appearance')} · {t('settings.language')}
        </h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-ink">{t('settings.appearance')}</legend>
            <div className="flex gap-2">
              {(['dark', 'light'] as ThemeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={theme === mode}
                  onClick={() => {
                    setTheme(mode);
                    void savePreference({ theme: mode });
                  }}
                  className={cn(
                    'h-10 flex-1 rounded-xl border text-sm font-semibold transition',
                    theme === mode
                      ? 'border-gold-500 bg-gold-500/15 text-gold-400'
                      : 'border-border text-muted hover:text-ink',
                  )}
                >
                  {t(mode === 'dark' ? 'common.theme.dark' : 'common.theme.light')}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-ink">{t('settings.language')}</legend>
            <div className="flex gap-2">
              {(['en', 'bn'] as Locale[]).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  aria-pressed={locale === loc}
                  onClick={() => {
                    setLocale(loc);
                    void savePreference({ locale: loc });
                  }}
                  className={cn(
                    'h-10 flex-1 rounded-xl border text-sm font-semibold transition',
                    locale === loc
                      ? 'border-gold-500 bg-gold-500/15 text-gold-400'
                      : 'border-border text-muted hover:text-ink',
                  )}
                >
                  {loc === 'en' ? 'English' : 'বাংলা'}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
      </Card>

      {/* Security */}
      <Card>
        <h2 className="mb-4 flex items-center gap-2 font-display text-base font-bold text-ink">
          <Lock size={17} className="text-gold-400" aria-hidden />
          {t('settings.changePassword')}
        </h2>
        <form onSubmit={savePassword} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="settings-new-pass" className="block text-sm font-medium text-ink">
                {t('settings.newPassword')}
              </label>
              <input
                id="settings-new-pass"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-gold-500/60 focus:outline-none focus:ring-2 focus:ring-gold-500/20"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="settings-confirm-pass" className="block text-sm font-medium text-ink">
                {t('auth.confirmPassword')}
              </label>
              <input
                id="settings-confirm-pass"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-gold-500/60 focus:outline-none focus:ring-2 focus:ring-gold-500/20"
              />
            </div>
          </div>
          <Button type="submit" variant="secondary" loading={savingPassword}>
            {t('settings.changePassword')}
          </Button>
        </form>
      </Card>

      {/* About / logout */}
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-sm text-muted">
          <Info size={15} aria-hidden />
          {t('settings.version', { n: '0.1.0' })} · {t('app.tagline')}
        </div>
        <Button
          variant="danger"
          onClick={() => {
            if (window.confirm(t('auth.logout.confirm'))) {
              void signOut().then(() => navigate('/login'));
            }
          }}
        >
          <LogOut size={15} aria-hidden />
          {t('nav.logout')}
        </Button>
      </Card>
    </div>
  );
}
