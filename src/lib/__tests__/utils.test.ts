import { describe, expect, it } from 'vitest';
import { cn, formatDate, timeAgo, titleFromMessage, truncate } from '../utils';

describe('utils', () => {
  describe('cn', () => {
    it('joins truthy class names', () => {
      expect(cn('a', false, 'b', undefined, null, 'c')).toBe('a b c');
      expect(cn()).toBe('');
    });
  });

  describe('truncate', () => {
    it('keeps short strings untouched', () => {
      expect(truncate('hello', 10)).toBe('hello');
    });

    it('collapses whitespace and adds an ellipsis', () => {
      expect(truncate('  a   very long message here  ', 12)).toBe('a very long…');
    });
  });

  describe('titleFromMessage', () => {
    it('derives a conversation title from the first message', () => {
      expect(titleFromMessage('How do solar panels work?')).toBe('How do solar panels work?');
    });

    it('falls back for empty input', () => {
      expect(titleFromMessage('')).toBe('New conversation');
      expect(titleFromMessage('   ')).toBe('New conversation');
    });

    it('respects the max length', () => {
      const title = titleFromMessage('x'.repeat(100), 20);
      expect(title.length).toBeLessThanOrEqual(20);
      expect(title.endsWith('…')).toBe(true);
    });
  });

  describe('timeAgo', () => {
    it('produces a relative label for a recent timestamp', () => {
      const recent = new Date(Date.now() - 120_000).toISOString();
      expect(timeAgo(recent)).toMatch(/minute/);
    });

    it('returns empty string for invalid input', () => {
      expect(timeAgo('not-a-date')).toBe('');
    });
  });

  describe('formatDate', () => {
    it('formats ISO timestamps', () => {
      expect(formatDate('2026-01-15T10:00:00Z', 'en')).toContain('2026');
    });

    it('returns the raw value when parsing fails', () => {
      expect(formatDate('garbage')).toBe('garbage');
    });
  });
});
