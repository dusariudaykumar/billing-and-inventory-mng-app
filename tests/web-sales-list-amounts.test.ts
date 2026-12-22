import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { getSalesColumns } from '@/components/sales/sales-table/columns';

const cellText = (accessorKey: string, value: number) => {
  const column: any = getSalesColumns(
    () => undefined,
    () => undefined
  ).find((candidate: any) => candidate.accessorKey === accessorKey);
  const row = {
    getValue: () => value,
    original: { customerPaid: 23200, dueAmount: 0, status: 'Paid' },
  };
  return renderToStaticMarkup(column.cell({ row }));
};
const textOf = (markup: string) => markup.replace(/<[^>]+>/g, '');

describe('VF-005 amounts on the website Sales list', () => {
  it('shows each amount with Indian digit groups and the paise, as the invoice does', () => {
    expect(textOf(cellText('totalAmount', 100096478.67))).toMatch(
      /^₹10,00,96,478\.67/
    );
    expect(textOf(cellText('customerPaid', 23200))).toBe('₹23,200.00');
    expect(textOf(cellText('dueAmount', 0))).toBe('₹0.00');
  });

  it('shows paid, due and status under the total on a phone, where their columns are hidden', () => {
    const totalCell = cellText('totalAmount', 23200);
    expect(totalCell).toContain('md:hidden');
    expect(textOf(totalCell)).toBe('₹23,200.00Paid ₹23,200.00Due ₹0.00Paid');
  });
});
