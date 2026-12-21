// models/dashboard/dashboard.service.ts
import Customer from '@/models/customers/customer.model';
import { countCustomersWithDues } from '@/models/customers/customer.service';
import Inventory from '@/models/inventory/inventory.model';
import { InvoiceStatus } from '@/models/sales/interface';
import Sales from '@/models/sales/sales.modal';
import {
  INDIA_TIME_ZONE,
  INDIA_UTC_OFFSET,
  toIndiaDay,
} from '@/models/sales/sales.service';
import mongoose from 'mongoose';

/**
 * Fetches all the data needed for the dashboard in an efficient manner
 */
export const fetchDashboardData = async (storeId: mongoose.Types.ObjectId) => {
  const [
    { totalRevenue, totalDue, revenueStatus },
    totalCustomers,
    totalItems,
    customersWithDues,
    customersWithDuesCount,
    monthlySalesData,
    recentSales,
    lowStockItems,
  ] = await Promise.all([
    getSalesTotals(storeId),
    Customer.countDocuments({ isActive: true, storeId }),
    Inventory.countDocuments({ isActive: true, storeId }),
    getCustomersWithDues(storeId),
    countCustomersWithDues(storeId),
    getMonthlySalesData(storeId, Number(toIndiaDay(new Date()).slice(0, 4))),
    getRecentSales(storeId),
    getLowStockItems(storeId),
  ]);

  return {
    totalRevenue,
    totalDue,
    totalCustomers,
    totalItems,
    customersWithDues,
    customersWithDuesCount,
    monthlySalesData,
    revenueStatus,
    recentSales,
    lowStockItems,
  };
};

const REVENUE_CHART_STATUSES = [
  InvoiceStatus.PAID,
  InvoiceStatus.PARTIALLY_PAID,
  InvoiceStatus.UNPAID,
];

const getSalesTotals = async (storeId: mongoose.Types.ObjectId) => {
  const totalsByStatus = await Sales.aggregate<{
    _id: string;
    revenue: number;
    due: number;
  }>([
    { $match: { isActive: true, storeId } },
    {
      $group: {
        _id: '$status',
        revenue: { $sum: '$totalAmount' },
        due: { $sum: '$dueAmount' },
      },
    },
  ]);

  return {
    totalRevenue: totalsByStatus.reduce((sum, row) => sum + row.revenue, 0),
    totalDue: totalsByStatus.reduce((sum, row) => sum + row.due, 0),
    revenueStatus: REVENUE_CHART_STATUSES.map((status) => ({
      name: status,
      value: totalsByStatus.find((row) => row._id === status)?.revenue ?? 0,
    })),
  };
};

/**
 * Get customers with outstanding dues
 */
const getCustomersWithDues = async (storeId: mongoose.Types.ObjectId) => {
  // Use aggregation to group dues by customer
  const customerDues = await Sales.aggregate([
    {
      $match: { isActive: true, storeId, dueAmount: { $gt: 0 } },
    },
    {
      $group: {
        _id: '$customerId',
        dueAmount: { $sum: '$dueAmount' },
        invoiceCount: { $sum: 1 },
        lastInvoiceDate: { $max: '$invoiceDate' },
      },
    },
    { $sort: { dueAmount: -1 } },
    { $limit: 5 },
  ]);

  // Get customer details for these customers
  const customerIds = customerDues.map((item) => item._id);
  const customers = await Customer.find({
    _id: { $in: customerIds },
    storeId,
    isActive: true,
  }).lean();

  // Combine customer details with dues info
  return customerDues
    .map((due) => {
      const customer = customers.find(
        (c) => c._id.toString() === due._id.toString()
      );
      if (!customer) return null;

      return {
        id: customer._id,
        name: customer.name,
        companyName: customer.companyName,
        contactInfo: {
          phone: customer.contactDetails?.phone,
          email: customer.contactDetails?.email,
        },
        dueAmount: due.dueAmount,
        invoiceCount: due.invoiceCount,
        lastInvoiceDate: due.lastInvoiceDate,
      };
    })
    .filter(Boolean);
};

/**
 * Get monthly sales data for the given year
 */
const getMonthlySalesData = async (
  storeId: mongoose.Types.ObjectId,
  year: number
) => {
  // Use aggregation to calculate monthly sales and revenue
  const monthlyData = await Sales.aggregate([
    {
      $match: {
        isActive: true,
        storeId,
        invoiceDate: {
          $gte: new Date(`${year}-01-01T00:00:00${INDIA_UTC_OFFSET}`),
          $lt: new Date(`${year + 1}-01-01T00:00:00${INDIA_UTC_OFFSET}`),
        },
      },
    },
    {
      $group: {
        _id: {
          month: {
            $month: { date: '$invoiceDate', timezone: INDIA_TIME_ZONE },
          },
        },
        sales: { $sum: 1 },
        revenue: { $sum: '$totalAmount' },
      },
    },
    { $sort: { '_id.month': 1 } },
  ]);

  // Convert to the format needed for charts
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];

  // Initialize with zeros
  const result = months.map((month) => ({
    month,
    sales: 0,
    revenue: 0,
  }));

  // Fill in actual data
  monthlyData.forEach((item) => {
    const monthIndex = item._id.month - 1;
    result[monthIndex].sales = item.sales;
    result[monthIndex].revenue = item.revenue;
  });

  return result;
};

const NEWEST_DATE_THEN_ENTRY_ORDER = { invoiceDate: -1, _id: 1 } as const;

/**
 * Get recent sales
 */
const getRecentSales = async (storeId: mongoose.Types.ObjectId) => {
  const sales = await Sales.find({ isActive: true, storeId })
    .sort(NEWEST_DATE_THEN_ENTRY_ORDER)
    .limit(5)
    .select('invoiceNumber totalAmount status invoiceDate customerId')
    .populate<{
      customerId: { name?: string; companyName?: string } | null;
    }>({
      path: 'customerId',
      select: 'name companyName',
    })
    .lean();

  return sales.map((sale) => ({
    _id: sale._id,
    customerInfo: {
      name: sale.customerId?.name || 'Unknown',
      companyName: sale.customerId?.companyName || '',
    },
    invoiceNumber: sale.invoiceNumber,
    totalAmount: sale.totalAmount,
    status: sale.status,
    date: sale.invoiceDate,
  }));
};

/**
 * Get low stock items
 */
const getLowStockItems = async (storeId: mongoose.Types.ObjectId) => {
  return await Inventory.find({
    isActive: true,
    storeId,
    quantity: { $lt: 10 },
  })
    .sort({ quantity: 1 })
    .limit(5)
    .lean();
};

/**
 * Calculate percentage change in revenue from previous month
 */
export const calculateRevenueChange = async (
  storeId: mongoose.Types.ObjectId
) => {
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  // Get current month revenue
  const currentMonthRevenue = await Sales.aggregate([
    {
      $match: {
        isActive: true,
        storeId,
        invoiceDate: {
          $gte: new Date(currentYear, currentMonth, 1),
          $lt: new Date(currentYear, currentMonth + 1, 1),
        },
      },
    },
    {
      $group: {
        _id: null,
        total: { $sum: '$totalAmount' },
      },
    },
  ]);

  // Get previous month revenue
  const previousMonthRevenue = await Sales.aggregate([
    {
      $match: {
        isActive: true,
        storeId,
        invoiceDate: {
          $gte: new Date(currentYear, currentMonth - 1, 1),
          $lt: new Date(currentYear, currentMonth, 1),
        },
      },
    },
    {
      $group: {
        _id: null,
        total: { $sum: '$totalAmount' },
      },
    },
  ]);

  const currentTotal = currentMonthRevenue[0]?.total || 0;
  const previousTotal = previousMonthRevenue[0]?.total || 0;

  if (previousTotal === 0) return 0;

  return Number(
    (((currentTotal - previousTotal) / previousTotal) * 100).toFixed(1)
  );
};

/**
 * Calculate percentage change in due amount from previous month
 */
export const calculateDueAmountChange = async (
  storeId: mongoose.Types.ObjectId
) => {
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  // Get current month dues
  const currentMonthDues = await Sales.aggregate([
    {
      $match: {
        isActive: true,
        storeId,
        invoiceDate: {
          $gte: new Date(currentYear, currentMonth, 1),
          $lt: new Date(currentYear, currentMonth + 1, 1),
        },
      },
    },
    {
      $group: {
        _id: null,
        total: { $sum: '$dueAmount' },
      },
    },
  ]);

  // Get previous month dues
  const previousMonthDues = await Sales.aggregate([
    {
      $match: {
        isActive: true,
        storeId,
        invoiceDate: {
          $gte: new Date(currentYear, currentMonth - 1, 1),
          $lt: new Date(currentYear, currentMonth, 1),
        },
      },
    },
    {
      $group: {
        _id: null,
        total: { $sum: '$dueAmount' },
      },
    },
  ]);

  const currentTotal = currentMonthDues[0]?.total || 0;
  const previousTotal = previousMonthDues[0]?.total || 0;

  if (previousTotal === 0) return 0;

  return Number(
    (((currentTotal - previousTotal) / previousTotal) * 100).toFixed(1)
  );
};

/**
 * Calculate percentage change in customer count
 */
export const calculateCustomerChange = async (
  storeId: mongoose.Types.ObjectId
) => {
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  // Count customers created in current month
  const currentMonthCustomers = await Customer.countDocuments({
    storeId,
    createdAt: {
      $gte: new Date(currentYear, currentMonth, 1),
      $lt: new Date(currentYear, currentMonth + 1, 1),
    },
  });

  // Count customers created in previous month
  const previousMonthCustomers = await Customer.countDocuments({
    storeId,
    createdAt: {
      $gte: new Date(currentYear, currentMonth - 1, 1),
      $lt: new Date(currentYear, currentMonth, 1),
    },
  });

  if (previousMonthCustomers === 0) return 0;

  return Number(
    (
      ((currentMonthCustomers - previousMonthCustomers) /
        previousMonthCustomers) *
      100
    ).toFixed(1)
  );
};

/**
 * Calculate percentage change in inventory count
 */
export const calculateInventoryChange = async (
  storeId: mongoose.Types.ObjectId
) => {
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  // Count inventory items created in current month
  const currentMonthItems = await Inventory.countDocuments({
    storeId,
    createdAt: {
      $gte: new Date(currentYear, currentMonth, 1),
      $lt: new Date(currentYear, currentMonth + 1, 1),
    },
  });

  // Count inventory items created in previous month
  const previousMonthItems = await Inventory.countDocuments({
    storeId,
    createdAt: {
      $gte: new Date(currentYear, currentMonth - 1, 1),
      $lt: new Date(currentYear, currentMonth, 1),
    },
  });

  if (previousMonthItems === 0) return 0;

  return Number(
    (
      ((currentMonthItems - previousMonthItems) / previousMonthItems) *
      100
    ).toFixed(1)
  );
};
