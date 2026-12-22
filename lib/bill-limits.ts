// Limits shared by the API and the website forms; the phone app keeps its copy in mobile/src/numbers.ts.
export const MAX_UNIT_PRICE_PAISE = 9_99_99_999_99;
export const MAX_QUANTITY = 1_00_000;
export const MAX_BILL_TOTAL_PAISE = 999_99_99_999_99;
export const MAX_INVOICE_NUMBER_LENGTH = 20;

export const MAX_UNIT_PRICE_MESSAGE =
  'The price can be at most ₹9,99,99,999.99.';
export const MAX_QUANTITY_MESSAGE = 'The quantity can be at most 1,00,000.';
export const MAX_STOCK_MESSAGE = 'Stock can be at most 1,00,000.';
export const MAX_BILL_TOTAL_MESSAGE =
  'The bill total can be at most ₹9,99,99,99,999.99.';
export const INVOICE_NUMBER_LENGTH_MESSAGE = `Enter an invoice number of at most ${MAX_INVOICE_NUMBER_LENGTH} characters.`;

export const PRICE_BELOW_ZERO_MESSAGE = 'The price cannot be below ₹0.';
export const QUANTITY_BELOW_ZERO_MESSAGE = 'The quantity cannot be below 0.';
export const LINE_AMOUNT_BELOW_ZERO_MESSAGE =
  'The line amount cannot be below ₹0.';
export const DISCOUNT_BELOW_ZERO_MESSAGE = 'The discount cannot be below ₹0.';

export const usedInvoiceNumberMessage = (invoiceNumber: string) =>
  `Invoice number ${invoiceNumber} is already used in this store.`;
export const deletedBillInvoiceNumberMessage = (invoiceNumber: string) =>
  `Invoice number ${invoiceNumber} was used by a deleted bill in this store. Use another number.`;

export const isAboveMaxUnitPrice = (rupees: number) =>
  Math.round(rupees * 100) > MAX_UNIT_PRICE_PAISE;

export const isAboveMaxQuantity = (quantity: number) =>
  Math.abs(quantity) > MAX_QUANTITY;

export const isAboveMaxBillTotal = (rupees: number) =>
  Math.round(rupees * 100) > MAX_BILL_TOTAL_PAISE;
