export type Credentials = { email: string; password: string };
export type User = { _id: string; email: string; name: string };
export type Login = User & { token: string };
export type Store = {
  _id: string;
  name: string;
  code: string;
  address?: string;
  contactDetails?: Partial<Contact>;
  isActive: boolean;
};
export type Page = { page?: number; limit?: number; search?: string };
type Totals = { totalPages: number; totalResults: number };
type RecordFields = { _id: string; createdAt: string; updatedAt: string };
export type ItemInput = {
  name: string;
  units: string;
  quantity: number;
  sellingPrice: number;
  purchasePrice: number;
};
export type Item = RecordFields & ItemInput;
export type Inventory = Totals & { items: Item[]; currentPage: number };

type Contact = {
  phone: string;
  email?: string | null;
  address?: string | null;
};
export type CustomerInput = {
  companyName: string;
  name: string;
  contactDetails: Contact;
  customerID?: string;
};
export type Customer = RecordFields & CustomerInput & { customerID: string };
export type Customers = Totals & { customers: Customer[]; currentPage: number };
export type DueFilter = 'due' | 'all';
export type CustomerWithDues = Customer & {
  dueAmount: number;
  dueBills: number;
  bills: number;
  lastBillDate: string | null;
};
export type CustomerPage = Totals & {
  customers: CustomerWithDues[];
  currentPage: number;
  summary: {
    owing: number;
    all: number;
    totalDue: number;
  };
};
export type SupplierInput = Omit<CustomerInput, 'customerID'>;
export type Supplier = RecordFields & SupplierInput;
export type Suppliers = Totals & { suppliers: Supplier[]; currentPage: number };
type InvoiceSummary = {
  id: string;
  invoiceNumber: string;
  date: string;
  customerPaid: number;
  dueAmount: number;
  status: InvoiceStatus;
};
export type CustomerDetails = {
  id: string;
  name: string;
  companyName: string;
  email: string;
  phone: string;
  address: string;
  status: string;
  customerSince: string;
  stats: {
    totalBusiness: number;
    dueAmount: number;
    totalInvoices: number;
    totalPaid: number;
  };
  recentSales: (InvoiceSummary & { amount: number; dueDate: string })[];
  paidSales: {
    id: string;
    invoiceNumber: string;
    date: string;
    amount: number;
    itemCount: number;
  }[];
};
export type UnpaidInvoices = {
  invoices: (InvoiceSummary & { totalAmount: number })[];
  stats: {
    totalInvoiceAmount: number;
    totalDueAmount: number;
    invoiceCount: number;
  };
};
export type InvoiceStatus = 'Paid' | 'Partially Paid' | 'Unpaid';
export type PaymentMethod = 'Cash' | 'Card' | 'Bank Transfer' | 'UPI';
export type InvoiceLine = Omit<ItemInput, 'purchasePrice'> & {
  itemId: string;
  amount: number;
  discount: number;
  isCustomService?: boolean;
};
export type InvoiceInput = {
  invoiceNumber: string;
  invoiceDate: string;
  customerId: string;
  items: InvoiceLine[];
  totalAmount: number;
  customerPaid: number;
  discount?: number;
  paymentMethod?: PaymentMethod;
  vehicleNumber?: string | null;
  notes?: string;
};
export type Sale = RecordFields &
  InvoiceInput & {
    dueAmount: number;
    status: InvoiceStatus;
    clientRequestId?: string;
  };
export type DayTotal = { day: string; billCount: number; totalAmount: number };
export type Sales = Totals & {
  dayTotals?: DayTotal[];
  current: number;
  sales: (Sale & { customerInfo?: Customer })[];
};
export type BillPage = Sales & { dayTotals: DayTotal[] };
type InvoiceCustomer = Omit<Customer, 'createdAt' | 'updatedAt'> | null;
export type Invoice = Omit<Sale, 'customerId'> & {
  customerId: InvoiceCustomer;
  customerDues: UnpaidInvoices;
};
export type CreatedInvoice = Sale & {
  customer: InvoiceCustomer;
  customerDues: UnpaidInvoices;
  stockAfterSave: Item[];
};
export type ShareRequest = {
  invoiceId: string;
  invoiceNumber: string;
  fileBase64: string;
  fileType: 'pdf' | 'jpg';
};
export type Dashboard = {
  stats: {
    totalRevenue: number;
    totalDue: number;
    totalCustomers: number;
    totalItems: number;
    customersWithDuesCount: number;
  };
  recentSales: (Pick<
    Sale,
    '_id' | 'invoiceNumber' | 'totalAmount' | 'status'
  > & {
    date: string;
    customerInfo: { name: string; companyName?: string };
  })[];
  lowStockItems: Item[];
  customersWithDues: {
    id: string;
    name: string;
    companyName: string;
    contactInfo: Partial<Contact>;
    dueAmount: number;
    invoiceCount: number;
    lastInvoiceDate: string;
  }[];
  monthlySalesData: { month: string; sales: number; revenue: number }[];
  revenueStatus: { name: InvoiceStatus; value: number }[];
};
