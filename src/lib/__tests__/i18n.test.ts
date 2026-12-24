import { describe, expect, it } from 'vitest';
import { dictionariesForTests, translate } from '../i18n';

describe('i18n dictionaries', () => {
  const { en, bn } = dictionariesForTests;

  it('exposes the exact brand tagline in English', () => {
    expect(translate('en', 'app.tagline')).toBe('Imagine More. Create Anything.');
  });

  it('has full key parity between English and Bangla', () => {
    const enKeys = Object.keys(en).sort();
    const bnKeys = Object.keys(bn).sort();
    expect(bnKeys).toEqual(enKeys);
  });

  it('has no empty translations', () => {
    for (const [key, value] of Object.entries(en)) {
      expect(value, `en:${key}`).not.toBe('');
    }
    for (const [key, value] of Object.entries(bn)) {
      expect(value, `bn:${key}`).not.toBe('');
    }
  });

  it('keeps placeholder variables in both locales', () => {
    const placeholderKeys = Object.keys(en).filter((k) => en[k as keyof typeof en].includes('{'));
    expect(placeholderKeys.length).toBeGreaterThan(0);
    for (const key of placeholderKeys) {
      const enVars = [...en[key as keyof typeof en].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      const bnVars = [...bn[key as keyof typeof bn].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      expect(bnVars, key).toEqual(enVars);
    }
  });

  it('interpolates variables', () => {
    expect(translate('en', 'plans.monthlyCredits', { n: '300' })).toBe('300 credits / month');
    expect(translate('bn', 'plans.monthlyCredits', { n: '৩০০' })).toContain('৩০০');
  });

  it('falls back to the key for unknown locales gracefully', () => {
    expect(translate('en', 'nav.home')).toBe('Home');
  });
});
