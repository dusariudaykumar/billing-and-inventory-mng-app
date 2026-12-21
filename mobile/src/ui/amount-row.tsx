import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

/** A label on the left and a money value on the right; the label gives way, the amount never shrinks. */
export function AmountRow({
  label,
  value,
  strong,
  className,
}: {
  label: string;
  value: string;
  strong?: boolean;
  /** Colour for both sides, such as `text-orange` for a due line. */
  className?: string;
}) {
  return (
    <View className='flex-row items-center justify-between gap-3'>
      <Text
        variant={strong ? 'label' : 'default'}
        numberOfLines={1}
        className={cn('shrink', className)}
      >
        {label}
      </Text>
      <Text variant='amount' numberOfLines={1} className={cn('shrink-0', className)}>
        {value}
      </Text>
    </View>
  );
}
