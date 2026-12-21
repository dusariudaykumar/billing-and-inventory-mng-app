import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  onPress,
  titleLines = 1,
}: {
  title: string;
  titleLines?: 1 | 2;
  subtitle?: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
}) {
  return (
    <Pressable
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      android_ripple={{ color: '#80808033' }}
      className='bg-card min-h-[66px] flex-row items-center gap-3 px-4 py-3'
    >
      {leading}
      <View className='flex-1 gap-0.5'>
        <Text variant='label' numberOfLines={titleLines}>
          {title}
        </Text>
        {!!subtitle &&
          (typeof subtitle === 'string' ? (
            <Text variant='hint' numberOfLines={1}>
              {subtitle}
            </Text>
          ) : (
            subtitle
          ))}
      </View>
      {trailing && <View className='shrink-0 items-end gap-1'>{trailing}</View>}
    </Pressable>
  );
}

export function Tile({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <View
      className={cn(
        'bg-muted size-[42px] items-center justify-center rounded-xl',
        className
      )}
    >
      {children}
    </View>
  );
}
