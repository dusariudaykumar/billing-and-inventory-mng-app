import { useState } from 'react';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Directory, File, Paths } from 'expo-file-system';
import { SQLiteStorage } from 'expo-sqlite/kv-store';
import type { Invoice } from '@/data/types';
import { invoiceNumberText } from '@/format';
import {
  sendPdfsOnWhatsApp,
  useWhatsAppPicker,
  WhatsAppMissingError,
} from '@/whatsapp/send-pdfs';
import { invoiceFileName, invoiceHtml } from './invoice-html';

export type SendAction = 'whatsapp' | 'print' | 'share' | 'save';
const a4 = { width: 595, height: 842 };
// Kept per phone, not per session: switching store or signing in again keeps the folder.
const device = new SQLiteStorage('srd-device.db');
const pdfFolderKey = 'pdfFolder';

// Android keeps access to a picked folder until the folder is gone or access is revoked; only then ask again.
async function pdfFolder() {
  const saved = device.getItemSync(pdfFolderKey);
  if (saved) {
    const folder = new Directory(saved);
    if (folder.exists) return folder;
    device.removeItemSync(pdfFolderKey);
  }
  let picked: Directory;
  try {
    picked = await Directory.pickDirectoryAsync();
  } catch (failure) {
    if (messageOf(failure).includes('cancelled by the user')) return null;
    throw failure;
  }
  device.setItemSync(pdfFolderKey, picked.uri);
  return picked;
}

function messageOf(error: unknown) {
  return (error as { message?: string })?.message ?? String(error);
}

async function makePdf(invoice: Invoice) {
  const html = invoiceHtml(invoice);
  const { uri, base64 } = await Print.printToFileAsync({
    html,
    base64: true,
    ...a4,
  });
  const named = new File(Paths.cache, invoiceFileName(invoice));
  if (named.exists) named.delete();
  await new File(uri).move(named);
  return { uri: named.uri, base64: base64! };
}

/** Makes one PDF per bill, in order; one failure stops all, so no bill set goes out half made. */
export async function makeBillPdfs(invoices: Invoice[]) {
  const uris: string[] = [];
  for (const invoice of invoices) {
    try {
      uris.push((await makePdf(invoice)).uri);
    } catch (failure) {
      throw new Error(
        `Could not make the PDF of bill ${invoiceNumberText(invoice.invoiceNumber).shown}, so nothing was sent. ${messageOf(failure)}`
      );
    }
  }
  return uris;
}

export function useSendInvoice(invoice: Invoice | undefined) {
  const [busy, setBusy] = useState<SendAction>();
  const [error, setError] = useState<{
    action: SendAction;
    message: string;
    canRetry: boolean;
  }>();
  const [notice, setNotice] = useState<string>();
  const { pickWhatsApp, choice: whatsAppChoice } = useWhatsAppPicker();

  const steps: Record<SendAction, (invoice: Invoice) => Promise<void>> = {
    async whatsapp(invoice) {
      const app = await pickWhatsApp();
      if (!app) return;
      await sendPdfsOnWhatsApp(
        app,
        await makeBillPdfs([invoice]),
        invoice.customerId?.contactDetails?.phone
      );
    },
    async print(invoice) {
      await Print.printAsync({ html: invoiceHtml(invoice) });
    },
    async share(invoice) {
      const pdf = await makePdf(invoice);
      await Sharing.shareAsync(pdf.uri, {
        mimeType: 'application/pdf',
        dialogTitle: 'Send invoice ' + invoiceNumberText(invoice.invoiceNumber).shown,
      });
    },
    async save(invoice) {
      const pdf = await makePdf(invoice);
      const folder = await pdfFolder();
      if (!folder) return;
      const file = folder.createFile(
        invoiceFileName(invoice),
        'application/pdf'
      );
      await file.write(pdf.base64, { encoding: 'base64' });
      setNotice(`Saved ${file.name} in the folder you chose.`);
    },
  };

  async function run(action: SendAction) {
    if (!invoice || busy) return;
    setBusy(action);
    setError(undefined);
    setNotice(undefined);
    try {
      await steps[action](invoice);
    } catch (failure) {
      // No vibration here: the error card that shows this failure gives the one error vibration.
      setError({
        action,
        canRetry: !(failure instanceof WhatsAppMissingError),
        message:
          action === 'whatsapp'
            ? messageOf(failure)
            : `Could not ${
                { print: 'print', share: 'share', save: 'save' }[action]
              } the invoice. ${messageOf(failure)}`,
      });
    } finally {
      setBusy(undefined);
    }
  }

  return { run, busy, error, notice, whatsAppChoice };
}
