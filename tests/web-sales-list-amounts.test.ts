import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { getSalesColumns } from '@/components/sales/sales-table/columns';

const cellText = (accessorKey: string, value: number) => {
  const column: any = getSalesColumns(
    () => undefined,
    () => undefined
  ).find((candidate: any) => candidate.accessorKey === accessorKey);
  const row = { getValue: () => value, original: {} };
  return renderToStaticMarkup(column.cell({ row })).replace(/<[^>]+>/g, '');
};

describe('VF-005 amounts on the website Sales list', () => {
  it('shows each amount with Indian digit groups and the paise, as the invoice does', () => {
    expect(cellText('totalAmount', 100096478.67)).toBe('₹10,00,96,478.67');
    expect(cellText('customerPaid', 23200)).toBe('₹23,200.00');
    expect(cellText('dueAmount', 0)).toBe('₹0.00');
  });
});
