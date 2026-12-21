import { View } from 'react-native';
import { Social } from 'react-native-share';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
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
      <AlertDialogContent className='bg-card mx-4 max-w-[480px] gap-4 self-stretch rounded-[28px] p-6'>
        <AlertDialogTitle asChild>
          <Text variant='heading'>Send with</Text>
        </AlertDialogTitle>
        {/* Plain buttons: AlertDialogAction closes the dialog before its onPress, which answers null first. */}
        <View className='gap-2'>
          <Button onPress={() => onAnswer(Social.Whatsapp)}>
            <Text>WhatsApp</Text>
          </Button>
          <Button onPress={() => onAnswer(Social.Whatsappbusiness)}>
            <Text>WhatsApp Business</Text>
          </Button>
        </View>
        <View className='flex-row justify-end'>
          <Button variant='secondary' onPress={() => onAnswer(null)}>
            <Text>Cancel</Text>
          </Button>
        </View>
      </AlertDialogContent>
    </AlertDialog>
  );
}
