import {
  createApi,
  fetchBaseQuery,
  type FetchArgs,
  type FetchBaseQueryError,
  type BaseQueryFn,
} from '@reduxjs/toolkit/query/react';
import { checkVersion, type UpdateInfo } from './update';
import { expireSession, type Session } from './session';
import type {
  Credentials,
  User,
  Login,
  Store,
  Dashboard,
  Page,
  Sales,
  BillPage,
  DayTotal,
  Sale,
  Invoice,
  CreatedInvoice,
  InvoiceInput,
  PaymentMethod,
  Inventory,
  Item,
  ItemInput,
  Customer,
  CustomerInput,
  CustomerDetails,
  UnpaidInvoices,
  CustomerPage,
  DueFilter,
  Supplier,
  SupplierInput,
  Suppliers,
} from './types';

const request = fetchBaseQuery({
  baseUrl: process.env.EXPO_PUBLIC_API_URL + '/api/',
  credentials: 'omit',
  timeout: 15000,
});

type ApiError = {
  status: FetchBaseQueryError['status'];
  message: string;
  /** A stable name for the refusal, when the server sends one. */
  code?: string;
};
export const conflict =
  'This was changed on another device. Check the newer details and save again.';

function describeError(error: FetchBaseQueryError): ApiError {
  const status =
    error.status === 'PARSING_ERROR' ? error.originalStatus : error.status;
  if (typeof status !== 'number')
    return {
      status,
      message: 'Could not reach the server. Check your connection and try again.',
    };
  // The 503 sentence is decided copy; the server's database message is not for the shop.
  if (status === 503)
    return { status, message: 'The server is unavailable. Please try again.' };
  const data = error.data;
  if (
    data &&
    typeof data === 'object' &&
    'message' in data &&
    typeof data.message === 'string' &&
    data.message.trim()
  ) {
    const code =
      'code' in data && typeof data.code === 'string' ? data.code : undefined;
    return { status, message: data.message, ...(code && { code }) };
  }
  if (status === 409) return { status, message: conflict };
  return { status, message: 'The server could not finish this. Try again.' };
}

const baseQuery: BaseQueryFn<FetchArgs, unknown, ApiError> = async (
  args,
  api,
  options
) => {
  const session = api.extra as Session | null;
  const scoped = args.url !== 'auth' && args.url !== 'stores';
  if (scoped && !session?.store) {
    return { error: { status: 400, message: 'Choose a store first.' } };
  }
  const result = await request(
    {
      ...args,
      params: scoped
        ? { ...args.params, storeId: session?.store?._id }
        : args.params,
      headers: session ? { Authorization: 'Bearer ' + session.token } : {},
    },
    api,
    options
  );
  if (result.error) {
    const error = describeError(result.error);
    if (error.status === 401 && session) expireSession(session);
    return { error };
  }
  const response = result.data as {
    success: boolean;
    data?: unknown;
    message?: string;
  };
  if (
    !response?.success ||
    (response.data == null &&
      args.method !== 'DELETE' &&
      api.endpoint !== 'signup')
  ) {
    return {
      error: {
        status: 'CUSTOM_ERROR',
        message:
          response?.message || 'The server sent an incomplete reply. Try again.',
      },
    };
  }
  return { data: api.endpoint === 'signup' ? response.message : response.data };
};

const saleTags = ['Sales', 'Dashboard', 'Customers'] as const;
export const invoiceTags = [...saleTags, 'Inventory'] as const;
const itemTags = ['Inventory', 'Dashboard'] as const;
type DataTag =
  | (typeof invoiceTags)[number]
  | { type: (typeof invoiceTags)[number]; id: string };
// Lists carry this id, so a new bill reloads them without reloading every open bill or customer.
const billLists = { type: 'Sales', id: 'LIST' } as const;
const customerLists = { type: 'Customers', id: 'LIST' } as const;
type Update<T> = { id: string; updatedAt: string } & Partial<T>;

function customerPages(filter: DueFilter) {
  return {
    infiniteQueryOptions: {
      initialPageParam: 1,
      getNextPageParam: ({ currentPage, totalPages }: CustomerPage) =>
        currentPage < totalPages ? currentPage + 1 : undefined,
    },
    query: ({
      queryArg,
      pageParam,
    }: {
      queryArg: { search: string };
      pageParam: number;
    }) => ({
      url: 'customers',
      params: {
        search: queryArg.search || undefined,
        filter,
        withDues: true,
        page: pageParam,
        limit: 25,
      },
    }),
    providesTags: [customerLists],
  };
}

type InvoiceUpdate = Update<Omit<InvoiceInput, 'items' | 'totalAmount'>> &
  (
    | Pick<InvoiceInput, 'items' | 'totalAmount'>
    | { items?: never; totalAmount?: number }
  );

function queryTags(...tags: DataTag[]) {
  return (_data: unknown, error?: ApiError) => {
    if (
      error &&
      (error.status === 503 ||
        error.status === 'FETCH_ERROR' ||
        error.status === 'TIMEOUT_ERROR')
    ) {
      return [...tags, 'Offline' as const];
    }
    return tags;
  };
}

export const api = createApi({
  baseQuery,
  refetchOnMountOrArgChange: true,
  tagTypes: [...invoiceTags, 'Offline', 'Suppliers'],
  endpoints: (build) => ({
    version: build.query<UpdateInfo | null, string>({ queryFn: checkVersion }),
    login: build.mutation<Login, Credentials>({
      query: (body) => ({ url: 'auth', method: 'POST', body }),
    }),
    signup: build.mutation<string, Credentials & { name: string }>({
      query: (body) => ({ url: 'auth', method: 'PUT', body }),
    }),
    verify: build.query<User, void>({ query: () => ({ url: 'auth' }) }),
    logout: build.mutation<void, void>({
      query: () => ({ url: 'auth', method: 'DELETE' }),
    }),
    stores: build.query<Store[], void>({
      query: () => ({ url: 'stores' }),
      providesTags: queryTags(),
    }),
    store: build.query<Store, string>({
      query: (id) => ({ url: 'stores', params: { id } }),
      providesTags: queryTags(),
    }),
    dashboard: build.query<Dashboard, void>({
      query: () => ({ url: 'dashboard' }),
      providesTags: queryTags('Dashboard'),
    }),
    today: build.query<DayTotal, string>({
      async queryFn(day, _api, _options, fetch) {
        const result = await fetch({
          url: 'sales',
          params: { sort: 'invoiceDate', limit: 1 },
        });
        if (result.error) return { error: result.error };
        const { dayTotals } = result.data as Sales;
        if (!Array.isArray(dayTotals)) {
          return {
            error: {
              status: 'CUSTOM_ERROR',
              message: 'Could not load the daily bill totals. Try again.',
            },
          };
        }
        return {
          data: dayTotals.find((entry) => entry.day === day) ?? {
            day,
            billCount: 0,
            totalAmount: 0,
          },
        };
      },
      providesTags: queryTags(billLists),
    }),
    billPages: build.infiniteQuery<BillPage, { search: string }, number>({
      infiniteQueryOptions: {
        initialPageParam: 1,
        getNextPageParam: ({ current, totalPages }) =>
          current < totalPages ? current + 1 : undefined,
      },
      query: ({ queryArg, pageParam }) => ({
        url: 'sales',
        params: { ...queryArg, page: pageParam, sort: 'invoiceDate' },
      }),
      providesTags: queryTags(billLists),
    }),
    // null when the next number would be too long to save; the shop then types one.
    nextInvoiceNumber: build.query<string | null, void>({
      query: () => ({ url: 'sales/next-invoice-number' }),
      transformResponse: (data: { invoiceNumber: string | null }) =>
        data.invoiceNumber,
      providesTags: [billLists],
    }),
    invoice: build.query<Invoice, string>({
      query: (id) => ({
        url: 'sales',
        params: { id, withCustomerDues: true },
      }),
      providesTags: (data, error, id) =>
        queryTags({ type: 'Sales', id })(data, error),
    }),
    createInvoice: build.mutation<
      CreatedInvoice,
      InvoiceInput & { clientRequestId: string }
    >({
      query: (body) => ({ url: 'sales', method: 'POST', body }),
      // Stock and the new bill are written from the reply in showCreatedInvoice.
      invalidatesTags: (created, _error, input) =>
        created
          ? [
              'Dashboard',
              billLists,
              customerLists,
              { type: 'Customers', id: input.customerId },
            ]
          : [...invoiceTags],
      async onQueryStarted(_input, { dispatch, getState, queryFulfilled }) {
        const outcome = await queryFulfilled.catch(() => null);
        // A failed create reaches the screen through the mutation result.
        if (outcome) showCreatedInvoice(outcome.data, dispatch, getState);
      },
    }),
    updateInvoice: build.mutation<Sale, InvoiceUpdate>({
      query: ({ id, ...body }) => ({
        url: 'sales',
        method: 'PUT',
        params: { id },
        body,
      }),
      invalidatesTags: invoiceTags,
    }),
    addPayment: build.mutation<
      Sale,
      {
        id: string;
        amount: number;
        paymentMethod: PaymentMethod;
        clientRequestId: string;
      }
    >({
      query: ({ id, ...body }) => ({
        url: 'sales',
        method: 'PATCH',
        params: { id },
        body,
      }),
      invalidatesTags: saleTags,
    }),
    deleteInvoice: build.mutation<void, string>({
      query: (id) => ({ url: 'sales', method: 'DELETE', params: { id } }),
      invalidatesTags: invoiceTags,
    }),
    inventory: build.query<Inventory, Page>({
      query: (params) => ({ url: 'inventory', params }),
      providesTags: queryTags('Inventory'),
    }),
    stock: build.query<Item[], void>({
      query: () => ({ url: 'inventory', params: { all: true } }),
      transformResponse: (data: Inventory) => data.items,
      providesTags: queryTags('Inventory'),
    }),
    createItem: build.mutation<Item, ItemInput>({
      query: (body) => ({ url: 'inventory', method: 'POST', body }),
      invalidatesTags: itemTags,
    }),
    updateItem: build.mutation<Item, Update<ItemInput>>({
      query: ({ id, ...body }) => ({
        url: 'inventory',
        method: 'PUT',
        params: { id },
        body,
      }),
      invalidatesTags: itemTags,
    }),
    addStock: build.mutation<
      Item,
      { id: string; addQuantity: number; clientRequestId: string }
    >({
      query: ({ id, ...body }) => ({
        url: 'inventory',
        method: 'PATCH',
        params: { id },
        body,
      }),
      invalidatesTags: itemTags,
    }),
    deleteItem: build.mutation<void, string>({
      query: (id) => ({ url: 'inventory', method: 'DELETE', params: { id } }),
      invalidatesTags: itemTags,
    }),
    owingCustomers: build.infiniteQuery<
      CustomerPage,
      { search: string },
      number
    >(customerPages('due')),
    allCustomers: build.infiniteQuery<CustomerPage, { search: string }, number>(
      customerPages('all')
    ),
    billCustomers: build.query<CustomerPage, string>({
      query: (search) => ({
        url: 'customers',
        params: search
          ? { search, filter: 'all', withDues: true, page: 1, limit: 20 }
          : { filter: 'recent', withDues: true, page: 1, limit: 5 },
      }),
      providesTags: queryTags(customerLists),
    }),
    customer: build.query<CustomerDetails, string>({
      query: (id) => ({ url: 'customers', params: { id } }),
      providesTags: (data, error, id) =>
        queryTags({ type: 'Customers', id })(data, error),
    }),
    unpaidInvoices: build.query<UnpaidInvoices, string>({
      query: (id) => ({
        url: 'customers',
        params: { id, unpaidInvoices: true },
      }),
      providesTags: (data, error, id) =>
        queryTags({ type: 'Customers', id })(data, error),
    }),
    createCustomer: build.mutation<Customer, CustomerInput>({
      query: (body) => ({ url: 'customers', method: 'POST', body }),
      invalidatesTags: ['Customers', 'Dashboard'],
    }),
    updateCustomer: build.mutation<
      Customer,
      { id: string } & Partial<CustomerInput>
    >({
      query: ({ id, ...body }) => ({
        url: 'customers',
        method: 'PUT',
        params: { id },
        body,
      }),
      invalidatesTags: saleTags,
    }),
    deleteCustomer: build.mutation<void, string>({
      query: (id) => ({ url: 'customers', method: 'DELETE', params: { id } }),
      invalidatesTags: saleTags,
    }),
    suppliers: build.infiniteQuery<Suppliers, { search: string }, number>({
      infiniteQueryOptions: {
        initialPageParam: 1,
        getNextPageParam: ({ currentPage, totalPages }) =>
          currentPage < totalPages ? currentPage + 1 : undefined,
      },
      query: ({ queryArg, pageParam }) => ({
        url: 'suppliers',
        params: {
          search: queryArg.search || undefined,
          page: pageParam,
          limit: 25,
        },
      }),
      providesTags: ['Suppliers'],
    }),
    createSupplier: build.mutation<Supplier, SupplierInput>({
      query: (body) => ({ url: 'suppliers', method: 'POST', body }),
      invalidatesTags: ['Suppliers'],
    }),
    updateSupplier: build.mutation<Supplier, { id: string } & SupplierInput>({
      query: ({ id, ...body }) => ({
        url: 'suppliers',
        method: 'PUT',
        params: { id },
        body,
      }),
      invalidatesTags: ['Suppliers'],
    }),
    deleteSupplier: build.mutation<void, string>({
      query: (id) => ({ url: 'suppliers', method: 'DELETE', params: { id } }),
      // A failed delete changed nothing; a reload would only fail again with a second card.
      invalidatesTags: (_result, error) => (error ? [] : ['Suppliers']),
    }),
  }),
});

type CacheDispatch = (action: unknown) => unknown;

/** Shows a new bill without another call: the bill goes into its cache, and its items' new counts into every stock list.
 * Other open bills of the customer reload, because their dues changed. */
function showCreatedInvoice(
  created: CreatedInvoice,
  dispatch: CacheDispatch,
  getState: () => unknown
) {
  const { customer, customerDues, stockAfterSave, ...sale } = created;
  dispatch(
    api.util.upsertQueryEntries([
      {
        endpointName: 'invoice',
        arg: created._id,
        value: { ...sale, customerId: customer, customerDues },
      },
    ])
  );
  const state = getState() as Parameters<
    typeof api.util.selectCachedArgsForQuery
  >[0];
  const otherBillsOfCustomer = api.util
    .selectCachedArgsForQuery(state, 'invoice')
    .filter(
      (id) =>
        id !== created._id &&
        api.endpoints.invoice.select(id)(state).data?.customerId?._id ===
          customer?._id
    );
  dispatch(
    api.util.invalidateTags(
      otherBillsOfCustomer.map((id) => ({ type: 'Sales', id }))
    )
  );
  const counted = new Map(stockAfterSave.map((item) => [item._id, item]));
  const withNewCounts = (items: Item[]) =>
    items.forEach((item, index) => {
      const after = counted.get(item._id);
      if (after) items[index] = after;
    });
  dispatch(api.util.updateQueryData('stock', undefined, withNewCounts));
  for (const page of api.util.selectCachedArgsForQuery(state, 'inventory')) {
    dispatch(
      api.util.updateQueryData('inventory', page, (inventory) =>
        withNewCounts(inventory.items)
      )
    );
  }
}
