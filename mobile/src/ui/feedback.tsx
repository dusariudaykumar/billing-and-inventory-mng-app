import { useEffect } from 'react';
import { View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { conflict } from '@/data/api';

export function ErrorCard({
  error,
  retry,
}: {
  error: { message?: string };
  // Leave out for a refusal that the same request would only get again.
  retry?: () => void;
}) {
  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  }, [error]);
  return (
    // A reason longer than one line takes the full width and Retry moves under it.
    <View className='bg-rose flex-row flex-wrap items-center gap-3 rounded-2xl p-3.5'>
      <Text accessibilityLiveRegion='polite' className='text-destructive grow'>
        {error.message || 'Could not finish this. Try again.'}
      </Text>
      {retry && error.message !== conflict && (
        <Button variant='secondary' size='sm' className='ml-auto' onPress={retry}>
          <Text>Retry</Text>
        </Button>
      )}
    </View>
  );
}

/** Without a label, only the message: the screen's floating button is the way to add. */
export function EmptyState({
  message,
  label,
  onPress,
}: {
  message: string;
  label?: string;
  onPress?: () => void;
}) {
  return (
    <Card className='gap-4 p-5'>
      <Text>{message}</Text>
      {label && onPress && (
        <Button onPress={onPress}>
          <Text>{label}</Text>
        </Button>
      )}
    </Card>
  );
}

export function SkeletonRows({ count = 3 }: { count?: number }) {
  return (
    <Card accessibilityLabel='Loading'>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} className='flex-row items-center gap-3 p-3.5'>
          <Skeleton className='bg-muted size-[42px] rounded-xl' />
          <View className='flex-1 gap-2'>
            <Skeleton className='h-3.5 w-[65%]' />
            <Skeleton className='bg-muted h-3 w-[40%]' />
          </View>
        </View>
      ))}
    </Card>
  );
}
