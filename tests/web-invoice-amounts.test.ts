import { describe, expect, it } from 'vitest';
import { getLineAmount } from '@/helpers/invoice-amounts';

describe('a bill line amount on the website', () => {
  it('rounds a weighed quantity the way the phone app does', () => {
    expect(getLineAmount({ sellingPrice: 399, quantity: 0.205 })).toBe(81.8);
  });
});
