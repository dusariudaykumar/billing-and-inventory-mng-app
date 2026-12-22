import { useState } from 'react';
import { useDispatch } from 'react-redux';
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';
import { makeBillPdfs } from '@/bill/send';
import { api } from '@/data/api';
import type { CustomerDetails, UnpaidInvoices } from '@/data/types';
import { invoiceNumberText } from '@/format';
import {
  sendPdfsOnWhatsApp,
  useWhatsAppPicker,
  WhatsAppMissingError,
} from '@/whatsapp/send-pdfs';

type Dispatch = ThunkDispatch<any, any, UnknownAction>;

function messageOf(error: unknown) {
  return (error as { message?: string })?.message ?? String(error);
}

// This screen has no Other apps button; the bill's Send screen does.
const noWhatsAppForReminder =
  'WhatsApp is not installed on this phone. To send a bill another way, open a bill below, tap Send and choose Other apps.';

/** Sends one PDF per unpaid bill on WhatsApp; the unpaid list has no bill lines, so each bill is fetched. */
export function useSendReminder(
  customer: CustomerDetails,
  dues: UnpaidInvoices,
) {
  const dispatch = useDispatch<Dispatch>();
  const { pickWhatsApp, choice: whatsAppChoice } = useWhatsAppPicker();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function fetchBill(id: string, invoiceNumber: string) {
    try {
      return await dispatch(
        api.endpoints.invoice.initiate(id, { subscribe: false }),
      ).unwrap();
    } catch (failure) {
      throw new Error(
        `Could not load bill ${invoiceNumberText(invoiceNumber).shown}, so nothing was sent. ${messageOf(failure)}`,
      );
    }
  }

  /** Never throws: a failure shows as `error` beside the reminder button. */
  async function sendReminder() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const app = await pickWhatsApp();
      if (!app) return;
      const bills = await Promise.all(
        dues.invoices.map((bill) => fetchBill(bill.id, bill.invoiceNumber)),
      );
      await sendPdfsOnWhatsApp(app, await makeBillPdfs(bills), customer.phone);
    } catch (failure) {
      setError(
        failure instanceof WhatsAppMissingError
          ? noWhatsAppForReminder
          : messageOf(failure),
      );
    } finally {
      setBusy(false);
    }
  }

  return { sendReminder, busy, error, whatsAppChoice };
}
