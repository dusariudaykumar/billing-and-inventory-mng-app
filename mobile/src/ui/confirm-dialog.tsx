import type { ReactNode } from 'react';
import { View } from 'react-native';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

/** Material 3 confirm: a question title, an optional short body, Cancel and one action verb. */
export function ConfirmDialog({
  open,
  title,
  body,
  action,
  destructive,
  busy,
  testID,
  portalHost,
  children,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body?: string;
  action: string;
  destructive?: boolean;
  busy?: boolean;
  testID?: string;
  /** Needed when the dialog opens over a Modal, which covers the root portal. */
  portalHost?: string;
  /** Shown under the body, such as the error of a failed action. */
  children?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) onCancel();
      }}
    >
      <AlertDialogContent
        portalHost={portalHost}
        className='bg-card mx-4 max-w-[480px] self-stretch gap-4 rounded-[28px] p-6'
      >
        <AlertDialogTitle asChild>
          <Text variant='heading'>{title}</Text>
        </AlertDialogTitle>
        {!!body && (
          <AlertDialogDescription asChild>
            <Text className='text-body text-base'>{body}</Text>
          </AlertDialogDescription>
        )}
        {children}
        {/* Plain buttons: AlertDialogAction closes the dialog before its onPress runs. */}
        <View className='flex-row justify-end gap-3'>
          <Button variant='secondary' disabled={busy} onPress={onCancel}>
            <Text>Cancel</Text>
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            busy={busy}
            onPress={onConfirm}
            testID={testID}
          >
            <Text>{action}</Text>
          </Button>
        </View>
      </AlertDialogContent>
    </AlertDialog>
  );
}
