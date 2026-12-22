import {
  getEditTotals,
  getDueAmountText,
  getOverpaidMessage,
  getPaymentStatus,
  readAmountPaidBox,
  isSavedQuantity,
  keepsSavedMoney,
} from '@/helpers/edit-invoice-money';
import {
  formatCustomerTitle,
  getDistinctCompanyName,
} from '@/helpers/customer-title';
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

describe('website Amount Paid box', () => {
  it('changes nothing while the box is empty, so clearing it to retype keeps the paid amount', () => {
    expect(readAmountPaidBox('', 23200)).toBeNull();
    expect(readAmountPaidBox('  ', 23200)).toBeNull();
  });

  it('sets the status from a typed number', () => {
    expect(readAmountPaidBox('5000', 23200)).toEqual({
      status: 'Partially Paid',
      customerPaid: 5000,
    });
    expect(readAmountPaidBox('500', 23200)).toEqual({
      status: 'Partially Paid',
      customerPaid: 500,
    });
    expect(readAmountPaidBox('23200', 23200)).toEqual({
      status: 'Paid',
      customerPaid: 23200,
    });
    expect(readAmountPaidBox('99999', 23200)).toEqual({
      status: 'Paid',
      customerPaid: 23200,
    });
    expect(readAmountPaidBox('0', 23200)).toEqual({
      status: 'Unpaid',
      customerPaid: 0,
    });
  });

  it('refuses a paid amount above the total before the save', () => {
    expect(getOverpaidMessage(95, 85, false)).toBe(
      'This bill already has ₹95.00 paid, so the total cannot be less than that.'
    );
    expect(getOverpaidMessage(500, 400, true)).toBe(
      'The amount paid, ₹500.00, is more than the total. Lower the amount paid or the discount.'
    );
    expect(getOverpaidMessage(95, 95, false)).toBeNull();
    expect(getOverpaidMessage(4.25, 4.249, false)).toBeNull();
  });

  it('shows no due figure while the box is empty', () => {
    // 23199 is what the box kept after a 1 was the last digit cleared.
    expect(getDueAmountText(23200 - 1, '', null)).toBe('—');
    expect(getDueAmountText(23200 - 1, '  ', null)).toBe('—');
  });

  it('shows the due of a typed or kept paid amount', () => {
    expect(getDueAmountText(18200, '5000', null)).toBe('₹18,200.00');
    expect(getDueAmountText(23200, null, null)).toBe('₹23,200.00');
  });

  it('shows no due figure while the paid amount is over the total', () => {
    expect(getDueAmountText(-100, '500', 'over')).toBe('—');
  });
});

describe('website labels', () => {
  it('shows a company under the name only when it says something new', () => {
    expect(getDistinctCompanyName('Ravi 244', 'ravi 244 ')).toBe('');
    expect(getDistinctCompanyName('Ravi Drills', 'Ravi')).toBe('Ravi Drills');
  });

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
