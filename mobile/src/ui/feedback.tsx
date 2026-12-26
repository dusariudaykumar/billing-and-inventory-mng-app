import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useIsFocused } from 'expo-router';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { isChangedElsewhere } from '@/data/api-error';
import { claimErrorSignal, isNewFailure, type Failure } from './error-signal';

/** The one error vibration of an outage; error cards that show it soon after stay silent. */
function signalFailure(failure: Failure) {
  if (claimErrorSignal(failure, Date.now()))
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
}

// A dialog portaled to the app root sits outside every screen, where useIsFocused throws; it is in view.
function useIsInView() {
  try {
    return useIsFocused();
  } catch {
    return true;
  }
}

export function ErrorCard({
  error,
  retry,
  isRetrying = false,
  isAutomatic,
}: {
  /** Keep the request's status when the message is rewritten, so one outage vibrates once. */
  error: { status?: unknown; message?: string; code?: string };
  // Leave out for a refusal that the same request would only get again.
  retry?: () => void;
  /** Pass the query's isFetching: Retry shows it is working, but only after the worker's own tap. */
  isRetrying?: boolean;
  /** For work the worker did not start, such as a background check: it vibrates only when Retry fails again. */
  isAutomatic?: boolean;
}) {
  const message = error.message || 'Could not finish this. Try again.';
  const signalledMessage = useRef<string | null>(null);
  const retried = useRef(false);
  const isInView = useIsInView();
  const [isTapped, setIsTapped] = useState(false);
  const [wasRetrying, setWasRetrying] = useState(isRetrying);
  if (isRetrying !== wasRetrying) {
    setWasRetrying(isRetrying);
    if (!isRetrying) setIsTapped(false);
  }
  // A refetch gives a new error object with the same message; only a new failure on the screen in view vibrates.
  useEffect(() => {
    // Some screens build the error anew on each render; the tapped Retry has not failed until its request ends.
    if (retried.current && isRetrying) return;
    const isNew = isNewFailure({
      signalledMessage: signalledMessage.current,
      message,
      retried: retried.current,
    });
    const wasRetried = retried.current;
    signalledMessage.current = message;
    retried.current = false;
    if (!isNew || !isInView || (isAutomatic && !wasRetried)) return;
    if (wasRetried) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    else signalFailure({ status: error.status, message });
  }, [error, message, isInView, isAutomatic, isRetrying]);
  return (
    <View className='bg-rose flex-row items-center gap-3 rounded-2xl p-3.5'>
      <Text accessibilityLiveRegion='polite' className='text-destructive flex-1'>
        {message}
      </Text>
      {retry && !isChangedElsewhere(error) && (
        <Button
          variant='secondary'
          size='sm'
          busy={isTapped && isRetrying}
          onPress={() => {
            retried.current = true;
            setIsTapped(true);
            retry();
          }}
        >
          <Text>Retry</Text>
        </Button>
      )}
    </View>
  );
}

/** Leave out label and onPress when the screen's floating button already does that action. */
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
