'use client';
import { Modal } from '@/components/modal';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AddNewItemToInventoryPayload,
  Inventory,
  Units,
} from '@/interfaces/response.interface';
import { InventoryFormData, inventorySchema } from '@/lib/schemas';
import { zodResolver } from '@hookform/resolvers/zod';
import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';

interface Props {
  isOpen: boolean;
  OnClose: () => void;
  item?: Inventory;
  /** `changed` holds only the fields the user edited, so an edit never sends back a stock it did not touch. */
  onSubmit: (
    item: AddNewItemToInventoryPayload,
    changed: Partial<AddNewItemToInventoryPayload>
  ) => void;
  formError?: string;
}

const DEFAULT_VALUES = {
  name: '',
  purchasePrice: 1,
  sellingPrice: 1,
  quantity: 99,
  units: Units.PIECE,
};

// The phone app saves "pcs" and "kg"; an older unit such as "m" stays as its own choice, as in the app.
const toUnitOption = (units: string) => {
  if (/^kg$/i.test(units)) return Units.KG;
  return /^(piece|pcs)$/i.test(units) ? Units.PIECE : units;
};

const valuesOf = (item?: Inventory): InventoryFormData => ({
  name: item?.name ?? DEFAULT_VALUES.name,
  purchasePrice: item?.purchasePrice ?? DEFAULT_VALUES.purchasePrice,
  sellingPrice: item?.sellingPrice ?? DEFAULT_VALUES.sellingPrice,
  quantity: item?.quantity ?? DEFAULT_VALUES.quantity,
  units: item ? toUnitOption(item.units) : DEFAULT_VALUES.units,
});

export const ItemModal: React.FC<Props> = ({
  OnClose,
  isOpen,
  item,
  onSubmit,
  formError,
}) => {
  const form = useForm<InventoryFormData>({
    resolver: zodResolver(inventorySchema),
    defaultValues: valuesOf(item),
  });

  // A reloaded item fills the fields the user has not touched; typed fields keep their values.
  useEffect(() => {
    if (item) form.reset(valuesOf(item), { keepDirtyValues: true });
  }, [item, form]);

  const unitOptions = Array.from(
    new Set<string>([...Object.values(Units), form.getValues('units')])
  );

  const handleSubmit = async (value: InventoryFormData) => {
    const newItem: AddNewItemToInventoryPayload = {
      name: value.name,
      purchasePrice: value.purchasePrice,
      quantity: value.quantity,
      sellingPrice: value.sellingPrice,
      units: value.units,
    };
    const changedFields = Object.keys(form.formState.dirtyFields) as Array<
      keyof AddNewItemToInventoryPayload
    >;
    const changed = Object.fromEntries(
      changedFields.map((field) => [field, newItem[field]])
    );
    onSubmit(newItem, changed);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={OnClose}
      title={item ? 'Add Stock in' : 'Add Item'}
      description={
        item
          ? 'Change the item details and save.'
          : 'Enter the new item details.'
      }
    >
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(handleSubmit)}
          className='w-full space-y-4'
        >
          <div className='grid w-full grid-cols-1 gap-4 sm:grid-cols-2'>
            {/* Name Field */}
            <FormField
              control={form.control}
              name='name'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Item Name <span className='text-red-500'>*</span>
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder='Item name'
                      className='w-full'
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Quantity Field */}
            <FormField
              control={form.control}
              name='quantity'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Quantity <span className='text-red-500'>*</span>
                  </FormLabel>
                  <FormControl>
                    <Input
                      className='w-full'
                      {...field}
                      type='number'
                      onChange={(e) =>
                        field.onChange(parseFloat(e.target.value) || 0)
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Selling Price Field */}
            <FormField
              control={form.control}
              name='sellingPrice'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Selling Price (₹) <span className='text-red-500'>*</span>
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder='Company Name'
                      className='w-full'
                      {...field}
                      type='number'
                      onChange={(e) =>
                        field.onChange(parseFloat(e.target.value) || 0)
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Purchase Price Field */}
            <FormField
              control={form.control}
              name='purchasePrice'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Purchase Price (₹) <span className='text-red-500'>*</span>
                  </FormLabel>
                  <FormControl>
                    <Input
                      className='w-full'
                      {...field}
                      type='number'
                      onChange={(e) =>
                        field.onChange(parseFloat(e.target.value) || 0)
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Units Field */}
            <FormField
              control={form.control}
              name='units'
              render={({ field }) => (
                <FormItem className='sm:col-span-2'>
                  <FormLabel>
                    Units <span className='text-red-500'>*</span>
                  </FormLabel>
                  <FormControl>
                    <Select
                      value={field.value}
                      onValueChange={(value) => field.onChange(value)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder='Select Units (Piece / KG)' />
                      </SelectTrigger>
                      <SelectContent>
                        {unitOptions.map((unit) => (
                          <SelectItem key={unit} value={unit}>
                            {unit}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          {formError && (
            <p role='alert' className='text-sm text-red-500'>
              {formError}
            </p>
          )}

          {/* Submit Button */}
          <div className='flex justify-end'>
            <Button type='submit' className='w-full sm:w-auto'>
              {item ? 'Update Stock' : 'Add Item'}
            </Button>
          </div>
        </form>
      </Form>
    </Modal>
  );
};
