// A company named like the person would print twice ("Ram Ram"), so the name is added only when it says something new.
export const formatCustomerTitle = (
  companyName: string | undefined,
  name: string | undefined
) => {
  const company = companyName?.trim() ?? '';
  const person = name?.trim() ?? '';
  if (!company) return person || '---';
  if (!person || company.toLowerCase() === person.toLowerCase()) return company;
  return `${company} ${person}`;
};

/** The company name when it says something the person's name does not, else nothing. */
export const getDistinctCompanyName = (
  companyName: string | undefined,
  name: string | undefined
) => {
  const company = companyName?.trim() ?? '';
  return company.toLowerCase() === (name?.trim() ?? '').toLowerCase()
    ? ''
    : company;
};
