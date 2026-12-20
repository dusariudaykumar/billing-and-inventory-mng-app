import { router } from 'expo-router';

/** Back to the previous screen, or to the Customers tab when the screen was opened from a link. */
export function goBackToCustomers() {
  if (router.canGoBack()) router.back();
  else router.replace('/customers');
}
