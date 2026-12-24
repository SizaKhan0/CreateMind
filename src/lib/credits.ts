/**
 * Pure credit-accounting helpers shared by UI and tests.
 * The authoritative accounting lives in the database function
 * `public.consume_credits(...)` — these helpers only mirror its rules for
 * display and pre-flight validation so the UI can give early feedback.
 */

export interface CreditCheck {
  ok: boolean;
  reason?: 'insufficient' | 'premium_required' | 'unknown_model';
  shortfall?: number;
}

/** Returns whether the balance covers `cost` (costs are always >= 0). */
export function hasEnoughCredits(balance: number, cost: number): boolean {
  if (!Number.isFinite(balance) || !Number.isFinite(cost)) return false;
  if (cost < 0) return false;
  return balance >= cost;
}

/**
 * Pre-flight check before performing a billable operation.
 * Failed operations must never charge — this check only prevents obvious
 * no-go requests; the database re-validates atomically.
 */
export function checkCanAfford(input: {
  balance: number;
  cost: number;
  requiresPremium?: boolean;
  isPremium?: boolean;
}): CreditCheck {
  if (input.requiresPremium && !input.isPremium) {
    return { ok: false, reason: 'premium_required' };
  }
  if (!hasEnoughCredits(input.balance, input.cost)) {
    return {
      ok: false,
      reason: 'insufficient',
      shortfall: Math.max(0, input.cost - input.balance),
    };
  }
  return { ok: true };
}

/** Balance after a successful charge — never below zero. */
export function applyCharge(balance: number, cost: number): number {
  return Math.max(0, balance - Math.max(0, cost));
}

/** Signed adjustment preview (admin credit adjustment). Clamped at zero. */
export function previewAdjustment(balance: number, delta: number): number {
  return Math.max(0, balance + delta);
}

/** Human friendly credit formatting: 1250 -> "1,250". */
export function formatCredits(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return Math.round(n).toLocaleString('en-US');
}
