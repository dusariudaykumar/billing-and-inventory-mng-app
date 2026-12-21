import { Social } from 'react-native-share';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogFooter,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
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
        {/* Plain buttons: AlertDialogAction closes the dialog before its onPress, which answers null first. */}
        <AlertDialogFooter className='flex-col'>
          <Button onPress={() => onAnswer(Social.Whatsapp)}>
            <Text>WhatsApp</Text>
          </Button>
          <Button onPress={() => onAnswer(Social.Whatsappbusiness)}>
            <Text>WhatsApp Business</Text>
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
