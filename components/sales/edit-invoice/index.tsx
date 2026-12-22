'use client';

import { AutoComplete } from '@/components/auto-complete';
import { CalendarForm } from '@/components/calendar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useLoading } from '@/context/loader-provider';
import { LineAmountsOnPhone } from '@/components/sales/line-amounts-on-phone';
import { currencyFormat } from '@/helpers/currency-format';
import { formatCustomerTitle } from '@/helpers/customer-title';
import {
  ENTER_AMOUNT_PAID_MESSAGE,
  getDueAmountText,
  getEditTotals,
  UNKNOWN_DUE_TEXT,
  getOverpaidMessage,
  getPaymentStatus,
  isSavedQuantity,
  readAmountPaidBox,
  SavedBillMoney,
} from '@/helpers/edit-invoice-money';
import { getLineAmount } from '@/helpers/invoice-amounts';
import { toastRequestError } from '@/helpers/request-error-toast';
import { useDebounce } from '@/hooks/use-debounce';
import {
  BasicQueryParams,
  Item,
  UpdateInvoicePayload,
} from '@/interfaces/payload.interface';
import { InvoiceStatus, PaymentMethods } from '@/interfaces/response.interface';
import {
  INVOICE_NUMBER_LENGTH_MESSAGE,
  MAX_INVOICE_NUMBER_LENGTH,
} from '@/lib/bill-limits';
import { useGetAllItemsFromInventoryQuery } from '@/store/services/inventory';
import {
  useGetInvoiceQuery,
  useUpdateInvoiceMutation,
} from '@/store/services/sales';
import { ArrowLeft, Minus, Plus, Save, Trash2 } from 'lucide-react';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

const EditInvoice = () => {
  const router = useRouter();
  const { id } = router.query;
  const { showLoader, hideLoader } = useLoading();

  const [inventoryItemsParams, setInventoryItemsParams] =
    useState<BasicQueryParams>({
      limit: 10,
      page: 1,
    });

  const debouncedInventoryItemSearch = useDebounce(inventoryItemsParams.search);
  // Queries
  const { data: invoiceData, isLoading: isInvoiceLoading } = useGetInvoiceQuery(
    id as string,
    {
      skip: !id,
    }
  );
  const { data: inventoryData } = useGetAllItemsFromInventoryQuery({
    limit: inventoryItemsParams.limit,
    page: inventoryItemsParams.page,
    search: debouncedInventoryItemSearch,
  });
  const [updateInvoice] = useUpdateInvoiceMutation();

  // Form state
  const [formData, setFormData] = useState<{
    customerId: string;
    invoiceDate: Date;
    paymentMethod: string;
    status: string;
    customerPaid: number;
    notes: string;
    vehicleNumber: string;
    invoiceNumber: string;
  }>({
    customerId: '',
    invoiceDate: new Date(),
    paymentMethod: '',
    vehicleNumber: '',
    status: InvoiceStatus.UNPAID,
    notes: '',
    customerPaid: 0,
    invoiceNumber: '',
  });

  // Products state
  const [selectedProducts, setSelectedProducts] = useState<Item[]>([]);

  const [discount, setDiscount] = useState(0);
  // The paid amount is sent only after the user changes the payment, never derived from a recomputed total.
  const [isPaymentChanged, setIsPaymentChanged] = useState(false);
  // What the worker typed in Amount Paid; null while the box shows the paid amount of the form.
  const [paidBoxText, setPaidBoxText] = useState<string | null>(null);
  const [isPaidBoxMissing, setIsPaidBoxMissing] = useState(false);

  const savedMoney = useMemo<SavedBillMoney>(() => {
    const invoice = invoiceData?.data;
    return {
      items: invoice?.items ?? [],
      discount: invoice?.discount || 0,
      totalAmount: invoice?.totalAmount ?? 0,
    };
  }, [invoiceData]);

  const calculations = useMemo(
    () => ({
      ...getEditTotals(selectedProducts, discount, savedMoney),
      discount,
    }),
    [selectedProducts, discount, savedMoney]
  );
  const customerPaid =
    isPaymentChanged && formData.status === InvoiceStatus.PAID
      ? calculations.afterDiscountTotalAmount
      : formData.customerPaid;
  const shownStatus = isPaymentChanged
    ? formData.status
    : getPaymentStatus(customerPaid, calculations.afterDiscountTotalAmount);
  const overpaidMessage = getOverpaidMessage(
    customerPaid,
    calculations.afterDiscountTotalAmount,
    isPaymentChanged
  );
  const dueAmount = calculations.afterDiscountTotalAmount - customerPaid;
  const dueAmountText = getDueAmountText(
    dueAmount,
    paidBoxText,
    overpaidMessage
  );

  // Populate form with existing invoice data
  useEffect(() => {
    if (invoiceData?.data) {
      const invoice = invoiceData.data;
      setFormData({
        customerId: invoice.customerId._id,
        invoiceDate: new Date(invoice.invoiceDate),
        paymentMethod: invoice.paymentMethod,
        vehicleNumber: invoice.vehicleNumber,
        status: invoice.status,
        notes: invoice.notes,
        customerPaid: invoice.customerPaid,
        invoiceNumber: invoice.invoiceNumber,
      });

      setSelectedProducts(
        invoice.items.map((item) => ({
          itemId: item.itemId,
          name: item.name,
          quantity: item.quantity,
          sellingPrice: item.sellingPrice,
          amount: item.amount,
          discount: item.discount || 0,
          units: item.units,
          isCustomService: item.isCustomService,
        }))
      );

      setDiscount(invoice.discount || 0);
      setIsPaymentChanged(false);
      setPaidBoxText(null);
      setIsPaidBoxMissing(false);
    }
  }, [invoiceData]);

  // Update form data
  const handleInputChange = useCallback(
    (field: keyof typeof formData, value: string | number | Date) => {
      setFormData((prev) => ({
        ...prev,
        [field]: value,
      }));
    },
    []
  );

  const changePayment = useCallback((status: string, paid: number) => {
    setIsPaymentChanged(true);
    setFormData((prev) => ({ ...prev, status, customerPaid: paid }));
  }, []);

  // Handle product quantity change
  const handleProductQuantityChange = useCallback(
    (index: number, quantity: number) => {
      setSelectedProducts((prev) =>
        prev.map((product, productIndex) =>
          productIndex === index
            ? {
                ...product,
                quantity,
                amount: getLineAmount({ ...product, quantity }),
              }
            : product
        )
      );
    },
    []
  );

  // Remove a product
  const handleDeleteProduct = useCallback((index: number) => {
    setSelectedProducts((prev) => prev.filter((_, i) => i !== index));
  }, []);

  // Add a new product
  const handleAddProduct = useCallback((inventoryItem: any) => {
    if (!inventoryItem) return;

    setSelectedProducts((prev) => [
      ...prev,
      {
        itemId: inventoryItem._id,
        name: inventoryItem.name,
        quantity: 1,
        sellingPrice: inventoryItem.sellingPrice,
        amount: getLineAmount({
          sellingPrice: inventoryItem.sellingPrice,
          quantity: 1,
        }),
        discount: 0,
        units: inventoryItem.units,
      },
    ]);
    setInventoryItemsParams((prev) => ({ ...prev, search: '' }));
  }, []);

  // Form submission
  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();

      // Validation
      if (!formData.customerId) {
        toast.error('Please select a customer');
        return;
      }

      if (selectedProducts.length === 0) {
        toast.error('Please add at least one product');
        return;
      }

      if (!formData.invoiceNumber.trim()) {
        toast.error(INVOICE_NUMBER_LENGTH_MESSAGE);
        return;
      }

      if (paidBoxText !== null && paidBoxText.trim() === '') {
        setIsPaidBoxMissing(true);
        return;
      }

      if (overpaidMessage) {
        toast.error(overpaidMessage);
        return;
      }

      try {
        showLoader();

        const invoicePayload: UpdateInvoicePayload = {
          customerId: formData.customerId,
          invoiceDate: formData.invoiceDate,
          paymentMethod: formData.paymentMethod,
          notes: formData.notes,
          vehicleNumber: formData.vehicleNumber,
          ...(isPaymentChanged
            ? { status: formData.status, customerPaid }
            : {}),
          updatedAt: invoiceData!.data!.updatedAt,
          items: selectedProducts,
          totalAmount: calculations.afterDiscountTotalAmount,
          discount: calculations.discount,
        };

        // Update the invoice
        await updateInvoice({
          id: id as string,
          payload: invoicePayload,
        }).unwrap();

        router.push('/sales');
      } catch (error) {
        toastRequestError(
          error,
          'The bill was not saved. Check the connection and try again.'
        );
      } finally {
        hideLoader();
      }
    },
    [
      formData,
      isPaymentChanged,
      customerPaid,
      paidBoxText,
      overpaidMessage,
      selectedProducts,
      calculations,
      id,
      updateInvoice,
      invoiceData,
      showLoader,
      hideLoader,
      router,
    ]
  );

  // Loading state
  if (isInvoiceLoading) {
    return (
      <div className='flex h-full w-full items-center justify-center p-8'>
        <div className='border-primary h-8 w-8 animate-spin rounded-full border-4 border-t-transparent'></div>
      </div>
    );
  }

  // If invoice not found
  if (!invoiceData?.data && !isInvoiceLoading) {
    return (
      <div className='flex h-full w-full flex-col items-center justify-center gap-4 p-8'>
        <div className='text-xl'>Invoice not found</div>
        <Button onClick={() => router.push('/sales')}>
          <ArrowLeft className='mr-2 h-4 w-4' />
          Back to Sales
        </Button>
      </div>
    );
  }

  return (
    <div className='flex h-full w-full flex-1 flex-col space-y-8 overflow-auto p-4 md:p-8'>
      <div className='flex items-center justify-between'>
        <h2 className='text-2xl font-bold tracking-tight'>Edit Invoice</h2>
        <Button variant='outline' onClick={() => router.push('/sales')}>
          <ArrowLeft className='mr-2 h-4 w-4' />
          Back to Sales
        </Button>
      </div>

      <form onSubmit={async (e) => await handleSubmit(e)}>
        <div className='mb-6 grid grid-cols-1 items-end gap-6 md:grid-cols-3'>
          {/* Invoice Number */}
          <div className='relative space-y-2'>
            <Label>
              Invoice Number <span className='ml-1 text-red-500'>*</span>
            </Label>
            <Input
              onChange={(e) =>
                handleInputChange('invoiceNumber', e.target.value)
              }
              value={formData.invoiceNumber}
              maxLength={MAX_INVOICE_NUMBER_LENGTH}
              placeholder=''
              disabled
            />
          </div>

          {/* Customer Name */}
          <div className='relative space-y-2'>
            <Label>
              Customer Name <span className='ml-1 text-red-500'>*</span>
            </Label>
            {/* The customer of a saved bill cannot change here; the full name wraps instead of being cut. */}
            <p className='border-input bg-muted/40 text-muted-foreground min-h-10 break-words rounded-md border px-3 py-2 text-sm'>
              {formatCustomerTitle(
                invoiceData?.data?.customerId.companyName,
                invoiceData?.data?.customerId.name
              )}
            </p>
          </div>

          {/* Invoice Date */}
          <div className='relative space-y-2'>
            <CalendarForm
              onChange={(date) => handleInputChange('invoiceDate', date)}
              selectedDate={formData.invoiceDate}
              label='Invoice Date'
              className='w-full'
            />
          </div>

          {/* Vehicle Number */}
          <div className='relative space-y-2'>
            <Label>Vehicle Number</Label>
            <Input
              onChange={(e) =>
                handleInputChange('vehicleNumber', e.target.value)
              }
              value={formData.vehicleNumber}
              placeholder='TG 08 M 0000'
            />
          </div>

          {/* Invoice Status */}
          <div className='relative space-y-2'>
            <Label>
              Invoice Status <span className='ml-1 text-red-500'>*</span>
            </Label>
            <Select
              value={shownStatus}
              onValueChange={(value) => {
                setPaidBoxText(null);
                setIsPaidBoxMissing(false);
                changePayment(
                  value,
                  value === InvoiceStatus.UNPAID ? 0 : customerPaid
                );
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder='Select Invoice Status' />
              </SelectTrigger>
              <SelectContent>
                {Object.values(InvoiceStatus).map((status) => (
                  <SelectItem key={status} value={status}>
                    {status}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Payment Method */}
          <div className='relative space-y-2'>
            <Label>Payment Method</Label>
            <Select
              value={formData.paymentMethod}
              onValueChange={(value) =>
                handleInputChange('paymentMethod', value)
              }
            >
              <SelectTrigger>
                <SelectValue placeholder='Select Payment Method' />
              </SelectTrigger>
              <SelectContent>
                {Object.values(PaymentMethods).map((method) => (
                  <SelectItem key={method} value={method}>
                    {method}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Products Section */}
        <div className='space-y-2'>
          <div className='flex items-center justify-between'>
            <Label>
              Products <span className='ml-1 text-red-500'>*</span>
            </Label>
            <Button
              type='button'
              size='sm'
              variant='outline'
              onClick={() => setSelectedProducts([])}
              className='mr-2'
            >
              Clear Items
            </Button>
          </div>

          <div className='flex w-full gap-2'>
            <AutoComplete
              options={
                inventoryData?.data?.items.filter(
                  (item) => !selectedProducts.some((p) => p.itemId === item._id)
                ) || []
              }
              getOptionLabel={(option) => option?.name || ''}
              getOptionValue={(option) => option?._id || ''}
              selectedValue={null}
              searchValue={inventoryItemsParams.search}
              onSearchValueChange={(value) =>
                setInventoryItemsParams((prev) => ({ ...prev, search: value }))
              }
              onSelectedValueChange={handleAddProduct}
              placeholder='Search items...'
              className='w-full'
              isLoadingMore={false}
              shouldFilter={false}
            />
            <Button type='button' size='icon' disabled>
              <Plus />
            </Button>
          </div>

          {/* Products Table */}
          <div className='overflow-x-auto rounded-lg border'>
            <table className='min-h-[200px] w-full'>
              <thead className='bg-gray-50'>
                <tr>
                  <th className='px-2 py-3 text-left text-sm font-semibold md:px-4'>
                    Product / Service
                  </th>
                  <th className='hidden px-4 py-3 text-left text-sm font-semibold md:table-cell'>
                    Unit
                  </th>
                  <th className='px-2 py-3 text-left text-sm font-semibold md:px-4'>
                    Quantity
                  </th>
                  <th className='hidden px-4 py-3 text-left text-sm font-semibold md:table-cell'>
                    Rate
                  </th>
                  <th className='hidden px-4 py-3 text-left text-sm font-semibold md:table-cell'>
                    Amount
                  </th>
                  <th className='px-2 py-3 text-left text-sm font-semibold md:px-4'>
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {selectedProducts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className='py-4 text-center text-gray-500'>
                      No products added. Search and select products above.
                    </td>
                  </tr>
                ) : (
                  selectedProducts.map((product, index) => (
                    <tr key={index} className='border-t'>
                      <td className='break-words px-2 py-3 md:px-4'>
                        {product.name}
                        <LineAmountsOnPhone
                          units={product.units}
                          rate={product.sellingPrice}
                          amount={product.amount}
                        />
                      </td>
                      <td className='hidden px-4 py-3 md:table-cell'>
                        {product.units}
                      </td>
                      <td className='px-2 py-3 md:px-4'>
                        {product.isCustomService ? (
                          product.quantity || ''
                        ) : (
                          <Input
                            type='number'
                            value={product.quantity}
                            onChange={(e) =>
                              handleProductQuantityChange(
                                index,
                                Number(e.target.value)
                              )
                            }
                            className='w-24 md:w-28'
                            min={0.001}
                            step={
                              isSavedQuantity(product, savedMoney)
                                ? 'any'
                                : 0.001
                            }
                          />
                        )}
                      </td>
                      <td className='hidden whitespace-nowrap px-4 py-3 md:table-cell'>
                        {currencyFormat(product.sellingPrice)}
                      </td>
                      <td className='hidden whitespace-nowrap px-4 py-3 md:table-cell'>
                        {currencyFormat(product.amount)}
                      </td>
                      <td className='px-2 py-3 md:px-4'>
                        <Button
                          type='button'
                          size='icon'
                          variant='ghost'
                          className='text-red-500'
                          onClick={() => handleDeleteProduct(index)}
                        >
                          <Trash2 className='h-4 w-4' />
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className='mt-6 flex w-full flex-col gap-6 md:flex-row'>
          {/* Notes Section */}
          <div className='flex w-full flex-col flex-wrap gap-2'>
            <Label htmlFor='notes'>Notes</Label>
            <Textarea
              placeholder='Enter Notes'
              id='notes'
              value={formData.notes}
              onChange={(e) => handleInputChange('notes', e.target.value)}
            />
          </div>

          {/* Billing Info */}
          <div className='flex w-full flex-col gap-2'>
            <div className='flex items-center justify-between gap-3'>
              <span className='whitespace-nowrap'>
                Total Amount Before Discount
              </span>
              <span className='whitespace-nowrap'>
                {currencyFormat(calculations.beforeDiscountTotalAmount)}
              </span>
            </div>
            <div className='flex items-center justify-between gap-3'>
              <Label
                htmlFor='discount'
                className='whitespace-nowrap text-sm font-normal md:text-base'
              >
                Discount
              </Label>
              <div className='flex items-center justify-center gap-1'>
                <Minus className='h-4 w-4' />
                ₹
                <Input
                  id='discount'
                  className='w-44'
                  type='number'
                  value={discount.toString()}
                  max={calculations.beforeDiscountTotalAmount}
                  onChange={(e) => setDiscount(Number(e.target.value))}
                />
              </div>
            </div>

            <div className='flex items-center justify-between gap-3'>
              <span className='whitespace-nowrap'>
                Total Amount After Discount
              </span>
              <span className='whitespace-nowrap'>
                {currencyFormat(calculations.afterDiscountTotalAmount)}
              </span>
            </div>

            <div className='flex items-center justify-between gap-3'>
              <Label
                htmlFor='amount-paid'
                className='whitespace-nowrap text-sm font-normal md:text-base'
              >
                Amount Paid
              </Label>
              <div className='flex items-center justify-center gap-1'>
                ₹
                <Input
                  id='amount-paid'
                  className='w-44'
                  type='number'
                  disabled={
                    shownStatus === InvoiceStatus.UNPAID && paidBoxText === null
                  }
                  value={paidBoxText ?? customerPaid.toString()}
                  aria-invalid={isPaidBoxMissing}
                  onChange={(e) => {
                    setPaidBoxText(e.target.value);
                    setIsPaidBoxMissing(false);
                    const payment = readAmountPaidBox(
                      e.target.value,
                      calculations.afterDiscountTotalAmount
                    );
                    if (!payment) return;
                    changePayment(payment.status, payment.customerPaid);
                    // A number at or above the total shows the total it was capped to.
                    if (payment.status === InvoiceStatus.PAID) {
                      setPaidBoxText(null);
                    }
                  }}
                />
              </div>
            </div>
            {isPaidBoxMissing && (
              <p className='text-destructive text-right text-sm'>
                {ENTER_AMOUNT_PAID_MESSAGE}
              </p>
            )}

            <div className='flex items-center justify-between gap-3'>
              <span className='whitespace-nowrap'>Due Amount</span>
              <span
                className={
                  dueAmount > 0 || dueAmountText === UNKNOWN_DUE_TEXT
                    ? 'text-destructive whitespace-nowrap font-bold'
                    : 'whitespace-nowrap font-bold text-green-600'
                }
              >
                {dueAmountText}
              </span>
            </div>
            {overpaidMessage && (
              <p className='text-destructive text-sm'>{overpaidMessage}</p>
            )}
          </div>
        </div>

        <div className='mt-6 flex w-full items-end justify-end gap-2'>
          <Button
            type='button'
            variant='outline'
            onClick={() => router.push('/sales')}
          >
            Cancel
          </Button>
          <Button type='submit'>
            <Save className='mr-2 h-4 w-4' />
            Update Invoice
          </Button>
        </div>
      </form>
    </div>
  );
};

export default EditInvoice;
