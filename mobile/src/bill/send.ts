import { useState } from 'react';
import { Linking } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as Haptics from 'expo-haptics';
import { Directory, File, Paths } from 'expo-file-system';
import { api } from '@/data/api';
import type { Invoice } from '@/data/types';
import { money } from '@/format';
import { invoiceFileName, invoiceHtml } from './invoice-html';

export type SendAction = 'whatsapp' | 'print' | 'share' | 'save';
const a4 = { width: 595, height: 842 };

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

export function whatsAppMessage(invoice: Invoice, link: string) {
  const name = invoice.customerId?.name || 'Customer';
  return `Hello ${name},\n\nPlease find your invoice #${
    invoice.invoiceNumber || 'N/A'
  } below:\n\nTotal Amount: ${money(
    invoice.dueAmount || invoice.totalAmount || 0
  )}\n\nView Invoice: ${link}\n\nThank you for your business!`;
}

export function useSendInvoice(invoice: Invoice | undefined) {
  const [busy, setBusy] = useState<SendAction>();
  const [error, setError] = useState<{ action: SendAction; message: string }>();
  const [notice, setNotice] = useState<string>();
  const [shareLink] = api.useShareLinkMutation();

  const steps: Record<SendAction, (invoice: Invoice) => Promise<void>> = {
    async whatsapp(invoice) {
      const pdf = await makePdf(invoice);
      const result = await shareLink({
        invoiceId: invoice._id,
        invoiceNumber: invoice.invoiceNumber,
        fileBase64: pdf.base64,
        fileType: 'pdf',
      });
      if (result.error) {
        throw new Error(
          `The invoice was not uploaded for WhatsApp: ${result.error.message} The bill is saved. Use Other apps to send the PDF.`
        );
      }
      const phone = invoice.customerId?.contactDetails?.phone?.replace(
        /\D/g,
        ''
      );
      await Linking.openURL(
        `https://wa.me/${phone ? '91' + phone : ''}?text=${encodeURIComponent(
          whatsAppMessage(invoice, result.data.shareableLink)
        )}`
      );
    },
    async print(invoice) {
      await Print.printAsync({ html: invoiceHtml(invoice) });
    },
    async share(invoice) {
      const pdf = await makePdf(invoice);
      await Sharing.shareAsync(pdf.uri, {
        mimeType: 'application/pdf',
        dialogTitle: 'Send invoice #' + invoice.invoiceNumber,
      });
    },
    async save(invoice) {
      const pdf = await makePdf(invoice);
      let folder: Directory;
      try {
        folder = await Directory.pickDirectoryAsync();
      } catch (failure) {
        if (messageOf(failure).includes('cancelled by the user')) return;
        throw failure;
      }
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
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError({
        action,
        message:
          action === 'whatsapp'
            ? messageOf(failure)
            : `Could not ${
                { print: 'print', share: 'share', save: 'save' }[action]
              } the invoice: ${messageOf(failure)}`,
      });
    } finally {
      setBusy(undefined);
    }
  }

  return { run, busy, error, notice };
}
