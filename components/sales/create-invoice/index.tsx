'use client';

import { AutoComplete } from '@/components/auto-complete';
import { CalendarForm } from '@/components/calendar';
import {
  CustomServiceFormData,
  CustomServiceModal,
} from '@/components/sales/custom-service-modal';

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
import { LineAmountsOnPhone } from '@/components/sales/line-amounts-on-phone';
import { currencyFormat } from '@/helpers/currency-format';
import {
  ENTER_AMOUNT_PAID_MESSAGE,
  getDueAmountText,
  getOverpaidMessage,
  readAmountPaidBox,
} from '@/helpers/edit-invoice-money';
import { getBillTotals, getLineAmount } from '@/helpers/invoice-amounts';
import { toastRequestError } from '@/helpers/request-error-toast';
import { useDebounce } from '@/hooks/use-debounce';
import {
  BasicQueryParams,
  CreateInvoicePayload,
  Item,
} from '@/interfaces/payload.interface';
import {
  Inventory,
  InvoiceStatus,
  PaymentMethods,
} from '@/interfaces/response.interface';
import {
  INVOICE_NUMBER_LENGTH_MESSAGE,
  MAX_INVOICE_NUMBER_LENGTH,
} from '@/lib/bill-limits';
import { cn } from '@/lib/utils';
import { useGetAllCustomersQuery } from '@/store/services/customer';
import { useGetAllItemsFromInventoryQuery } from '@/store/services/inventory';
import { useCreateInvoiceMutation } from '@/store/services/sales';
import omit from 'lodash/omit';
import { Loader2, Minus, Plus, Settings, Trash2 } from 'lucide-react';
import { useRouter } from 'next/router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';

// Form errors type
interface FormErrors {
  customerId?: string;
  invoiceDate?: string;
  paymentMethod?: string;
  products?: string;
  invoiceNumber?: string;
  customerPaid?: string;
}

// Interface for selected items includes inventory items and custom services
interface SelectedItems
  extends Omit<
    Inventory,
    'updatedAt' | 'createdAt' | 'purchasePrice' | 'quantity'
  > {
  invoiceQuantity: number;
  discount: number;
  amount: number;
  isCustomService?: boolean;
}

interface FormData {
  customerId: string;
  invoiceDate: Date;
  paymentMethod: string;
  status: string;
  customerPaid: number;
  notes: string;
  vehicleNumber: string;
  invoiceNumber: string;
}
interface Calculation {
  beforeDiscountTotalAmount: number;
  afterDiscountTotalAmount: number;
  discount: number;
}

const CreateInvoice = () => {
  const router = useRouter();
  const [formData, setFormData] = useState<FormData>({
    customerId: '',
    invoiceDate: new Date(),
    paymentMethod: '',
    vehicleNumber: '',
    status: InvoiceStatus.UNPAID,
    notes: '',
    customerPaid: 0,
    invoiceNumber: '',
  });

  const [selectedItem, setSelectedItem] = useState<Inventory | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [selectedProducts, setSelectedProducts] = useState<SelectedItems[]>([]);
  const [calculations, setCalculations] = useState<Calculation>({
    afterDiscountTotalAmount: 0,
    beforeDiscountTotalAmount: 0,
    discount: 0,
  });
  const overpaidMessage = getOverpaidMessage(
    formData.customerPaid,
    calculations.afterDiscountTotalAmount,
    true
  );

  // Custom service modal state
  const [isCustomServiceModalOpen, setIsCustomServiceModalOpen] =
    useState(false);

  const [customerParams, setCustomerParams] = useState<BasicQueryParams>({
    limit: 10,
    page: 1,
  });

  const [inventoryItemsParams, setInventoryItemsParams] =
    useState<BasicQueryParams>({
      limit: 30,
      page: 1,
    });

  const [createInvoice, { isLoading }] = useCreateInvoiceMutation();
  // What the worker typed in Amount Paid; null while the box shows the paid amount of the form.
  const [paidBoxText, setPaidBoxText] = useState<string | null>(null);
  // One key per bill, so saving again after an error cannot save the bill twice.
  const [clientRequestId, setClientRequestId] = useState(() =>
    crypto.randomUUID()
  );

  // Debounce search inputs.
  const debouncedCustomerSearch = useDebounce(customerParams.search);
  const debouncedInventoryItemSearch = useDebounce(inventoryItemsParams.search);

  const { data: customers, error: customersError } = useGetAllCustomersQuery({
    limit: customerParams.limit,
    page: customerParams.page,
    search: debouncedCustomerSearch,
  });

  const { data: inventory, error: inventoryError } =
    useGetAllItemsFromInventoryQuery({
      limit: inventoryItemsParams.limit,
      page: inventoryItemsParams.page,
      search: debouncedInventoryItemSearch,
    });

  // Validate required fields and at least one product
  const validateForm = useCallback((): boolean => {
    const newErrors: FormErrors = {};

    if (!formData.customerId) {
      newErrors.customerId = 'Choose any Customer';
    }

    if (!formData.invoiceDate) {
      newErrors.invoiceDate = 'Choose Invoice Date';
    }

    if (selectedProducts.length === 0) {
      newErrors.products = 'At least one product is required';
    }

    if (!formData.invoiceNumber.trim()) {
      newErrors.invoiceNumber = INVOICE_NUMBER_LENGTH_MESSAGE;
    }

    if (paidBoxText !== null && paidBoxText.trim() === '') {
      newErrors.customerPaid = ENTER_AMOUNT_PAID_MESSAGE;
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0 && !overpaidMessage;
  }, [formData, selectedProducts, paidBoxText, overpaidMessage]);

  // Update form data and clear errors for that field
  const handleInputChange = useCallback(
    (field: keyof FormData, value: string | number | Date) => {
      setFormData((prev) => ({
        ...prev,
        [field]: value,
      }));
      if (errors[field as keyof FormErrors]) {
        setErrors((prev) => ({
          ...prev,
          [field]: undefined,
        }));
      }
    },
    [errors]
  );

  // When submitting, merge selected products into form data
  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (validateForm()) {
        const items: Item[] = selectedProducts.map(
          ({ _id, invoiceQuantity, __v, isCustomService, ...rest }) => ({
            ...rest,
            itemId: _id,
            quantity: invoiceQuantity,
            isCustomService: isCustomService || false,
          })
        );

        const invoiceData: CreateInvoicePayload = {
          ...formData,
          dueAmount:
            calculations.afterDiscountTotalAmount - formData.customerPaid,
          items,
          totalAmount: calculations.afterDiscountTotalAmount,
          discount: calculations.discount,
          notes: formData.notes,
          clientRequestId,
        };
        try {
          await createInvoice(invoiceData).unwrap();
        } catch (error) {
          toastRequestError(
            error,
            'The bill was not saved. Check the connection and try again.'
          );
          return;
        }
        setClientRequestId(crypto.randomUUID());
        router.push('/sales');
      }
    },
    [
      calculations.afterDiscountTotalAmount,
      calculations.discount,
      clientRequestId,
      createInvoice,
      formData,
      selectedProducts,
      validateForm,
      router,
    ]
  );

  // Update the invoice quantity while capping it to the available stock.
  const handleProductQuantityChange = useCallback(
    (index: number, quantity: number) => {
      setSelectedProducts((prev) =>
        prev.map((product, productIndex) =>
          productIndex === index
            ? {
                ...product,
                invoiceQuantity: quantity,
                amount: getLineAmount({ ...product, quantity }),
              }
            : product
        )
      );
    },
    []
  );

  // Remove a product from the selected list.
  const handleDeleteProduct = useCallback((index: number) => {
    setSelectedProducts((prev) => prev.filter((_, i) => i !== index));
  }, []);

  // Add custom service
  const handleAddCustomService = useCallback(
    (serviceData: CustomServiceFormData) => {
      const customId = `custom-${Date.now()}`;
      const quantity = serviceData.quantity || 0;
      setSelectedProducts((prev) => [
        ...prev,
        {
          _id: customId,
          name: serviceData.name,
          sellingPrice: serviceData.sellingPrice,
          units: quantity > 0 ? 'Piece' : '',
          invoiceQuantity: quantity,
          discount: 0,
          amount: getLineAmount({
            sellingPrice: serviceData.sellingPrice,
            quantity,
            isCustomService: true,
          }),
          __v: 0,
          isCustomService: true,
        },
      ]);
    },
    []
  );

  useEffect(() => {
    if (selectedProducts.length === 0) return;
    setErrors((prev) => ({ ...prev, products: undefined }));
  }, [selectedProducts.length]);

  // Filter inventory items that haven't already been selected
  const inventoryItems = useMemo(() => {
    const items = inventory?.data?.items ?? [];
    if (selectedProducts.length === 0) return items;
    return items.filter(
      (item) => !selectedProducts.some((product) => product._id === item._id)
    );
  }, [selectedProducts, inventory?.data?.items]);

  useEffect(() => {
    setCalculations((prev) => ({
      ...prev,
      ...getBillTotals(
        selectedProducts.map((product) => product.amount),
        prev.discount
      ),
    }));
  }, [calculations.discount, selectedProducts]);

  useEffect(() => {
    if (formData.status === InvoiceStatus.PAID) {
      setFormData((prev) => ({
        ...prev,
        customerPaid: calculations.afterDiscountTotalAmount,
      }));
    }
  }, [formData.status, calculations.afterDiscountTotalAmount]);

  return (
    <div className='flex h-full w-full flex-1 flex-col space-y-8 overflow-auto p-4 md:p-8'>
      <h2 className='text-2xl font-bold tracking-tight'>Create Invoice</h2>

      {(customersError || inventoryError) && (
        <div className='mb-4 rounded-md bg-red-100 p-2 text-red-700'>
          {customersError && <p>Error loading customers.</p>}
          {inventoryError && <p>Error loading inventory items.</p>}
        </div>
      )}

      <form onSubmit={async (e) => await handleSubmit(e)}>
        <div className='mb-6 grid grid-cols-1 items-end gap-6 md:grid-cols-3'>
          {/* Invoice Number */}
          <div className='relative space-y-2'>
            <Label>
              Invoice Number <span className='ml-1 text-red-500'>*</span>
            </Label>
            <Input
              id='invoiceNumber'
              onChange={(e) =>
                handleInputChange('invoiceNumber', e.target.value)
              }
              value={formData.invoiceNumber}
              maxLength={MAX_INVOICE_NUMBER_LENGTH}
              placeholder=''
            />
            {errors.invoiceNumber && (
              <p className='absolute bottom-[-20px] text-sm text-red-500'>
                {errors.invoiceNumber}
              </p>
            )}
          </div>
          {/* Customer Name */}
          <div className='relative space-y-2'>
            <Label>
              Customer Name <span className='ml-1 text-red-500'>*</span>
            </Label>
            <div className='flex gap-2'>
              <AutoComplete
                options={customers?.data?.customers || []}
                getOptionLabel={(option) => option?.name || ''}
                getOptionValue={(option) => option?._id || ''}
                selectedValue={undefined}
                onSelectedValueChange={(value) =>
                  handleInputChange('customerId', value?._id || '')
                }
                placeholder='Search Customer'
                className='w-full'
                isLoadingMore={false}
                shouldFilter={false}
                searchValue={customerParams?.search}
                onSearchValueChange={(value) =>
                  setCustomerParams((prev) => ({ ...prev, search: value }))
                }
              />
              {/* TODO: Implement functionality to add a new customer */}
              <Button type='button' size='icon'>
                <Plus />
              </Button>
            </div>
            {errors.customerId && (
              <p className='absolute bottom-[-20px] text-sm text-red-500'>
                {errors.customerId}
              </p>
            )}
          </div>

          {/* Invoice Date */}
          <div className='relative space-y-2'>
            <CalendarForm
              onChange={(date) => handleInputChange('invoiceDate', date)}
              selectedDate={formData.invoiceDate}
              label='Invoice Date'
              className='w-full'
            />
            {errors.invoiceDate && (
              <p className='absolute bottom-[-20px] text-sm text-red-500'>
                {errors.invoiceDate}
              </p>
            )}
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
              value={formData.status}
              onValueChange={(value) => {
                setPaidBoxText(null);
                handleInputChange('status', value);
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
              variant='secondary'
              onClick={() => setIsCustomServiceModalOpen(true)}
            >
              <Settings className='mr-2 h-4 w-4' />
              Add Custom Service
            </Button>
          </div>

          <div className='flex w-full gap-2'>
            <AutoComplete
              options={inventoryItems}
              getOptionLabel={(option) => option?.name || ''}
              getOptionValue={(option) => option?._id || ''}
              selectedValue={selectedItem}
              searchValue={inventoryItemsParams.search}
              onSearchValueChange={(value) =>
                setInventoryItemsParams((prev) => ({ ...prev, search: value }))
              }
              onSelectedValueChange={(option) => {
                if (!option) return;

                const rest = omit(option, [
                  'createdAt',
                  'updatedAt',
                  'purchasePrice',
                  'quantity',
                ]);

                setSelectedProducts((prev) => [
                  ...prev,
                  {
                    ...rest,
                    // availableQuantity: quantity, // available stock from inventory
                    invoiceQuantity: 1, // default invoice quantity
                    discount: 0,
                    amount: getLineAmount({ ...rest, quantity: 1 }),
                    isCustomService: false,
                  },
                ]);
                // Reset selected item to clear the AutoComplete input.
                setSelectedItem(null);
                setInventoryItemsParams((prev) => ({ ...prev, search: '' }));
              }}
              placeholder='Search items...'
              className='w-full'
              isLoadingMore={false}
              shouldFilter={false}
            />
            {/* TODO: Implement functionality to add a new product manually */}
            <Button type='button' size='icon'>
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
                  {/* <th className='px-4 py-3 text-left text-sm font-semibold'>
                    Discount
                  </th> */}
                  <th className='hidden px-4 py-3 text-left text-sm font-semibold md:table-cell'>
                    Amount
                  </th>
                  <th className='px-2 py-3 text-left text-sm font-semibold md:px-4'>
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {selectedProducts.map((product, index) => (
                  <tr
                    key={product._id}
                    className={cn(
                      'border-t',
                      product.isCustomService && 'bg-gray-50'
                    )}
                  >
                    <td className='break-words px-2 py-3 md:px-4'>
                      {product.name}
                      {product.isCustomService && (
                        <span className='ml-2 text-xs text-blue-600'>
                          {product.invoiceQuantity === 0
                            ? '(Service)'
                            : '(Custom item)'}
                        </span>
                      )}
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
                        product.invoiceQuantity === 0 ? (
                          <></>
                        ) : (
                          product.invoiceQuantity
                        )
                      ) : (
                        <Input
                          type='number'
                          value={product.invoiceQuantity.toString()}
                          onChange={(e) =>
                            handleProductQuantityChange(
                              index,
                              Number(e.target.value)
                            )
                          }
                          className='w-24 md:w-28'
                          min={0.001}
                          step={0.001}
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
                      <div className='flex gap-2'>
                        <Button
                          type='button'
                          size='icon'
                          variant='ghost'
                          className='text-red-500'
                          onClick={() => {
                            const indexToDelete = selectedProducts.findIndex(
                              (p) => p._id === product._id
                            );
                            if (indexToDelete !== -1) {
                              handleDeleteProduct(indexToDelete);
                            }
                          }}
                        >
                          <Trash2 className='h-4 w-4' />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {errors.products && (
            <p className='text-sm text-red-500'>{errors.products}</p>
          )}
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
                  value={calculations.discount.toString()}
                  max={calculations.beforeDiscountTotalAmount}
                  onChange={(e) => {
                    const discountAmount = Number(e.target.value);
                    setCalculations((prev) => ({
                      ...prev,
                      discount: discountAmount,
                    }));
                  }}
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
                    formData.status !== InvoiceStatus.PARTIALLY_PAID &&
                    paidBoxText === null
                  }
                  value={paidBoxText ?? formData.customerPaid.toString()}
                  max={calculations.afterDiscountTotalAmount}
                  aria-invalid={Boolean(errors.customerPaid)}
                  onChange={(e) => {
                    setPaidBoxText(e.target.value);
                    const payment = readAmountPaidBox(
                      e.target.value,
                      calculations.afterDiscountTotalAmount
                    );
                    if (!payment) return;
                    handleInputChange('status', payment.status);
                    handleInputChange('customerPaid', payment.customerPaid);
                    // A number at or above the total shows the total it was capped to.
                    if (payment.status === InvoiceStatus.PAID) {
                      setPaidBoxText(null);
                    }
                  }}
                />
              </div>
            </div>
            {errors.customerPaid && (
              <p className='text-right text-sm text-red-500'>
                {errors.customerPaid}
              </p>
            )}

            <div className='flex items-center justify-between gap-3'>
              <span className='whitespace-nowrap'>Due Amount</span>
              <span className='whitespace-nowrap font-bold'>
                {getDueAmountText(
                  calculations.afterDiscountTotalAmount -
                    formData.customerPaid,
                  paidBoxText,
                  overpaidMessage
                )}
              </span>
            </div>
            {overpaidMessage && (
              <p className='text-sm text-red-500'>{overpaidMessage}</p>
            )}
          </div>
        </div>

        <div className='mt-6 flex w-full items-end'>
          <Button type='submit' disabled={isLoading}>
            {isLoading ? (
              <>
                <Loader2 className='animate-spin' />
              </>
            ) : (
              'Create Invoice'
            )}
          </Button>
        </div>
      </form>

      {/* Custom Service Modal */}
      <CustomServiceModal
        isOpen={isCustomServiceModalOpen}
        onClose={() => setIsCustomServiceModalOpen(false)}
        onSubmit={handleAddCustomService}
      />
    </div>
  );
};

export default CreateInvoice;
