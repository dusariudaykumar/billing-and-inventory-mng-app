'use client';

import { getDistinctCompanyName } from '@/helpers/customer-title';
import { ColumnDef } from '@tanstack/react-table';

import { DataTableColumnHeader } from '@/components/table/data-table-column-header';
import { Checkbox } from '@/components/ui/checkbox';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { currencyFormat } from '@/helpers/currency-format';
import { Customer, ListedCustomer } from '@/interfaces/response.interface';
import { Edit, MoreHorizontalIcon, Trash } from 'lucide-react';
import Link from 'next/link';

export const getCustomerColumns = (
  handleEdit: (customer: Customer) => void,
  handleDelete: (id: string) => void
) => {
  const columns: ColumnDef<ListedCustomer>[] = [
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
      accessorKey: 'customerID',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title='# Customer' />
      ),
      meta: { className: 'hidden md:table-cell' },
      cell: ({ row }) => (
        <Link
          href={`/customer-details/${row.original._id}`}
          className='text-sm text-blue-600 underline underline-offset-2'
        >
          #{row.getValue('customerID')}
        </Link>
      ),
      enableSorting: true,
      enableHiding: true,
    },
    {
      accessorKey: 'name',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title='Customer Name' />
      ),
      cell: ({ row }) => {
        const { _id, customerID, companyName, contactDetails } = row.original;
        return (
          <div className='break-words'>
            {row.getValue('name')}
            {/* Phone: the other columns are hidden there, so their values sit under the name. */}
            <div className='text-muted-foreground mt-1 space-y-0.5 text-xs md:hidden'>
              <Link
                href={`/customer-details/${_id}`}
                className='text-blue-600 underline underline-offset-2'
              >
                #{customerID}
              </Link>
              {getDistinctCompanyName(companyName, row.original.name) && (
                <p>{companyName}</p>
              )}
              <p>{contactDetails?.phone}</p>
              {contactDetails?.email && (
                <p className='break-all'>{contactDetails.email}</p>
              )}
            </div>
          </div>
        );
      },
      enableSorting: true,
      enableHiding: true,
    },
    {
      accessorKey: 'companyName',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title='Company Name' />
      ),
      meta: { className: 'hidden md:table-cell' },
      cell: ({ row }) => <div>{row.getValue('companyName')}</div>,
      enableSorting: true,
      enableHiding: true,
    },
    {
      accessorKey: 'phone',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title='Phone No.' />
      ),
      meta: { className: 'hidden md:table-cell' },
      cell: ({ row }) => {
        const contactDetails = row.original?.contactDetails;
        return <div>{contactDetails?.phone}</div>;
      },
      enableSorting: true,
      enableHiding: true,
    },
    {
      accessorKey: 'email',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title='Email' />
      ),
      meta: { className: 'hidden md:table-cell' },
      cell: ({ row }) => {
        const contactDetails = row.original?.contactDetails;
        return <div>{contactDetails?.email || 'N/A'}</div>;
      },
      enableSorting: true,
      enableHiding: true,
    },

    {
      accessorKey: 'dueAmount',
      header: () => <div className='text-right'>Due</div>,
      cell: ({ row }) => (
        <div
          className={
            row.original.dueAmount > 0
              ? 'text-destructive whitespace-nowrap text-right font-medium'
              : 'text-muted-foreground whitespace-nowrap text-right'
          }
        >
          {currencyFormat(row.original.dueAmount)}
        </div>
      ),
      enableSorting: false,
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
