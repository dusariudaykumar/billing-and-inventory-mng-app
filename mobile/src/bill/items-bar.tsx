import { View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { BottomBar } from './parts';

/** Lines and total of the bill above one button. */
export function ItemsBar({
  count,
  amount,
  label,
  onPress,
}: {
  count: number;
  amount: string;
  label: string;
  onPress: () => void;
}) {
  const isEmpty = count === 0;
  return (
    <BottomBar>
      <View className='flex-row flex-wrap items-baseline justify-between gap-x-4'>
        <Text variant='hint'>
          {count} {count === 1 ? 'line' : 'lines'}
        </Text>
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
