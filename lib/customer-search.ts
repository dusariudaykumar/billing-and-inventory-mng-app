import {
  stripQuotes,
  textToMongoRegExpStatements,
  tokenizeString,
} from '@/lib/mongo-funs';
import { isPhoneText, toPhoneConditions } from '@/lib/phone-search';

const toWordConditions = (word: string) => [
  ...textToMongoRegExpStatements('name', word),
  ...textToMongoRegExpStatements('companyName', word),
  ...toPhoneConditions(word),
];

/** A customer matches when every typed word is in the name, business name or phone; a whole phone number also matches as one number. */
export const toCustomerSearchFilter = (search: string) => {
  const words = tokenizeString(search).filter((word) => stripQuotes(word));
  if (words.length === 0) return undefined;
  const everyWord = {
    $and: words.map((word) => ({ $or: toWordConditions(word) })),
  };
  if (!isPhoneText(search)) return everyWord;
  return { $or: [everyWord, ...toPhoneConditions(search)] };
};
