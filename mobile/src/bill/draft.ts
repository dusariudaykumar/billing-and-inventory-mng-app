import { useSyncExternalStore } from 'react';
import { cache, onSessionChange } from '@/data/session';
import { toPaise } from '@/format';
import type {
  Customer,
  CustomerDetails,
  Invoice,
  InvoiceInput,
  InvoiceLine,
  Item,
} from '@/data/types';
import type { PriceChangeInput } from './after-save';
import { hasBillContent, keepBill, restoreBill } from './kept-bills';
import { keepsSavedLines, keepsSavedMoney } from './saved-money';

// Money in the draft is whole paise, so totals never drift by a rounding step.
export type StockSnapshot = Pick<
  Item,
  '_id' | 'name' | 'units' | 'sellingPrice' | 'quantity' | 'updatedAt'
>;
type LineBase = {
  key: string;
  name: string;
  units: string;
  price: number;
  quantity: number;
  // The line as the saved bill has it; dropped as soon as the price or quantity changes.
  saved?: InvoiceLine;
};
export type StockLine = LineBase & {
  kind: 'stock';
  itemId: string;
  stock?: StockSnapshot;
  makeUsual: boolean;
  removedFromStock?: string;
};
// Both are saved as the web's custom lines (isCustomService); a Service has quantity 0 and costs its price.
export type CustomLine = LineBase & {
  kind: 'custom' | 'service';
  itemId?: string;
};
export type Line = StockLine | CustomLine;

export type BillCustomer = {
  id: string;
  name: string;
  companyName: string;
  phone: string;
};

export type Draft = {
  lines: Line[];
  customer: BillCustomer | null;
  discount: number;
  vehicleNumber: string;
  invoiceDate: string;
  notes: string;
  invoiceNumber: string | null;
};

export type BillMode =
  | { kind: 'new' }
  | {
      kind: 'edit';
      invoiceId: string;
      updatedAt: string;
      customerPaid: number;
      // As the server sent them: the total in rupees, the discount in paise.
      savedTotalAmount: number;
      savedDiscount: number;
      savedLineCount: number;
      // Quantity of each stock item the saved bill already took, so the stock note counts it back.
      savedQuantities: Record<string, number>;
    };

export function newKey() {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
}

export function emptyDraft(): Draft {
  return {
    lines: [],
    customer: null,
    discount: 0,
    vehicleNumber: '',
    invoiceDate: new Date().toISOString(),
    notes: '',
    invoiceNumber: null,
  };
}

// Whole paise times whole grams (or thousandths of a piece), so ₹399 × 0.205 is ₹81.80, not ₹81.79.
export function lineAmount(line: Line) {
  if (line.saved) return toPaise(line.saved.amount);
  if (line.kind === 'service') return line.price;
  return Math.round((line.price * Math.round(line.quantity * 1000)) / 1000);
}

export function subtotal(lines: Line[]) {
  return lines.reduce((sum, line) => sum + lineAmount(line), 0);
}

export function total(draft: Draft) {
  return subtotal(draft.lines) - draft.discount;
}

/** The total in paise that the save keeps, which is what the screen shows. */
export function billTotal(draft: Draft, mode: BillMode) {
  return keepsSavedMoney(draft, mode)
    ? toPaise(mode.savedTotalAmount)
    : total(draft);
}

export function billSubtotal(draft: Draft, mode: BillMode) {
  return billTotal(draft, mode) + draft.discount;
}

export function changeLine<T extends Line>(
  line: T,
  change: Partial<Pick<T, 'price' | 'quantity' | 'name'>> &
    Partial<Pick<StockLine, 'makeUsual'>>
): T {
  const next = { ...line, ...change };
  const changed =
    next.price !== line.price ||
    next.quantity !== line.quantity ||
    next.name !== line.name;
  return changed ? { ...next, saved: undefined } : next;
}

export function addStockItem(lines: Line[], item: StockSnapshot): Line[] {
  const existing = lines.find(
    (line) => line.kind === 'stock' && line.itemId === item._id
  );
  if (existing) {
    return lines.map((line) =>
      line === existing
        ? changeLine(line, { quantity: line.quantity + 1 })
        : line
    );
  }
  return [
    ...lines,
    {
      kind: 'stock',
      key: newKey(),
      itemId: item._id,
      name: item.name,
      units: item.units,
      price: toPaise(item.sellingPrice),
      quantity: 1,
      stock: item,
      makeUsual: false,
    },
  ];
}

export function usualPriceChange(line: Line) {
  if (line.kind !== 'stock' || !line.makeUsual || !line.stock) return null;
  const from = toPaise(line.stock.sellingPrice);
  return from === line.price ? null : { from, to: line.price };
}

// KG quantities have up to 3 decimals; rounding drops float noise such as 0.19999.
export function exactQuantity(quantity: number) {
  return Math.round(quantity * 1000) / 1000;
}

export function stockAfter(line: StockLine, mode: BillMode) {
  if (!line.stock) return null;
  const returned =
    mode.kind === 'edit' ? mode.savedQuantities[line.itemId] ?? 0 : 0;
  return exactQuantity(line.stock.quantity + returned - line.quantity);
}

export function toInvoiceLines(lines: Line[]): InvoiceLine[] {
  return lines.map(
    (line) =>
      line.saved ?? {
        itemId: line.itemId ?? 'custom-' + line.key,
        name: line.name,
        units: line.units,
        quantity: line.quantity,
        sellingPrice: line.price / 100,
        amount: lineAmount(line) / 100,
        discount: 0,
        isCustomService: line.kind !== 'stock',
      }
  );
}

export type CreatePayload = InvoiceInput & { clientRequestId: string };

export function createPayload(
  draft: Draft,
  invoiceNumber: string
): CreatePayload {
  return {
    clientRequestId: newKey(),
    invoiceNumber,
    invoiceDate: draft.invoiceDate,
    customerId: draft.customer!.id,
    items: toInvoiceLines(draft.lines),
    totalAmount: total(draft) / 100,
    customerPaid: 0,
    discount: draft.discount / 100,
    vehicleNumber: draft.vehicleNumber.trim() || null,
    notes: draft.notes.trim(),
  };
}

export function editPayload(
  draft: Draft,
  invoiceNumber: string,
  mode: Extract<BillMode, { kind: 'edit' }>
) {
  const fields = {
    clientRequestId: newKey(),
    id: mode.invoiceId,
    updatedAt: mode.updatedAt,
    invoiceNumber,
    invoiceDate: draft.invoiceDate,
    customerId: draft.customer!.id,
    discount: draft.discount / 100,
    vehicleNumber: draft.vehicleNumber.trim() || null,
    notes: draft.notes.trim(),
    totalAmount: keepsSavedMoney(draft, mode)
      ? mode.savedTotalAmount
      : total(draft) / 100,
  };
  return keepsSavedLines(draft.lines, mode)
    ? fields
    : { ...fields, items: toInvoiceLines(draft.lines) };
}

export function customerFromRecord(customer: Customer): BillCustomer {
  return {
    id: customer._id,
    name: customer.name,
    companyName: customer.companyName,
    phone: customer.contactDetails?.phone ?? '',
  };
}

export function customerFromDetails(details: CustomerDetails): BillCustomer {
  return {
    id: details.id,
    name: details.name,
    companyName: details.companyName,
    phone: details.phone,
  };
}

export function customerTitle(customer: {
  name: string;
  companyName?: string;
}) {
  return customer.companyName || customer.name;
}

export function draftFromInvoice(invoice: Invoice): {
  draft: Draft;
  mode: BillMode;
} {
  const lines = invoice.items.map((item): Line => {
    const base = {
      key: newKey(),
      name: item.name,
      units: item.units,
      price: toPaise(item.sellingPrice),
      quantity: item.quantity,
      saved: item,
    };
    return item.isCustomService
      ? {
          ...base,
          kind: item.quantity === 0 ? 'service' : 'custom',
          itemId: String(item.itemId),
        }
      : {
          ...base,
          kind: 'stock',
          itemId: String(item.itemId),
          makeUsual: false,
        };
  });
  const savedQuantities: Record<string, number> = {};
  for (const line of lines) {
    if (line.kind === 'stock') {
      savedQuantities[line.itemId] = exactQuantity(
        (savedQuantities[line.itemId] ?? 0) + line.quantity
      );
    }
  }
  const customer = invoice.customerId;
  return {
    draft: {
      lines,
      customer: customer
        ? {
            id: customer._id,
            name: customer.name,
            companyName: customer.companyName,
            phone: customer.contactDetails?.phone ?? '',
          }
        : null,
      discount: toPaise(invoice.discount ?? 0),
      vehicleNumber: invoice.vehicleNumber ?? '',
      invoiceDate: invoice.invoiceDate,
      notes: invoice.notes ?? '',
      invoiceNumber: invoice.invoiceNumber,
    },
    mode: {
      kind: 'edit',
      invoiceId: invoice._id,
      updatedAt: invoice.updatedAt,
      customerPaid: invoice.customerPaid,
      savedTotalAmount: invoice.totalAmount,
      savedDiscount: toPaise(invoice.discount ?? 0),
      savedLineCount: lines.length,
      savedQuantities,
    },
  };
}

// The unsaved new bill of each user and store, also kept on the phone so an app close loses nothing.
// One clientRequestId belongs to one send of these details; while its result is unknown they stay frozen.
export type CreateAttempt = {
  payload: CreatePayload;
  changes: PriceChangeInput[];
};
export type EditAttempt = {
  payload: ReturnType<typeof editPayload>;
  changes: PriceChangeInput[];
};
export type NewBill = {
  id: string;
  draft: Draft;
  attempt: CreateAttempt | null;
  // The date the bill started with; a different invoiceDate means the worker set it.
  automaticDate: string;
};
const newBills = new Map<string, NewBill | null>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify() {
  listeners.forEach((listener) => listener());
}

// Kept bills of another user, or of none after Sign out, are gone from the phone; read them again.
onSessionChange(() => {
  newBills.clear();
  notify();
});

function newBill(billKey: string) {
  if (!newBills.has(billKey))
    newBills.set(billKey, restoreBill(cache, billKey, new Date()));
  return newBills.get(billKey) ?? null;
}

function publish(billKey: string, next: NewBill | null) {
  newBills.set(billKey, next);
  keepBill(cache, billKey, next);
  notify();
}

/** `billKey` is keptBillKey(user, store): each user and store has its own new bill. */
export function useNewBill(billKey: string) {
  return useSyncExternalStore(subscribe, () => newBill(billKey));
}

export function hasUnsavedBill(billKey: string) {
  return hasBillContent(newBill(billKey));
}

export function startNewBill(billKey: string) {
  const draft = emptyDraft();
  publish(billKey, {
    id: newKey(),
    draft,
    attempt: null,
    automaticDate: draft.invoiceDate,
  });
}

export function updateNewBill(
  billKey: string,
  update: (draft: Draft) => Draft
) {
  const bill = newBill(billKey);
  if (!bill) throw new Error('There is no new bill for this store.');
  if (bill.attempt)
    throw new Error('This bill is being saved and cannot change now.');
  publish(billKey, { ...bill, draft: update(bill.draft) });
}

export function setCreateAttempt(
  billKey: string,
  attempt: CreateAttempt | null
) {
  const bill = newBill(billKey);
  if (!bill) throw new Error('There is no new bill for this store.');
  publish(billKey, { ...bill, attempt });
}

export function clearNewBill(billKey: string) {
  publish(billKey, null);
}
