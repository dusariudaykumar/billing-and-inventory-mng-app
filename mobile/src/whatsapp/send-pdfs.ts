import { useState } from 'react';
import Share, { Social, type ShareSingleOptions } from 'react-native-share';
import { internationalPhone } from '@/customers/contact';

export type WhatsAppApp = Social.Whatsapp | Social.Whatsappbusiness;

const packageOf: Record<WhatsAppApp, string> = {
  [Social.Whatsapp]: 'com.whatsapp',
  [Social.Whatsappbusiness]: 'com.whatsapp.w4b',
};

/** Lets a caller name its own way around a missing WhatsApp. */
export class WhatsAppNotInstalledError extends Error {
  constructor() {
    super('WhatsApp is not installed on this phone. Use Other apps to send the PDF.');
    this.name = 'WhatsAppNotInstalledError';
  }
}

async function installedWhatsApps() {
  const apps = Object.keys(packageOf) as WhatsAppApp[];
  const installed = await Promise.all(
    apps.map((app) => Share.isPackageInstalled(packageOf[app])),
  );
  return apps.filter((_, index) => installed[index].isInstalled);
}

/** Opens the WhatsApp app with the PDFs attached and no text; the sender types the message. */
export async function sendPdfsOnWhatsApp(
  app: WhatsAppApp,
  pdfUris: string[],
  phone: string | undefined,
) {
  // react-native-share reads whatsAppNumber on Android but leaves it out of its types.
  const options: ShareSingleOptions & { whatsAppNumber?: string } = {
    social: app,
    urls: pdfUris,
    type: 'application/pdf',
    ...(phone ? { whatsAppNumber: internationalPhone(phone) } : {}),
  };
  try {
    await Share.shareSingle(options);
  } catch (cause) {
    throw new Error('Could not open WhatsApp on this phone.', { cause });
  }
}

/** With both apps installed, `choice` asks the sender each time; null means they closed it. */
export function useWhatsAppPicker() {
  const [pending, setPending] = useState<(app: WhatsAppApp | null) => void>();

  async function pickWhatsApp(): Promise<WhatsAppApp | null> {
    const installed = await installedWhatsApps();
    if (installed.length === 0) throw new WhatsAppNotInstalledError();
    if (installed.length === 1) return installed[0];
    return new Promise((resolve) => setPending(() => resolve));
  }

  function answer(app: WhatsAppApp | null) {
    pending?.(app);
    setPending(undefined);
  }

  return { pickWhatsApp, choice: { open: !!pending, onAnswer: answer } };
}
