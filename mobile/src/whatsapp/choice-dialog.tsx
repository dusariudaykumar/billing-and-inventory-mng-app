import { Social } from 'react-native-share';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogFooter,
} from '@/components/ui/alert-dialog';
import { Text } from '@/components/ui/text';
import type { WhatsAppApp } from './send-pdfs';

export function WhatsAppChoiceDialog({
  open,
  onAnswer,
}: {
  open: boolean;
  onAnswer: (app: WhatsAppApp | null) => void;
}) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onAnswer(null);
      }}
    >
      <AlertDialogContent className='bg-card mx-5 rounded-[28px]'>
        <AlertDialogFooter>
          <AlertDialogAction onPress={() => onAnswer(Social.Whatsapp)}>
            <Text>WhatsApp</Text>
          </AlertDialogAction>
          <AlertDialogAction onPress={() => onAnswer(Social.Whatsappbusiness)}>
            <Text>WhatsApp Business</Text>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
