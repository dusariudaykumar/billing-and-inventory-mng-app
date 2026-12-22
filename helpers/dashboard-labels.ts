// Negative stock reads as a shortfall, as the phone app says it (decision AU012): "600.25 pcs short".
export const formatStockLeft = (quantity: number, units: string) =>
  quantity < 0 ? `${-quantity} ${units} short` : `${quantity} in stock`;

export const formatInvoiceCount = (count: number) =>
  `${count} ${count === 1 ? 'invoice' : 'invoices'}`;
