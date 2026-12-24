import { describe, expect, it } from 'vitest';
import { applyCharge, checkCanAfford, formatCredits, hasEnoughCredits, previewAdjustment } from '../credits';

describe('credit helpers', () => {
  describe('hasEnoughCredits', () => {
    it('allows spending within balance', () => {
      expect(hasEnoughCredits(10, 3)).toBe(true);
      expect(hasEnoughCredits(10, 10)).toBe(true);
    });

    it('blocks spending above balance', () => {
      expect(hasEnoughCredits(9, 10)).toBe(false);
      expect(hasEnoughCredits(0, 1)).toBe(false);
    });

    it('treats free operations as affordable', () => {
      expect(hasEnoughCredits(0, 0)).toBe(true);
    });

    it('rejects negative or non-finite inputs', () => {
      expect(hasEnoughCredits(10, -1)).toBe(false);
      expect(hasEnoughCredits(Number.NaN, 1)).toBe(false);
      expect(hasEnoughCredits(1, Number.POSITIVE_INFINITY)).toBe(false);
    });
  });

  describe('checkCanAfford', () => {
    it('passes when the balance covers the cost', () => {
      expect(checkCanAfford({ balance: 5, cost: 5 })).toEqual({ ok: true });
    });

    it('reports the shortfall when funds are low', () => {
      const result = checkCanAfford({ balance: 4, cost: 10 });
      expect(result).toEqual({ ok: false, reason: 'insufficient', shortfall: 6 });
    });

    it('gates premium models regardless of balance', () => {
      expect(checkCanAfford({ balance: 100, cost: 1, requiresPremium: true, isPremium: false })).toEqual({
        ok: false,
        reason: 'premium_required',
      });
      expect(checkCanAfford({ balance: 100, cost: 1, requiresPremium: true, isPremium: true })).toEqual({
        ok: true,
      });
    });
  });

  describe('applyCharge', () => {
    it('subtracts the cost', () => {
      expect(applyCharge(10, 4)).toBe(6);
    });

    it('never goes negative', () => {
      expect(applyCharge(3, 10)).toBe(0);
      expect(applyCharge(3, -5)).toBe(3);
    });
  });

  describe('previewAdjustment', () => {
    it('adds positive adjustments', () => {
      expect(previewAdjustment(5, 100)).toBe(105);
    });

    it('clamps negative adjustments at zero', () => {
      expect(previewAdjustment(5, -100)).toBe(0);
      expect(previewAdjustment(50, -20)).toBe(30);
    });
  });

  describe('formatCredits', () => {
    it('formats with thousands separators', () => {
      expect(formatCredits(1250)).toBe('1,250');
      expect(formatCredits(0)).toBe('0');
    });

    it('falls back to 0 for invalid input', () => {
      expect(formatCredits(Number.NaN)).toBe('0');
    });
  });
});
