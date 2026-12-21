import { toast } from 'sonner';

// The store's error middleware toasts server messages too; one id per message lets sonner show it once.
export const toastRequestError = (
  error: unknown,
  messageWithoutReply: string
) => {
  const message =
    (error as { data?: { message?: string } })?.data?.message ||
    messageWithoutReply;
  toast.error(message, { id: message });
};
