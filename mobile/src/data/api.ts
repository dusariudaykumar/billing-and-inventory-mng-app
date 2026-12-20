import {
  createApi,
  fetchBaseQuery,
  type FetchArgs,
  type FetchBaseQueryError,
  type BaseQueryFn,
} from '@reduxjs/toolkit/query/react';
import { checkVersion, type UpdateInfo } from './update';
import { toPaise } from '@/format';
import { isCurrent, signOut, type Session } from './session';
import type {
  Credentials,
  User,
  Login,
  Store,
  Dashboard,
  Page,
  Sales,
  Sale,
  Invoice,
  InvoiceInput,
  PaymentMethod,
  ShareRequest,
  Inventory,
  Item,
  ItemInput,
  Customers,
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

type ApiError = { status: FetchBaseQueryError['status']; message: string };
export const conflict = 'Changed on another device. Reload.';

function describeError(error: FetchBaseQueryError): ApiError {
  const status =
    error.status === 'PARSING_ERROR' ? error.originalStatus : error.status;
  if (status === 409) return { status, message: conflict };
  if (status === 503)
    return { status, message: 'The server is unavailable. Please try again.' };
  if (typeof status !== 'number')
    return {
      status,
      message: 'Could not reach the server. Check your connection.',
    };
  const data = error.data;
  const message =
    data &&
    typeof data === 'object' &&
    'message' in data &&
    typeof data.message === 'string'
      ? data.message
      : `The request failed (HTTP ${status}).`;
  return { status, message };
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
    if (error.status === 401 && session && isCurrent(session)) signOut();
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
          response?.message || 'The server returned an incomplete response.',
      },
    };
  }
  return { data: api.endpoint === 'signup' ? response.message : response.data };
};

const saleTags = ['Sales', 'Dashboard', 'Customers'] as const;
const invoiceTags = [...saleTags, 'Inventory'] as const;
const itemTags = ['Inventory', 'Dashboard'] as const;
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
    providesTags: ['Customers' as const],
  };
}

type InvoiceUpdate = Update<Omit<InvoiceInput, 'items' | 'totalAmount'>> &
  (
    | Pick<InvoiceInput, 'items' | 'totalAmount'>
    | { items?: never; totalAmount?: number }
  );

export const api = createApi({
  baseQuery,
  refetchOnMountOrArgChange: true,
  refetchOnFocus: true,
  tagTypes: [...invoiceTags, 'Suppliers'],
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
    stores: build.query<Store[], void>({ query: () => ({ url: 'stores' }) }),
    store: build.query<Store, string>({
      query: (id) => ({ url: 'stores', params: { id } }),
    }),
    dashboard: build.query<Dashboard, void>({
      query: () => ({ url: 'dashboard' }),
      providesTags: ['Dashboard'],
    }),
    today: build.query<{ count: number; total: number }, number>({
      async queryFn(midnight, _api, _options, fetch) {
        // Dashboard returns only five bills. Sales pages are sorted by creation time.
        const bills = new Map<string, number>();
        for (let page = 1; ; page++) {
          const result = await fetch({
            url: 'sales',
            params: { page, limit: 25 },
          });
          if (result.error) return { error: result.error };
          const { sales, totalPages } = result.data as Sales;
          for (const bill of sales) {
            if (Date.parse(bill.createdAt) >= midnight)
              bills.set(bill._id, toPaise(bill.totalAmount));
          }
          if (
            page >= totalPages ||
            sales.some((bill) => Date.parse(bill.createdAt) < midnight)
          )
            break;
        }
        return {
          data: {
            count: bills.size,
            total:
              Array.from(bills.values()).reduce(
                (sum, value) => sum + value,
                0
              ) / 100,
          },
        };
      },
      providesTags: ['Sales'],
    }),
    sales: build.query<Sales, Page>({
      query: (params) => ({ url: 'sales', params }),
      providesTags: ['Sales'],
    }),
    invoice: build.query<Invoice, string>({
      query: (id) => ({ url: 'sales', params: { id } }),
      providesTags: ['Sales'],
    }),
    createInvoice: build.mutation<
      Sale,
      InvoiceInput & { clientRequestId: string }
    >({
      query: (body) => ({ url: 'sales', method: 'POST', body }),
      invalidatesTags: invoiceTags,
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
      { id: string; amount: number; paymentMethod: PaymentMethod }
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
    shareLink: build.mutation<
      { shareableLink: string; fileName: string },
      ShareRequest
    >({
      query: (body) => ({ url: 'invoice/share-link', method: 'POST', body }),
    }),
    inventory: build.query<Inventory, Page>({
      query: (params) => ({ url: 'inventory', params }),
      providesTags: ['Inventory'],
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
    addStock: build.mutation<Item, { id: string; addQuantity: number }>({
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
    customers: build.query<Customers, Page>({
      query: (params) => ({ url: 'customers', params }),
      providesTags: ['Customers'],
    }),
    owingCustomers: build.infiniteQuery<
      CustomerPage,
      { search: string },
      number
    >(customerPages('due')),
    allCustomers: build.infiniteQuery<CustomerPage, { search: string }, number>(
      customerPages('all')
    ),
    customer: build.query<CustomerDetails, string>({
      query: (id) => ({ url: 'customers', params: { id } }),
      providesTags: ['Customers'],
    }),
    unpaidInvoices: build.query<UnpaidInvoices, string>({
      query: (id) => ({
        url: 'customers',
        params: { id, unpaidInvoices: true },
      }),
      providesTags: ['Customers'],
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
      invalidatesTags: ['Suppliers'],
    }),
  }),
});
