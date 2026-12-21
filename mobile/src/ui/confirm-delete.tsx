import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Text } from '@/components/ui/text';

/** Asks before a delete; `thing` names the record in the buttons and the confirm test ID. */
export function ConfirmDelete({
  open,
  thing,
  title,
  description,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  thing: 'customer' | 'supplier';
  title: string;
  description: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <AlertDialogContent className='bg-card mx-5 rounded-[28px]'>
        <AlertDialogHeader>
          <AlertDialogTitle className='font-display text-[21px]'>
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription className='text-body text-base'>
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onPress={onCancel}>
            <Text>Keep {thing}</Text>
          </AlertDialogCancel>
          <AlertDialogAction
            testID={'confirm-delete-' + thing}
            className='bg-destructive'
            onPress={onConfirm}
          >
            <Text className='text-destructive-foreground'>Delete {thing}</Text>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
