import { Pressable, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { BottomBar } from './parts';

export function ItemsBar({
  count,
  amount,
  label,
  onView,
  onPress,
}: {
  count: number;
  amount: string;
  label: string;
  onView: () => void;
  onPress: () => void;
}) {
  const isEmpty = count === 0;
  return (
    <BottomBar>
      <View className='flex-row flex-wrap items-center justify-between gap-x-3'>
        {isEmpty ? (
          <Text variant='hint'>0 lines</Text>
        ) : (
          <Pressable
            accessibilityRole='button'
            accessibilityHint='Review and edit items on this bill'
            onPress={onView}
            className='-my-1.5 min-h-12 justify-center active:opacity-60'
          >
            <Text variant='label' className='text-blue'>
              View bill ({count})
            </Text>
          </Pressable>
        )}
        <Text variant='title' className='text-2xl leading-9'>
          {amount}
        </Text>
      </View>
      <Button
        disabled={isEmpty}
        className={cn(isEmpty && 'bg-muted')}
        onPress={onPress}
      >
        <Text className={cn(isEmpty && 'text-muted-foreground')}>{label}</Text>
      </Button>
    </BottomBar>
  );
}
