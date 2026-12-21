import { ApiRequestError } from '@/lib/api-error';
import {
  fingerprintOf,
  keptEntriesOf,
  toKeptRequestId,
} from '@/lib/client-request-id';
import { getLineAmountPaise } from '@/helpers/invoice-amounts';
import { InvoiceStatus, Item } from '@/models/sales/interface';

// Money is compared in whole paise, so a due shown as 66.70 can always be paid as 66.70.
export const toPaise = (rupees: number) => Math.round(rupees * 100);

export const isNonNegativeAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

const getInvoiceStatus = (paidPaise: number, totalPaise: number) => {
  if (paidPaise >= totalPaise) return InvoiceStatus.PAID;
  if (paidPaise === 0) return InvoiceStatus.UNPAID;
  return InvoiceStatus.PARTIALLY_PAID;
};

/** The server owns the due and the status; a paid amount above the total is refused. */
export const getInvoiceBalance = (
  totalAmount: unknown,
  customerPaid: unknown
) => {
  if (!isNonNegativeAmount(totalAmount) || !isNonNegativeAmount(customerPaid)) {
    throw new ApiRequestError(
      400,
      'The total and the paid amount must be numbers of 0 or more.'
    );
  }
  const totalPaise = toPaise(totalAmount);
  const paidPaise = toPaise(customerPaid);
  if (paidPaise > totalPaise) {
    throw new ApiRequestError(
      400,
      'The paid amount is more than the invoice total.'
    );
  }
  return {
    totalAmount: totalPaise / 100,
    customerPaid: paidPaise / 100,
    dueAmount: (totalPaise - paidPaise) / 100,
    status: getInvoiceStatus(paidPaise, totalPaise),
  };
};

export const BILL_TOTAL_MISMATCH_MESSAGE =
  'The bill total does not match its lines. Reload the bill and try again.';
const DISCOUNT_ABOVE_SUBTOTAL_MESSAGE =
  'The discount cannot be more than the subtotal of the bill.';
const lineAmountMismatchMessage = (name: string | undefined) =>
  `The amount of ${
    name || 'a line'
  } does not match its quantity and price. Reload the bill and try again.`;

// The phone adds Number.EPSILON (mobile/src/format.ts toPaise); it differs only for an old amount finer than a paisa.
const toPaiseAsThePhone = (rupees: number) =>
  Math.round((rupees + Number.EPSILON) * 100);

// A service line gets a new random itemId on every save, so it is matched by its name.
const savedLineKey = (line: Item) =>
  [
    line.isCustomService ? `service:${line.name}` : String(line.itemId),
    line.quantity,
    line.sellingPrice,
    line.amount,
  ].join('|');

interface BillAmounts {
  lines: Item[];
  // The lines of the bill as saved; a line sent back unchanged keeps its saved amount, which old bills rounded otherwise.
  savedLines: Item[];
  discount: number;
  totalAmount: number;
}

/** Refuses a bill whose line amounts, discount or total differ from its quantities and prices by even 1 paisa. */
export const checkBillAmounts = ({
  lines,
  savedLines,
  discount,
  totalAmount,
}: BillAmounts) => {
  const unmatchedSavedLines = new Map<string, number>();
  for (const line of savedLines) {
    const key = savedLineKey(line);
    unmatchedSavedLines.set(key, (unmatchedSavedLines.get(key) ?? 0) + 1);
  }
  for (const line of lines) {
    const key = savedLineKey(line);
    const savedCount = unmatchedSavedLines.get(key) ?? 0;
    if (savedCount > 0) {
      unmatchedSavedLines.set(key, savedCount - 1);
    } else if (toPaise(line.amount) !== getLineAmountPaise(line)) {
      throw new ApiRequestError(400, lineAmountMismatchMessage(line.name));
    }
  }

  const subtotalPaiseOf = (toWholePaise: (rupees: number) => number) =>
    lines.reduce((sum, line) => sum + toWholePaise(line.amount), 0);
  if (toPaise(discount) > subtotalPaiseOf(toPaise)) {
    throw new ApiRequestError(400, DISCOUNT_ABOVE_SUBTOTAL_MESSAGE);
  }
  const sentTotalPaise = toPaise(totalAmount);
  const isTotalOfLines = [toPaise, toPaiseAsThePhone].some(
    (toWholePaise) =>
      sentTotalPaise === subtotalPaiseOf(toWholePaise) - toWholePaise(discount)
  );
  if (!isTotalOfLines) {
    throw new ApiRequestError(400, BILL_TOTAL_MISMATCH_MESSAGE);
  }
};

// The object form of $round, because Mongoose 6 tries to cast the array form to a number.
export const paiseOf = (field: string) => ({
  $round: { $multiply: [field, 100] },
});

export const paymentFingerprintOf = (
  amountPaise: number,
  paymentMethod: string
) => fingerprintOf({ amountPaise, paymentMethod });

/** One conditional update that applies only while the payment fits in the due and its key is new, so parallel payments and retries cannot overpay. */
export const buildAddPaymentUpdate = (
  amountPaise: number,
  paymentMethod: string,
  clientRequestId: string
) => {
  const paidAfterPayment = { $add: [paiseOf('$customerPaid'), amountPaise] };
  const keptRequestId = toKeptRequestId(
    clientRequestId,
    paymentFingerprintOf(amountPaise, paymentMethod)
  );
  return {
    filter: {
      paymentRequestIds: { $nin: keptEntriesOf(clientRequestId) },
      $expr: { $lte: [paidAfterPayment, paiseOf('$totalAmount')] },
    },
    pipeline: [
      {
        $set: {
          customerPaid: { $divide: [paidAfterPayment, 100] },
          paymentMethod: { $literal: paymentMethod },
          paymentRequestIds: {
            $concatArrays: [
              { $ifNull: ['$paymentRequestIds', []] },
              [{ $literal: keptRequestId }],
            ],
          },
        },
      },
      {
        $set: {
          dueAmount: {
            $divide: [
              {
                $subtract: [paiseOf('$totalAmount'), paiseOf('$customerPaid')],
              },
              100,
            ],
          },
        },
      },
      {
        $set: {
          status: {
            $cond: [
              { $eq: ['$dueAmount', 0] },
              InvoiceStatus.PAID,
              InvoiceStatus.PARTIALLY_PAID,
            ],
          },
        },
      },
    ],
  };
};
