import { Pressable, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

/** One of two or three equal actions in a row; use instead of buttons side by side. */
export function ActionTile({
  icon,
  label,
  hint,
  onPress,
  disabled,
  testID,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={hint ? label + ', ' + hint : label}
      accessibilityState={{ disabled: !!disabled }}
      testID={testID}
      disabled={disabled}
      onPress={onPress}
      android_ripple={{ color: '#80808033' }}
      className={cn(
        'border-border bg-card min-h-[76px] flex-1 items-center justify-center gap-1.5 overflow-hidden rounded-2xl border px-2 py-3 active:scale-[0.97]',
        disabled && 'opacity-50'
      )}
    >
      <View className='bg-muted size-10 items-center justify-center rounded-xl'>
        <Icon as={icon} size={20} className='text-foreground' />
      </View>
      <Text numberOfLines={1} className='font-label text-foreground text-center text-sm leading-[18px]'>
        {label}
      </Text>
      {!!hint && (
        <Text numberOfLines={1} className='text-muted-foreground text-center text-xs leading-4'>
          {hint}
        </Text>
      )}
    </Pressable>
  );
}
