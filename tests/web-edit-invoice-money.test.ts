import {
  getEditTotals,
  getPaymentStatus,
  isSavedQuantity,
  keepsSavedMoney,
} from '@/helpers/edit-invoice-money';
import { formatCustomerTitle } from '@/helpers/customer-title';
import {
  formatInvoiceCount,
  formatStockLeft,
} from '@/helpers/dashboard-labels';
import { describe, expect, it } from 'vitest';

const line = (quantity: number, sellingPrice: number, amount: number) => ({
  itemId: 'bit',
  name: 'Tungsten bit',
  quantity,
  sellingPrice,
  amount,
});

// Old-shaped bill: saved ₹95 while its line adds up to ₹100.
const oldBill = { items: [line(2, 50, 100)], discount: 0, totalAmount: 95 };

describe('website Edit bill money', () => {
  it('shows and sends the saved total while no line and no discount changed', () => {
    expect(getEditTotals([line(2, 50, 100)], 0, oldBill)).toEqual({
      beforeDiscountTotalAmount: 95,
      afterDiscountTotalAmount: 95,
    });
  });

  it('takes the total from the lines once a line changes', () => {
    expect(keepsSavedMoney([line(3, 50, 150)], 0, oldBill)).toBe(false);
    expect(getEditTotals([line(3, 50, 150)], 0, oldBill)).toEqual({
      beforeDiscountTotalAmount: 150,
      afterDiscountTotalAmount: 150,
    });
  });

  it('takes the total from the lines once the discount changes', () => {
    expect(getEditTotals([line(2, 50, 100)], 10, oldBill)).toEqual({
      beforeDiscountTotalAmount: 100,
      afterDiscountTotalAmount: 90,
    });
  });

  it('keeps the saved total of half-paise lines', () => {
    const halfPaise = {
      items: [line(2.125, 1, 2.125), line(2.125, 1, 2.125)],
      discount: 0,
      totalAmount: 4.25,
    };
    expect(
      getEditTotals(halfPaise.items, 0, halfPaise).afterDiscountTotalAmount
    ).toBe(4.25);
  });

  it('adds the saved discount back for the total before discount', () => {
    const discounted = {
      items: [line(1, 100, 100)],
      discount: 7.5,
      totalAmount: 92.5,
    };
    expect(getEditTotals(discounted.items, 7.5, discounted)).toEqual({
      beforeDiscountTotalAmount: 100,
      afterDiscountTotalAmount: 92.5,
    });
  });

  it('lets an unchanged 4-decimal quantity through and not a changed one', () => {
    const kgBill = {
      items: [line(0.2055, 399, 81.9945)],
      discount: 0,
      totalAmount: 81.9945,
    };
    expect(isSavedQuantity(line(0.2055, 399, 81.9945), kgBill)).toBe(true);
    expect(isSavedQuantity(line(0.2056, 399, 82.03), kgBill)).toBe(false);
  });

  it('gives the status the server gives', () => {
    expect(getPaymentStatus(95, 95)).toBe('Paid');
    expect(getPaymentStatus(100, 105)).toBe('Partially Paid');
    expect(getPaymentStatus(0, 95)).toBe('Unpaid');
  });
});

describe('website labels', () => {
  it('prints a company named like the person once', () => {
    expect(formatCustomerTitle('Ram', 'Ram')).toBe('Ram');
    expect(formatCustomerTitle('Ram ', 'ram')).toBe('Ram');
    expect(formatCustomerTitle('Mahesh Constructions', 'Mahesh')).toBe(
      'Mahesh Constructions Mahesh'
    );
    expect(formatCustomerTitle('', 'Ravi')).toBe('Ravi');
    expect(formatCustomerTitle(undefined, undefined)).toBe('---');
  });

  it('says negative stock as a shortfall, as the app does', () => {
    expect(formatStockLeft(-600.25, 'pcs')).toBe('600.25 pcs short');
    expect(formatStockLeft(2, 'kg')).toBe('2 in stock');
    expect(formatInvoiceCount(1)).toBe('1 invoice');
    expect(formatInvoiceCount(3)).toBe('3 invoices');
  });
});
