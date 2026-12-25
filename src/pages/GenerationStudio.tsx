import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, AlertTriangle, Info, Zap } from 'lucide-react';
import { useI18n, type MessageKey } from '../lib/i18n';
import { useAuth } from '../hooks/useAuth';
import { useModels } from '../hooks/useModels';
import { formatCredits } from '../lib/credits';
import type { ModelModality } from '../lib/types';
import { Button } from '../components/ui/Button';
import { Textarea, Select } from '../components/ui/Field';
import { Badge, EmptyState, Spinner } from '../components/ui/Primitives';
import { useToast } from '../components/ui/Toast';

interface GenerationStudioProps {
  modality: Extract<ModelModality, 'image' | 'video'>;
  titleKey: MessageKey;
  subtitleKey: MessageKey;
  promptKey: MessageKey;
  placeholderKey: MessageKey;
  submitKey: MessageKey;
  part2Key: MessageKey;
  emptyKey: MessageKey;
}

/**
 * Functional prompt studio for image/video generation.
 *
 * Part 1 scope: the complete, validated, credit-aware interface wired to the
 * model catalog. The cloud generation workers + job queue arrive in Part 2 —
 * submitting performs a real availability check and reports the exact state
 * (never fakes a result).
 */
export function GenerationStudio({
  modality,
  titleKey,
  subtitleKey,
  promptKey,
  placeholderKey,
  submitKey,
  part2Key,
  emptyKey,
}: GenerationStudioProps) {
  const { t } = useI18n();
  const { profile } = useAuth();
  const { toast } = useToast();
  const { models, loading, isConfigured } = useModels(modality);

  const [prompt, setPrompt] = useState('');
  const [modelKey, setModelKey] = useState('');
  const [aspect, setAspect] = useState('1:1');
  const [attempted, setAttempted] = useState(false);

  // Default to the first available model so the form is ready to use.
  useEffect(() => {
    if (!modelKey && models.length > 0) setModelKey(models[0].model_key);
  }, [models, modelKey]);

  const selected = useMemo(() => models.find((m) => m.model_key === modelKey) ?? null, [models, modelKey]);
  const premiumLocked = !!selected?.requires_premium && profile?.plan_code !== 'premium';

  const onSubmit = () => {
    setAttempted(true);
    if (!prompt.trim()) {
      toast(t('common.required'), 'error');
      return;
    }
    if (!selected) {
      toast(emptyKey === 'image.empty' ? t('image.empty') : t('video.empty'), 'info');
      return;
    }
    if (!isConfigured(selected)) {
      toast(t('common.notConfigured'), 'error');
      return;
    }
    // Real availability attempt — the generation endpoint ships in Part 2, so
    // report the true state instead of pretending a job was created.
    toast(t(part2Key), 'info');
  };

  return (
    <div className="mx-auto max-w-3xl animate-fade-up">
      <header className="mb-6">
        <h1 className="flex items-center gap-2 font-display text-3xl font-bold text-ink">
          <Sparkles className="text-gold-400" aria-hidden />
          {t(titleKey)}
        </h1>
        <p className="mt-1 text-muted">{t(subtitleKey)}</p>
      </header>

      <div className="rounded-3xl border border-border bg-surface p-5 sm:p-6">
        {loading && <Spinner label={t('common.loading')} />}

        {!loading && models.length === 0 && (
          <EmptyState
            title={t(emptyKey)}
            description={t('chat.noModels.hint')}
            icon={<Sparkles size={30} />}
          />
        )}

        {!loading && models.length > 0 && (
          <div className="space-y-4">
            <Textarea
              label={t(promptKey)}
              placeholder={t(placeholderKey)}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              required
              error={attempted && !prompt.trim() ? t('common.required') : undefined}
              rows={4}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label={t('chat.selectModel')}
                value={modelKey}
                onChange={(e) => setModelKey(e.target.value)}
              >
                <option value="">—</option>
                {models.map((m) => (
                  <option key={m.model_key} value={m.model_key}>
                    {m.display_name} · {m.credit_cost}⚡
                  </option>
                ))}
              </Select>

              <Select label="Aspect ratio" value={aspect} onChange={(e) => setAspect(e.target.value)}>
                <option value="1:1">1:1 — Square</option>
                <option value="16:9">16:9 — Wide</option>
                <option value="9:16">9:16 — Portrait</option>
                <option value="4:3">4:3 — Classic</option>
              </Select>
            </div>

            {selected && (
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
                <Badge tone={isConfigured(selected) ? 'success' : 'danger'}>
                  {isConfigured(selected) ? t('common.ready') : t('common.notConfigured')}
                </Badge>
                {selected.requires_premium && <Badge tone="gold">{t('common.premium')}</Badge>}
                <span className="flex items-center gap-1">
                  <Zap size={14} className="text-gold-400" aria-hidden />
                  {t('chat.chargeInfo', { n: selected.credit_cost })}
                </span>
              </div>
            )}

            {premiumLocked && (
              <p className="rounded-xl border border-gold-500/30 bg-gold-500/10 px-4 py-3 text-sm text-ink">
                <AlertTriangle size={14} className="mr-1.5 inline text-gold-400" aria-hidden />
                {t('chat.error.balance')}{' '}
                <Link to="/plans" className="font-semibold text-gold-400 underline">
                  {t('plans.choosePremium')}
                </Link>
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={onSubmit} disabled={loading} size="lg">
                {t(submitKey)}
              </Button>
              <span className="text-xs text-faint">
                {selected ? `${t('common.credits')}: ${formatCredits(selected.credit_cost)}` : ''}
              </span>
            </div>

            <p className="flex items-start gap-2 rounded-xl border border-blue-accent/25 bg-blue-accent/5 px-4 py-3 text-xs leading-relaxed text-muted">
              <Info size={15} className="mt-0.5 shrink-0 text-blue-accent" aria-hidden />
              {t(part2Key)}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
