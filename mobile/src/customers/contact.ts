import { Linking } from 'react-native';

/** WhatsApp and the dialer need the country code; the shop's numbers are Indian. */
export function internationalPhone(phone: string) {
  const digits = phone.replace(/\D/g, '');
  return digits.length === 10 ? '91' + digits : digits;
}

export function displayPhone(phone: string) {
  const digits = phone.replace(/\D/g, '');
  return digits.length === 10
    ? digits.slice(0, 5) + ' ' + digits.slice(5)
    : phone;
}

export function whatsAppUrl(phone: string, message?: string) {
  return (
    'https://wa.me/' +
    internationalPhone(phone) +
    (message ? '?text=' + encodeURIComponent(message) : '')
  );
}

/** Opens the link, or throws a sentence that says which app could not open. */
export async function openLink(url: string, app: string) {
  try {
    await Linking.openURL(url);
  } catch (cause) {
    throw new Error(`Could not open ${app} on this phone.`, { cause });
  }
}
