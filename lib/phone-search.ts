import { stripQuotes, tokenizeString } from '@/lib/mongo-funs';

const PHONE_TEXT = /^\+?[\d\s-]*\d[\d\s-]*$/;
const INDIA_DIALING_CODE = '+91';

// A phone is stored as typed, such as "98765 43210", so spaces and dashes between the searched digits are optional.
const toPhoneCondition = (digits: string) => ({
  'contactDetails.phone': {
    $regex: new RegExp(digits.split('').join('[\\s-]*')),
  },
});

export const isPhoneText = (search: string | undefined) =>
  PHONE_TEXT.test(stripQuotes(search?.trim()));

/** A search that is one whole phone number matches it as one number; otherwise each number in the text is matched. */
export const toPhoneConditions = (search: string | undefined) => {
  const wholeText = stripQuotes(search?.trim());
  if (PHONE_TEXT.test(wholeText)) {
    // Phones are mostly saved without +91, so "+91 98765 99001" looks for 9876599001.
    const nationalNumber = wholeText.startsWith(INDIA_DIALING_CODE)
      ? wholeText.slice(INDIA_DIALING_CODE.length)
      : wholeText;
    const digits =
      nationalNumber.replace(/\D/g, '') || wholeText.replace(/\D/g, '');
    return [toPhoneCondition(digits)];
  }
  return tokenizeString(search)
    .map(stripQuotes)
    .filter((token) => PHONE_TEXT.test(token))
    .map((token) => toPhoneCondition(token.replace(/\D/g, '')));
};
