import { useCallback, useEffect, useState } from 'react';
import { getSupabase } from '../lib/supabase';
import type { ModelCatalogItem, ModelModality, ProviderStatus } from '../lib/types';
import { fetchProviderStatus } from '../lib/chat/api';

/** Enabled models for a modality, plus server provider-config status. */
export function useModels(modality: ModelModality) {
  const [models, setModels] = useState<ModelCatalogItem[]>([]);
  const [providers, setProviders] = useState<ProviderStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [modelsRes, status] = await Promise.all([
        getSupabase()
          .from('model_catalog')
          .select('*')
          .eq('enabled', true)
          .eq('modality', modality)
          .order('sort_order', { ascending: true }),
        fetchProviderStatus().catch(() => null),
      ]);
      if (modelsRes.error) setError(modelsRes.error.message);
      else setModels((modelsRes.data as ModelCatalogItem[]) ?? []);
      setProviders(status);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load models');
    } finally {
      setLoading(false);
    }
  }, [modality]);

  useEffect(() => {
    void load();
  }, [load]);

  const isConfigured = useCallback(
    (model: ModelCatalogItem): boolean => {
      if (model.provider === 'webllm') return false; // browser-local GPU inference is intentionally disabled
      return providers?.providers?.[model.provider]?.configured === true;
    },
    [providers],
  );

  return { models, providers, loading, error, reload: load, isConfigured };
}
