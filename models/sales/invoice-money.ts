import { ApiRequestError } from '@/lib/api-error';
import {
  fingerprintOf,
  keptEntriesOf,
  toKeptRequestId,
} from '@/lib/client-request-id';
import { InvoiceStatus } from '@/models/sales/interface';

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
