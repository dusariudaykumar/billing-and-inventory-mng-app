'use client';

import { SaleStatusBadge } from '@/components/sales/sale-status-badge';
import { DataTableColumnHeader } from '@/components/table/data-table-column-header';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { currencyFormat } from '@/helpers/currency-format';
import { Sale } from '@/interfaces/response.interface';
import { ColumnDef } from '@tanstack/react-table';
import { Edit, MoreHorizontal, Trash } from 'lucide-react';
import Link from 'next/link';

export const getSalesColumns = (
  handleEdit: (id: string) => void,
  handleDelete: (id: string) => void
) => {
  const columns: ColumnDef<Sale>[] = [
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
      accessorKey: 'invoiceNumber',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title='# Invoice' />
      ),
      meta: { className: 'hidden md:table-cell' },
      cell: ({ row }) => (
        <Link
          href={`/view-invoice/${row.original._id}`}
          className='text-sm text-blue-600 underline underline-offset-2'
        >
          {row.getValue('invoiceNumber')}
        </Link>
      ),
      enableSorting: true,
      enableHiding: true,
    },
    {
      accessorKey: 'customerInfo',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title='Customer' />
      ),
      cell: ({ row }) => {
        return (
          <div className='flex items-center gap-2'>
            <div className='text-sm'>
              {/* Phone: the bill number leads the cell, as its own column is hidden there. */}
              <Link
                href={`/view-invoice/${row.original._id}`}
                className='text-blue-600 underline underline-offset-2 md:hidden'
              >
                {row.original.invoiceNumber}
              </Link>
              <p>{row.original?.customerInfo?.name}</p>
            </div>
          </div>
        );
      },
      enableSorting: true,
      enableHiding: true,
    },
    {
      accessorKey: 'totalAmount',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title='Total Amount' />
      ),
      cell: ({ row }) => (
        <div className='whitespace-nowrap'>
          {currencyFormat(row.getValue<number>('totalAmount'))}
          {/* Phone: paid, due and status sit under the total, as their own columns are hidden there. */}
          <div className='text-muted-foreground mt-1 space-y-1 text-xs md:hidden'>
            <p>Paid {currencyFormat(row.original.customerPaid)}</p>
            <p>Due {currencyFormat(row.original.dueAmount)}</p>
            <SaleStatusBadge status={row.original.status} />
          </div>
        </div>
      ),
      enableSorting: true,
      enableHiding: true,
    },
    {
      accessorKey: 'customerPaid',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title='Customer Paid' />
      ),
      meta: { className: 'hidden md:table-cell' },
      cell: ({ row }) => (
        <div className='whitespace-nowrap'>
          {currencyFormat(row.getValue<number>('customerPaid'))}
        </div>
      ),
      enableSorting: true,
      enableHiding: true,
    },
    {
      accessorKey: 'dueAmount',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title='Due Amount' />
      ),
      meta: { className: 'hidden md:table-cell' },
      cell: ({ row }) => (
        <div className='whitespace-nowrap'>
          {currencyFormat(row.getValue<number>('dueAmount'))}
        </div>
      ),
      enableSorting: true,
      enableHiding: true,
    },
    {
      accessorKey: 'status',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title='Status' />
      ),
      meta: { className: 'hidden md:table-cell' },
      cell: ({ row }) => <SaleStatusBadge status={row.original.status} />,
      enableSorting: true,
      enableHiding: true,
    },
    {
      accessorKey: 'action',
      header: () => <div></div>,
      cell: ({ row }) => {
        const { _id } = row.original;
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant='ghost'
                className='data-[state=open]:bg-muted flex h-8 w-8 p-0'
              >
                <MoreHorizontal />
                <span className='sr-only'>Open menu</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='w-[160px]'>
              {/* <DropdownMenuItem>View</DropdownMenuItem> */}
              <DropdownMenuItem onClick={() => handleEdit(_id)}>
                <Edit className='mr-2 h-4 w-4' />
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem
                className='text-destructive focus:text-destructive'
                onClick={() => handleDelete(_id)}
              >
                <Trash className='mr-2 h-4 w-4' />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
      enableSorting: true,
      enableHiding: true,
    },
  ];

  return columns;
};
