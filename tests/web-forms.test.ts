import { JSDOM } from 'jsdom';
import { createElement } from 'react';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  createStoreClient,
  setUpTestApp,
  StoreClient,
} from './helpers/test-app';

const LOADED_UPDATED_AT = '2026-12-01T10:00:00.000Z';

const sent = vi.hoisted(() => ({
  invoiceUpdate: undefined as any,
  itemUpdate: undefined as any,
  openItemEditor: undefined as undefined | ((item: unknown) => void),
  chooseOption: {} as Record<string, (option: unknown) => void>,
  createInvoice: (async () => undefined) as (payload: any) => Promise<unknown>,
  errorToasts: [] as string[],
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
  useCreateInvoiceMutation: () => [
    (payload: unknown) => ({ unwrap: () => sent.createInvoice(payload) }),
    { isLoading: false },
  ],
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
vi.mock('@/components/auto-complete', () => ({
  AutoComplete: ({
    placeholder,
    onSelectedValueChange,
  }: {
    placeholder: string;
    onSelectedValueChange: (option: unknown) => void;
  }) => {
    sent.chooseOption[placeholder] = onSelectedValueChange;
    return null;
  },
}));
vi.mock('@/components/calendar', () => ({ CalendarForm: renderNothing }));
vi.mock('@/components/ui/select', () => ({
  Select: renderNothing,
  SelectContent: renderNothing,
  SelectItem: renderNothing,
  SelectTrigger: renderNothing,
  SelectValue: renderNothing,
}));
vi.mock('sonner', () => ({
  toast: {
    success: () => null,
    error: (message: string) => sent.errorToasts.push(message),
  },
}));

let setup: Awaited<ReturnType<typeof setUpTestApp>>;
let root: any;
let act: (work: () => Promise<void> | void) => Promise<void>;
let Simulate: any;

beforeAll(async () => {
  setup = await setUpTestApp();
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
  vi.stubGlobal('window', dom.window);
  vi.stubGlobal('document', dom.window.document);
  vi.stubGlobal('HTMLElement', dom.window.HTMLElement);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const testUtils = await import('react-dom/test-utils');
  act = testUtils.act as unknown as typeof act;
  Simulate = testUtils.Simulate;
  const { createRoot } = await import('react-dom/client');
  root = createRoot(document.querySelector('#root') as Element);
});

afterAll(async () => {
  await setup.tearDown();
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

  it('sends only the changed price and the loaded updatedAt when an item is saved', async () => {
    const InventoryTable = (
      await import('@/components/inventory/inventory-table')
    ).default;
    await act(async () => root.render(createElement(InventoryTable)));
    await act(async () => sent.openItemEditor?.(loadedItem));

    await typeInto('input[name="sellingPrice"]', '75');
    await submitTheForm();

    // An untouched stock is never sent, so a sale made meanwhile on the phone is kept.
    expect(sent.itemUpdate).toEqual({
      id: loadedItem._id,
      payload: { sellingPrice: 75, updatedAt: LOADED_UPDATED_AT },
    });
  });

  it('sends only the new name when an item with a stock of 0 is renamed', async () => {
    const InventoryTable = (
      await import('@/components/inventory/inventory-table')
    ).default;
    await act(async () => root.render(createElement(InventoryTable)));
    await act(async () =>
      sent.openItemEditor?.({ ...loadedItem, quantity: 0 })
    );

    await typeInto('input[name="name"]', 'Drill bit 32 mm');
    await submitTheForm();

    expect(sent.itemUpdate.payload).toEqual({
      name: 'Drill bit 32 mm',
      updatedAt: LOADED_UPDATED_AT,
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

describe('the web create screen', { timeout: 60_000 }, () => {
  /** Opens the real create screen; its saves go to the real API, and the first one reaches the database but shows a 503. */
  const openCreateScreen = async () => {
    const store = createStoreClient(setup.app, setup.token);
    const savedKeys: string[] = [];
    let lastSave: Promise<unknown> = Promise.resolve();
    const save = async (payload: any) => {
      savedKeys.push(payload.clientRequestId);
      const response = await store.call('POST', '/api/sales', payload);
      if (savedKeys.length === 1) {
        throw {
          status: 503,
          data: {
            message: 'The database is not reachable. Try again in a minute.',
          },
        };
      }
      if (response.status >= 300)
        throw { status: response.status, data: response.body };
      return response.body;
    };
    sent.createInvoice = (payload) => {
      lastSave = save(payload);
      return lastSave;
    };
    sent.errorToasts = [];

    const CreateInvoice = (await import('@/components/sales/create-invoice'))
      .default;
    await act(async () => root.render(createElement(CreateInvoice)));
    const customer = await store.addCustomer();
    const item = await store.addItem({ quantity: 10 });
    await typeInto('#invoiceNumber', '501');
    await act(async () => sent.chooseOption['Search Customer'](customer));
    await act(async () => sent.chooseOption['Search items...'](item));

    const saveAndWait = async () => {
      await submitTheForm();
      await act(async () => {
        await lastSave.catch(() => undefined);
      });
    };
    return { store, item, savedKeys, saveAndWait };
  };

  it('saves one bill when the user saves again after an error', async () => {
    const { store, item, savedKeys, saveAndWait } = await openCreateScreen();

    await saveAndWait();
    await saveAndWait();
    await typeInto('#invoiceNumber', '502');
    await saveAndWait();

    expect(savedKeys).toHaveLength(3);
    expect(savedKeys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(savedKeys[1]).toBe(savedKeys[0]);
    expect(savedKeys[2]).not.toBe(savedKeys[0]);
    const bills = (await store.call('GET', '/api/sales')).body.data;
    expect(bills.totalResults).toBe(2);
    expect(await store.getStock(item._id)).toBe(8);
  });

  it('tells the user the bill was already saved when they change it after an error', async () => {
    const { store, item, saveAndWait } = await openCreateScreen();

    await saveAndWait();
    await typeInto('#invoiceNumber', '502');
    await saveAndWait();

    expect(sent.errorToasts).toEqual([
      'The database is not reachable. Try again in a minute.',
      'This bill was already saved before your change. Open it from Bills to change it.',
    ]);
    const bills = (await store.call('GET', '/api/sales')).body.data;
    expect(bills.totalResults).toBe(1);
    expect(bills.sales[0].invoiceNumber).toBe('501');
    expect(await store.getStock(item._id)).toBe(9);
  });
});
