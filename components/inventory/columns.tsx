'use client';
import { currencyFormat } from '@/helpers/currency-format';
import { formatStockLeft } from '@/helpers/dashboard-labels';
import { cn } from '@/lib/utils';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ColumnDef } from '@tanstack/react-table';

import { DataTableColumnHeader } from '@/components/table/data-table-column-header';
import { Checkbox } from '@/components/ui/checkbox';

import { Button } from '@/components/ui/button';
import { Inventory } from '@/interfaces/response.interface';
import { Edit, MoreHorizontalIcon, Trash } from 'lucide-react';

type InventoryColumn = Inventory;

// Negative stock reads as a shortfall, in the dashboard's words.
const StockCell = ({ item }: { item: Inventory }) =>
  item.quantity < 0 ? (
    <span className='text-destructive whitespace-nowrap'>
      {formatStockLeft(item.quantity, item.units)}
    </span>
  ) : (
    <span className='whitespace-nowrap'>{item.quantity}</span>
  );

export const getInventoryColumns = (
  handleEdit: (item: Inventory) => void,
  handleDelete: (id: string) => void
) => {
  const columns: ColumnDef<InventoryColumn>[] = [
    {
      id: 'select',
      // Selection has no action yet, so phones give its width to the row.
      meta: { className: 'hidden md:table-cell' },
      header: ({ table }) => (
        <Checkbox
          checked={
            table.getIsAllPageRowsSelected() ||
            (table.getIsSomePageRowsSelected() && 'indeterminate')
          }
          onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
          aria-label='Select all'
          className='translate-y-[2px]'
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(value) => row.toggleSelected(!!value)}
          aria-label='Select row'
          className='translate-y-[2px]'
        />
      ),
      enableSorting: false,
      enableHiding: false,
    },
    {
      accessorKey: 'name',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title='Item' />
      ),
      cell: ({ row }) => (
        <div className='break-words'>
          {row.getValue('name')}
          {/* Phone: units and purchase price sit under the name, as their own columns are hidden there. */}
          <p className='text-muted-foreground mt-1 text-xs md:hidden'>
            {row.original.units} · Purchase{' '}
            {currencyFormat(row.original.purchasePrice)}
          </p>
        </div>
      ),
      enableSorting: true,
      enableHiding: true,
    },
    {
      accessorKey: 'units',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title='Units' />
      ),
      meta: { className: 'hidden md:table-cell' },
      cell: ({ row }) => <div>{row.getValue('units')}</div>,
      enableSorting: true,
      enableHiding: true,
    },
    {
      accessorKey: 'quantity',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title='Quantity' />
      ),
      meta: { className: 'hidden md:table-cell' },
      cell: ({ row }) => <StockCell item={row.original} />,
      enableSorting: true,
      enableHiding: true,
    },
    {
      accessorKey: 'purchasePrice',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title='Purchase Price' />
      ),
      meta: { className: 'hidden md:table-cell' },
      cell: ({ row }) => (
        <div className='whitespace-nowrap'>
          {currencyFormat(row.getValue<number>('purchasePrice'))}
        </div>
      ),
      enableSorting: true,
      enableHiding: true,
    },
    {
      accessorKey: 'sellingPrice',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title='Sales Price' />
      ),
      cell: ({ row }) => (
        <div className='whitespace-nowrap text-right md:text-left'>
          {currencyFormat(row.getValue<number>('sellingPrice'))}
          <p
            className={cn(
              'text-muted-foreground mt-1 text-xs md:hidden',
              row.original.quantity < 0 && 'text-destructive'
            )}
          >
            {formatStockLeft(row.original.quantity, row.original.units)}
          </p>
        </div>
      ),
      enableSorting: true,
      enableHiding: true,
    },
    {
      id: 'actions',
      header: () => (
        <div className='text-right'>
          <span className='sr-only md:not-sr-only'>Actions</span>
        </div>
      ),
      cell: ({ row }) => {
        const customer = row.original;

        return (
          <div className='flex justify-end'>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant='ghost' className='h-8 w-8 p-0'>
                  <span className='sr-only'>Open menu</span>
                  <MoreHorizontalIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align='end'>
                <DropdownMenuItem onClick={() => handleEdit(customer)}>
                  <Edit className='mr-2 h-4 w-4' />
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => handleDelete(customer._id)}
                  className='text-destructive focus:text-destructive'
                >
                  <Trash className='mr-2 h-4 w-4' />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        );
      },
    },
  ];
  return columns;
};
