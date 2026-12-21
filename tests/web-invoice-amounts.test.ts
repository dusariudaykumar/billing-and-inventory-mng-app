import { describe, expect, it } from 'vitest';
import { getBillTotals, getLineAmount } from '@/helpers/invoice-amounts';

describe('a bill line amount on the website', () => {
  it('counts a custom line with a quantity as price times quantity', () => {
    expect(
      getLineAmount({ sellingPrice: 120.5, quantity: 3, isCustomService: true })
    ).toBe(361.5);
  });

  it('counts a service with no quantity at its price', () => {
    expect(
      getLineAmount({ sellingPrice: 150, quantity: 0, isCustomService: true })
    ).toBe(150);
  });

  it('rounds a weighed quantity the way the phone app does', () => {
    expect(getLineAmount({ sellingPrice: 399, quantity: 0.205 })).toBe(81.8);
  });

  it('adds the lines in whole paise and takes off the discount', () => {
    expect(getBillTotals([0.1, 0.2, 361.5], 10)).toEqual({
      beforeDiscountTotalAmount: 361.8,
      afterDiscountTotalAmount: 351.8,
    });
  });
});
