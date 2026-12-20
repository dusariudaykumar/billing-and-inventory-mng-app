import { JSDOM } from 'jsdom';
import { createElement } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const LOADED_UPDATED_AT = '2026-12-01T10:00:00.000Z';

const sent = vi.hoisted(() => ({
  invoiceUpdate: undefined as any,
  itemUpdate: undefined as any,
  openItemEditor: undefined as undefined | ((item: unknown) => void),
}));

const loadedItem = {
  _id: '65f000000000000000000011',
  name: 'Drill bit',
  sellingPrice: 50,
  purchasePrice: 20,
  quantity: 8,
  units: 'Piece',
  createdAt: LOADED_UPDATED_AT,
  updatedAt: LOADED_UPDATED_AT,
  __v: 0,
};

const loadedInvoice = {
  _id: '65f000000000000000000021',
  invoiceNumber: '101',
  customerId: { _id: '65f000000000000000000031', name: 'Ravi' },
  invoiceDate: LOADED_UPDATED_AT,
  items: [
    {
      itemId: loadedItem._id,
      name: loadedItem.name,
      quantity: 2,
      sellingPrice: 50,
      amount: 100,
      discount: 0,
      units: 'Piece',
      isCustomService: false,
    },
  ],
  customerPaid: 0,
  totalAmount: 100,
  dueAmount: 100,
  discount: 0,
  status: 'Unpaid',
  paymentMethod: 'Cash',
  notes: '',
  vehicleNumber: '',
  updatedAt: LOADED_UPDATED_AT,
};

// Hooks must return the same object each render, as RTK Query does, or the edit screen re-renders forever.
const invoiceQueryResult = { data: { data: loadedInvoice } };
const itemsQueryResult = {
  data: { data: { items: [loadedItem], totalPages: 1, totalResults: 1 } },
};

const renderNothing = () => null;
const captureMutation = (key: 'invoiceUpdate' | 'itemUpdate') => () =>
  [
    (arg: unknown) => {
      sent[key] = arg;
      return { unwrap: async () => undefined };
    },
  ] as const;

vi.mock('next/router', () => ({
  useRouter: () => ({ query: { id: loadedInvoice._id }, push: () => null }),
}));
vi.mock('@/context/loader-provider', () => ({
  useLoading: () => ({ showLoader: () => null, hideLoader: () => null }),
}));
vi.mock('@/store/services/customer', () => ({
  useGetAllCustomersQuery: () => ({}),
}));
vi.mock('@/store/services/inventory', () => ({
  useGetAllItemsFromInventoryQuery: () => itemsQueryResult,
  useAddNewItemToInventoryMutation: () => [renderNothing],
  useDeleteInventoryItemMutation: () => [renderNothing],
  useUpdateInventoryItemMutation: captureMutation('itemUpdate'),
}));
vi.mock('@/store/services/sales', () => ({
  useGetInvoiceQuery: () => invoiceQueryResult,
  useUpdateInvoiceMutation: captureMutation('invoiceUpdate'),
}));
vi.mock('@/components/inventory/columns', () => ({
  getInventoryColumns: (handleEdit: (item: unknown) => void) => {
    sent.openItemEditor = handleEdit;
    return [];
  },
}));
vi.mock('@/components/modal', () => ({
  Modal: ({ children }: { children: unknown }) => children,
}));
vi.mock('@/components/table/data-table', () => ({ DataTable: renderNothing }));
vi.mock('@/components/searchbar', () => ({ SearchBar: renderNothing }));
vi.mock('@/components/alert-dailog-modal', () => ({ default: renderNothing }));
vi.mock('@/components/auto-complete', () => ({ AutoComplete: renderNothing }));
vi.mock('@/components/calendar', () => ({ CalendarForm: renderNothing }));
vi.mock('@/components/ui/select', () => ({
  Select: renderNothing,
  SelectContent: renderNothing,
  SelectItem: renderNothing,
  SelectTrigger: renderNothing,
  SelectValue: renderNothing,
}));
vi.mock('sonner', () => ({
  toast: { success: () => null, error: () => null },
}));

let root: any;
let act: (work: () => Promise<void> | void) => Promise<void>;
let Simulate: any;

beforeAll(async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
  vi.stubGlobal('window', dom.window);
  vi.stubGlobal('document', dom.window.document);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const testUtils = await import('react-dom/test-utils');
  act = testUtils.act as unknown as typeof act;
  Simulate = testUtils.Simulate;
  const { createRoot } = await import('react-dom/client');
  root = createRoot(document.querySelector('#root') as Element);
});

afterEach(async () => {
  await act(() => root.render(null));
  invoiceQueryResult.data = { data: loadedInvoice };
});

const typeInto = (selector: string, value: string) =>
  act(async () => {
    Simulate.change(document.querySelector(selector), { target: { value } });
  });

const submitTheForm = () =>
  act(async () => {
    Simulate.submit(document.querySelector('form'));
  });

// The first render imports and compiles each whole screen, which can take 20 s on a cold run.
describe('the web edit screens', { timeout: 60_000 }, () => {
  it('send the loaded updatedAt when an invoice is saved', async () => {
    const EditInvoice = (await import('@/components/sales/edit-invoice'))
      .default;
    await act(async () => root.render(createElement(EditInvoice)));

    await submitTheForm();

    expect(sent.invoiceUpdate.payload.updatedAt).toBe(LOADED_UPDATED_AT);
    expect(sent.invoiceUpdate.payload.items[0].isCustomService).toBe(false);
  });

  it('send the loaded updatedAt when an inventory item is saved', async () => {
    const InventoryTable = (
      await import('@/components/inventory/inventory-table')
    ).default;
    await act(async () => root.render(createElement(InventoryTable)));
    await act(async () => sent.openItemEditor?.(loadedItem));

    await submitTheForm();

    expect(sent.itemUpdate).toMatchObject({
      id: loadedItem._id,
      payload: { name: 'Drill bit', updatedAt: LOADED_UPDATED_AT },
    });
  });

  it('keeps a stock of 0 when an item is renamed', async () => {
    const InventoryTable = (
      await import('@/components/inventory/inventory-table')
    ).default;
    await act(async () => root.render(createElement(InventoryTable)));
    await act(async () =>
      sent.openItemEditor?.({ ...loadedItem, quantity: 0 })
    );

    await typeInto('input[name="name"]', 'Drill bit 32 mm');
    await submitTheForm();

    expect(sent.itemUpdate.payload).toMatchObject({
      name: 'Drill bit 32 mm',
      quantity: 0,
    });
  });

  it('keeps the total of a bill with a service line when only the notes change', async () => {
    invoiceQueryResult.data = {
      data: {
        ...loadedInvoice,
        items: [
          ...loadedInvoice.items,
          {
            itemId: '65f000000000000000000041',
            name: 'Labour',
            quantity: 2,
            sellingPrice: 150,
            amount: 150,
            discount: 0,
            units: 'Piece',
            isCustomService: true,
          },
        ],
        totalAmount: 250,
        dueAmount: 250,
      },
    };
    const EditInvoice = (await import('@/components/sales/edit-invoice'))
      .default;
    await act(async () => root.render(createElement(EditInvoice)));

    await typeInto('#notes', 'Will pick up on Monday');
    await submitTheForm();

    expect(sent.invoiceUpdate.payload).toMatchObject({
      notes: 'Will pick up on Monday',
      totalAmount: 250,
    });
  });
});
