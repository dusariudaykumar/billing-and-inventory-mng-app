// VX2 adversary repro: feeds bills built by the phone's own code (mobile/src/bill/draft.ts) and the
// website's own helpers into the server's amount checks for new bills and edits.
import { describe, expect, it } from 'vitest';


import { getBillTotals, getLineAmount } from '@/helpers/invoice-amounts';
import { checkBillAmounts, checkEditAmounts } from '@/models/sales/invoice-money';
import {
  createPayload,
  draftFromInvoice,
  editPayload,
  changeLine,
  emptyDraft,
  type Line,
} from '../mobile/src/bill/draft';

let seed = 20261221;
const random = () =>
  (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const int = (min: number, max: number) =>
  min + Math.floor(random() * (max - min + 1));
const pick = <T>(list: T[]) => list[int(0, list.length - 1)];
const overTheWire = <T>(value: T): T => JSON.parse(JSON.stringify(value));

const pricePaise = () =>
  pick([
    int(1, 999),
    int(100, 99999) * 100,
    int(1, 9999999),
    int(1, 99999999) * 100 + int(0, 99),
    39900,
    920050,
    9999999900,
  ]);
const kgQuantity = () => int(1, 99999) / 1000;
const bigKgQuantity = () => int(1, 99999999) / 1000;
const quantityOf = (units: string) =>
  units === 'Piece' ? int(1, 500) : pick([kgQuantity(), bigKgQuantity()]);

const phoneLine = (index: number): Line => {
  const kind = pick(['stock', 'stock', 'stock', 'custom', 'service'] as const);
  const units = pick(['Piece', 'KG', 'Metre']);
  if (kind === 'service') {
    return { kind, key: `k${index}`, name: `Service ${index}`, units: '', price: pricePaise(), quantity: 0 };
  }
  if (kind === 'custom') {
    return { kind, key: `k${index}`, name: `Custom ${index}`, units: 'Piece', price: pricePaise(), quantity: int(1, 500) };
  }
  return {
    kind,
    key: `k${index}`,
    itemId: (0x6b29ba0ae54e + index).toString(16).padStart(24, '0'),
    name: `Item ${index}`,
    units,
    price: pricePaise(),
    quantity: quantityOf(units),
    makeUsual: false,
  };
};

// The server's own preparation of lines before the check (formatItems keeps these fields as sent).
const asServerLines = (items: any[]) =>
  overTheWire(items).map((line: any) => ({ ...line, isCustomService: line.isCustomService ?? false }));

describe('VX2: bills the real clients build pass the server amount check', () => {
  it('phone new bills (2000 random drafts)', () => {
    const refused: string[] = [];
    for (let run = 0; run < 2000; run++) {
      const lines = Array.from({ length: int(1, 6) }, (_, index) => phoneLine(index));
      const draft = { ...emptyDraft(), lines, customer: { id: 'c', name: 'c', companyName: '', phone: '' } };
      const subtotalPaise = createPayload(draft, '1').totalAmount * 100;
      draft.discount = pick([0, 0, int(0, Math.max(0, Math.round(subtotalPaise)))]);
      const payload = overTheWire(createPayload(draft, '1'));
      if (Math.round(payload.totalAmount * 100) > 99999999999999) continue;
      try {
        checkBillAmounts({ lines: asServerLines(payload.items), savedLines: [], discount: payload.discount, totalAmount: payload.totalAmount });
      } catch (error) {
        refused.push(`${(error as Error).message} :: ${JSON.stringify(payload)}`);
      }
    }
    expect(refused.slice(0, 3)).toEqual([]);
  });

  it('website new bills (2000 random carts)', () => {
    const refused: string[] = [];
    for (let run = 0; run < 2000; run++) {
      const items = Array.from({ length: int(1, 6) }, (_, index) => {
        const isCustomService = random() < 0.3;
        // The website sends the stock item's price as stored and the typed quantity as a JS number.
        const sellingPrice = pick([int(1, 9999999) / 100, int(1, 99999999) / 1000, int(1, 999999), 399, 9200.5]);
        const quantity = isCustomService ? pick([0, 0, int(1, 50), int(1, 99999) / 1000]) : pick([int(1, 500), kgQuantity(), bigKgQuantity()]);
        return { itemId: `i${index}`, name: `Line ${index}`, units: 'KG', sellingPrice, quantity, discount: 0, isCustomService, amount: getLineAmount({ sellingPrice, quantity, isCustomService }) };
      });
      const before = getBillTotals(items.map((item) => item.amount), 0).beforeDiscountTotalAmount;
      const discount = pick([0, 0, int(0, Math.round(before * 100)) / 100, int(0, Math.round(before * 1000)) / 1000]);
      const totalAmount = getBillTotals(items.map((item) => item.amount), discount).afterDiscountTotalAmount;
      if (totalAmount < 0) continue;
      const payload = overTheWire({ items, discount, totalAmount });
      try {
        checkBillAmounts({ lines: payload.items, savedLines: [], discount: payload.discount, totalAmount: payload.totalAmount });
      } catch (error) {
        refused.push(`${(error as Error).message} :: ${JSON.stringify(payload)}`);
      }
    }
    expect(refused.slice(0, 3)).toEqual([]);
  });

  // Old bills as the live website (main) saved them: amount = price × quantity unrounded, a custom line's amount = its price,
  // total = sum of price × quantity (custom: price) − discount, unrounded.
  const oldBill = () => {
    const items = Array.from({ length: int(1, 5) }, (_, index) => {
      const isCustomService = random() < 0.3;
      const sellingPrice = pick([399, 280, 1450, 33.5, 9200.5, int(1, 99999) / 100, int(1, 999)]);
      const quantity = isCustomService ? pick([0, 0, int(1, 9)]) : pick([int(1, 40), int(1, 9999) / 1000, int(1, 99999) / 10000, 0.2055]);
      const amount = isCustomService ? sellingPrice : sellingPrice * quantity - 0;
      return {
        itemId: isCustomService ? `custom-${1700000000000 + index}` : (0x6b29ba0ae54e + index).toString(16).padStart(24, '0'),
        name: `Old ${index}`,
        units: isCustomService ? (quantity > 0 ? 'Piece' : '') : 'KG',
        sellingPrice,
        quantity,
        amount,
        discount: 0,
        isCustomService,
      };
    });
    const before = items.reduce((sum, item) => sum + (item.isCustomService ? item.sellingPrice : item.sellingPrice * item.quantity), 0);
    const discount = pick([0, 0, 0, int(0, Math.floor(before))]);
    return {
      _id: 'b', updatedAt: '2026-01-01T00:00:00.000Z', invoiceNumber: '7', invoiceDate: '2026-01-01T00:00:00.000Z',
      customerId: { _id: 'c', name: 'c', companyName: '', contactDetails: { phone: '' } },
      items, discount, totalAmount: before - discount, customerPaid: 0, vehicleNumber: '', notes: '',
    };
  };

  it('phone edits of old-shaped bills (3000 random bills × 3 kinds of edit)', () => {
    const refused: string[] = [];
    for (let run = 0; run < 3000; run++) {
      const saved = overTheWire(oldBill());
      const { draft, mode } = draftFromInvoice(saved as any);
      if (mode.kind !== 'edit') throw new Error('expected an edit');
      const edits = {
        'note only': { ...draft, notes: 'changed' },
        'one more line': { ...draft, lines: [...draft.lines, { kind: 'service', key: 'new', name: 'Grinding', units: '', price: 15000, quantity: 0 } as Line] },
        'first line quantity changed': { ...draft, lines: draft.lines.map((line, index) => (index === 0 && line.kind !== 'service' ? changeLine(line, { quantity: 3 }) : line)) },
      };
      for (const [kind, edited] of Object.entries(edits)) {
        const payload = overTheWire(editPayload(edited, '7', mode)) as any;
        // A lower quantity under an old discount gives a total below 0; the refusal is right, so it is not counted.
        if (payload.totalAmount < 0) continue;
        try {
          checkEditAmounts({
            lines: payload.items ? asServerLines(payload.items) : (saved.items as any),
            discount: payload.discount ?? saved.discount ?? 0,
            totalAmount: payload.totalAmount,
            saved: saved as any,
          });
        } catch (error) {
          refused.push(`${kind}: ${(error as Error).message} :: saved ${JSON.stringify(saved.items)} discount ${saved.discount} :: sent ${JSON.stringify(payload)}`);
        }
      }
    }
    expect(refused.slice(0, 3)).toEqual([]);
  });

  it('website edits of old-shaped bills (3000 random bills × 2 kinds of edit)', () => {
    const refused: string[] = [];
    for (let run = 0; run < 3000; run++) {
      const saved = overTheWire(oldBill());
      // components/sales/edit-invoice: the loaded lines, a total from getBillTotals over the saved amounts.
      const loaded = saved.items.map((item: any) => ({ itemId: item.itemId, name: item.name, quantity: item.quantity, sellingPrice: item.sellingPrice, amount: item.amount, discount: item.discount || 0, units: item.units, isCustomService: item.isCustomService }));
      const edits = {
        'note only': loaded,
        'first line quantity changed': loaded.map((line: any, index: number) => (index === 0 ? { ...line, quantity: 3, amount: getLineAmount({ ...line, quantity: 3 }) } : line)),
      };
      for (const [kind, items] of Object.entries(edits)) {
        const discount = saved.discount || 0;
        const totalAmount = getBillTotals((items as any[]).map((item) => item.amount), discount).afterDiscountTotalAmount;
        if (totalAmount < 0) continue;
        const payload = overTheWire({ items, discount, totalAmount }) as any;
        try {
          checkEditAmounts({ lines: asServerLines(payload.items), discount: payload.discount, totalAmount: payload.totalAmount, saved: saved as any });
        } catch (error) {
          refused.push(`${kind}: ${(error as Error).message} :: saved ${JSON.stringify(saved.items)} discount ${saved.discount} :: sent ${JSON.stringify(payload)}`);
        }
      }
    }
    expect(refused.slice(0, 3)).toEqual([]);
  });
});
