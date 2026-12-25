import { describe, expect, it } from 'vitest';
import { PROVIDERS, getProvider, providerEnvNames } from '../providers';

describe('provider registry', () => {
  it('contains the adapters deployed by the edge function', () => {
    const ids = PROVIDERS.map((p) => p.id);
    expect(ids).toContain('groq');
    expect(ids).toContain('openrouter');
    expect(ids).toContain('mistral');
    expect(ids).toContain('openai-compatible');
    expect(ids).toContain('ollama');
    expect(ids).not.toContain('cloudflare');
    expect(ids).toContain('mock');
  });

  it('never claims a provider is free unless verified', () => {
    // Verification status must be explicitly true — default assumption is false.
    for (const p of PROVIDERS) {
      if (p.id !== 'mock') expect(p.freeTierVerified).toBe(false);
    }
  });

  it('marks the mock provider as development-only in its notes', () => {
    const mock = getProvider('mock');
    expect(mock?.notes.toLowerCase()).toContain('development only');
  });

  it('resolves secret env var names per provider', () => {
    expect(providerEnvNames('groq')).toEqual({ key: 'AI_KEY_GROQ', base: 'AI_BASE_GROQ' });
    // Registry-driven so it always matches the edge function's env reads.
    expect(providerEnvNames('openai-compatible')).toEqual({
      key: 'AI_KEY_CUSTOM',
      base: 'AI_BASE_CUSTOM',
    });
    expect(providerEnvNames('ollama')).toEqual({ key: 'AI_KEY_OLLAMA', base: 'AI_BASE_OLLAMA' });
    expect(providerEnvNames('mock')).toEqual({ key: 'ENABLE_MOCK_PROVIDER', base: '' });
  });

  it('looks up providers by id and returns undefined for unknown ones', () => {
    expect(getProvider('groq')?.label).toBe('Groq');
    expect(getProvider('ollama')?.freeTierVerified).toBe(false);
    expect(getProvider('nope')).toBeUndefined();
  });
});
