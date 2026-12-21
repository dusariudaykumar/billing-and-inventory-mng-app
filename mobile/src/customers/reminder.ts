import { useState } from 'react';
import { useDispatch } from 'react-redux';
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';
import { makeBillPdfs } from '@/bill/send';
import { api } from '@/data/api';
import type { CustomerDetails, UnpaidInvoices } from '@/data/types';
import { sendPdfsOnWhatsApp, useWhatsAppPicker } from '@/whatsapp/send-pdfs';

type Dispatch = ThunkDispatch<any, any, UnknownAction>;

function messageOf(error: unknown) {
  return (error as { message?: string })?.message ?? String(error);
}

/** Sends one PDF per unpaid bill on WhatsApp; the unpaid list has no bill lines, so each bill is fetched. */
export function useSendReminder(
  customer: CustomerDetails,
  dues: UnpaidInvoices,
) {
  const dispatch = useDispatch<Dispatch>();
  const { pickWhatsApp, choice: whatsAppChoice } = useWhatsAppPicker();
  const [busy, setBusy] = useState(false);

  async function fetchBill(id: string, invoiceNumber: string) {
    try {
      return await dispatch(
        api.endpoints.invoice.initiate(id, { subscribe: false }),
      ).unwrap();
    } catch (failure) {
      throw new Error(
        `Could not fetch bill #${invoiceNumber}, so nothing was sent. ${messageOf(failure)}`,
      );
    }
  }

  async function sendReminder() {
    if (busy) return;
    setBusy(true);
    try {
      const app = await pickWhatsApp();
      if (!app) return;
      const bills = await Promise.all(
        dues.invoices.map((bill) => fetchBill(bill.id, bill.invoiceNumber)),
      );
      await sendPdfsOnWhatsApp(app, await makeBillPdfs(bills), customer.phone);
    } finally {
      setBusy(false);
    }
  }

  return { sendReminder, busy, whatsAppChoice };
}
