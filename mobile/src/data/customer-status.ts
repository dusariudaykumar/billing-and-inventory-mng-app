import type { CustomerDetails } from './types';

/** A deleted customer keeps their page and old bills, but no new bill can be made for them. */
export function isCustomerDeleted(details: Pick<CustomerDetails, 'status'>) {
  return details.status === 'Inactive';
}
