import { describe, expect, it } from 'vitest';
import { findNextScholarNumber, isValidScholarNumber } from './scholarNumber.js';

describe('Scholar Number rules', () => {
  it('accepts seven digits and allows exactly two consecutive equal digits', () => {
    expect(isValidScholarNumber('5540463')).toBe(true);
    expect(isValidScholarNumber('5540466')).toBe(true);
  });

  it('rejects three consecutive equal digits and malformed values', () => {
    expect(isValidScholarNumber('5540555')).toBe(false);
    expect(isValidScholarNumber('554046')).toBe(false);
    expect(isValidScholarNumber('NSRHYD1')).toBe(false);
  });

  it('skips prohibited candidates and reserved numbers sequentially', () => {
    expect(findNextScholarNumber(5540555, new Set()).scholarNumber).toBe('5540556');
    expect(findNextScholarNumber(5540463, new Set(['5540463'])).scholarNumber).toBe('5540464');
  });
});
