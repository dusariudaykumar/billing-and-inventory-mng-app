import { InvoiceStatus } from '@/interfaces/response.interface';

const statusColours: Record<string, string> = {
  [InvoiceStatus.PAID]: 'bg-green-100 text-green-800',
  [InvoiceStatus.PARTIALLY_PAID]: 'bg-yellow-100 text-yellow-800',
  [InvoiceStatus.UNPAID]: 'bg-red-100 text-red-800',
};

export const SaleStatusBadge = ({ status }: { status: string }) => (
  <span
    className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${
      statusColours[status] ?? statusColours[InvoiceStatus.UNPAID]
    }`}
  >
    {status}
  </span>
);
