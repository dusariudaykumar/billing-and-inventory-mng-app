import { getBillTotals } from '@/helpers/invoice-amounts';
import { currencyFormat } from '@/helpers/currency-format';
import { InvoiceStatus } from '@/interfaces/response.interface';

const toPaise = (rupees: number) => Math.round(rupees * 100);

export interface EditLine {
  itemId?: string;
  name: string;
  quantity: number;
  sellingPrice: number;
  amount: number;
}

export interface SavedBillMoney {
  items: EditLine[];
  discount: number;
  totalAmount: number;
}

const isSameLine = (line: EditLine, saved: EditLine) =>
  line.itemId === saved.itemId &&
  line.name === saved.name &&
  line.quantity === saved.quantity &&
  line.sellingPrice === saved.sellingPrice &&
  line.amount === saved.amount;

/** True when a saved line of the bill has this quantity, so an old 4-decimal quantity may be sent back as it is. */
export const isSavedQuantity = (line: EditLine, saved: SavedBillMoney) =>
  saved.items.some(
    (savedLine) =>
      savedLine.itemId === line.itemId &&
      savedLine.name === line.name &&
      savedLine.quantity === line.quantity
  );

// The server's rule (models/sales/invoice-money.ts checkEditAmounts): same lines and discount keep the saved money.
export const keepsSavedMoney = (
  lines: EditLine[],
  discount: number,
  saved: SavedBillMoney
) =>
  lines.length === saved.items.length &&
  lines.every((line, index) => isSameLine(line, saved.items[index])) &&
  toPaise(discount) === toPaise(saved.discount);

/** The totals the edit page shows and sends: the saved ones while nothing that sets the money has changed. */
export const getEditTotals = (
  lines: EditLine[],
  discount: number,
  saved: SavedBillMoney
) => {
  if (keepsSavedMoney(lines, discount, saved)) {
    return {
      beforeDiscountTotalAmount:
        (toPaise(saved.totalAmount) + toPaise(saved.discount)) / 100,
      afterDiscountTotalAmount: saved.totalAmount,
    };
  }
  return getBillTotals(
    lines.map((line) => line.amount),
    discount
  );
};

// The server's rule (models/sales/invoice-money.ts getInvoiceBalance).
export const getPaymentStatus = (customerPaid: number, totalAmount: number) => {
  const paidPaise = toPaise(customerPaid);
  if (paidPaise >= toPaise(totalAmount)) return InvoiceStatus.PAID;
  if (paidPaise === 0) return InvoiceStatus.UNPAID;
  return InvoiceStatus.PARTIALLY_PAID;
};

const isBoxEmpty = (text: string) => text.trim() === '';

/** The payment a typed Amount Paid box sets; null while the box is empty, as no amount is entered yet. */
export const readAmountPaidBox = (text: string, totalAmount: number) => {
  if (isBoxEmpty(text)) return null;
  const typed = Number(text);
  const customerPaid = typed >= totalAmount ? totalAmount : Math.max(typed, 0);
  return {
    status: getPaymentStatus(customerPaid, totalAmount),
    customerPaid,
  };
};

export const ENTER_AMOUNT_PAID_MESSAGE = 'Enter the amount paid.';

/** Why the bill cannot be saved with this paid amount, or null when it can. */
export const getOverpaidMessage = (
  customerPaid: number,
  totalAmount: number,
  isPaidTyped: boolean
) => {
  if (toPaise(customerPaid) <= toPaise(totalAmount)) return null;
  return isPaidTyped
    ? `The amount paid, ${currencyFormat(
        customerPaid
      )}, is more than the total. Lower the amount paid or the discount.`
    : `This bill already has ${currencyFormat(
        customerPaid
      )} paid, so the total cannot be less than that.`;
};

export const UNKNOWN_DUE_TEXT = '—';

/** Due Amount as the page shows it; no figure while the paid box is empty or the paid amount is over the total. */
export const getDueAmountText = (
  dueAmount: number,
  paidBoxText: string | null,
  overpaidMessage: string | null
) =>
  overpaidMessage || (paidBoxText !== null && isBoxEmpty(paidBoxText))
    ? UNKNOWN_DUE_TEXT
    : currencyFormat(dueAmount);
