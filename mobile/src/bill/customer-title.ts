// The website's rule (helpers/customer-title.ts), so the phone and website invoices name a customer alike.
// A company named like the person would print twice ("Ram Ram"), so the name is added only when it says something new.
export function formatCustomerTitle(
  companyName: string | undefined,
  name: string | undefined
) {
  const company = companyName?.trim() ?? '';
  const person = name?.trim() ?? '';
  if (!company) return person || '---';
  if (!person || company.toLowerCase() === person.toLowerCase()) return company;
  return `${company} ${person}`;
}
