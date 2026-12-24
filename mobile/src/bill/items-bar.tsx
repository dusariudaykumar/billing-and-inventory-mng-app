import { View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { BottomBar } from './parts';

/** Lines and total of the bill above one button; `compact` puts all three in one row above the keyboard. */
export function ItemsBar({
  count,
  amount,
  compact,
  label,
  onPress,
}: {
  count: number;
  amount: string;
  compact: boolean;
  label: string;
  onPress: () => void;
}) {
  const isEmpty = count === 0;
  return (
    <BottomBar compact={compact}>
      <View className={compact ? 'flex-row items-center gap-3' : 'gap-2'}>
        <View
          className={cn(
            'flex-row flex-wrap items-baseline',
            compact ? 'flex-1 gap-x-2.5' : 'justify-between gap-x-4'
          )}
        >
          <Text variant='hint'>
            {count} {count === 1 ? 'line' : 'lines'}
          </Text>
          <Text
            variant={compact ? 'amount' : 'title'}
            className={compact ? undefined : 'text-2xl leading-9'}
          >
            {amount}
          </Text>
        </View>
        <Button
          size={compact ? 'sm' : 'default'}
          disabled={isEmpty}
          className={cn(compact && 'min-h-12', isEmpty && 'bg-muted')}
          onPress={onPress}
        >
          <Text className={cn(isEmpty && 'text-muted-foreground')}>
            {label}
          </Text>
        </Button>
      </View>
    </BottomBar>
  );
}
