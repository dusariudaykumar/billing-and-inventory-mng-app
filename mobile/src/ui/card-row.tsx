import type { ReactNode } from 'react';
import { View } from 'react-native';
import { cn } from '@/lib/utils';

/** Draws one row of a list as part of a single rounded card, for FlashList rows that cannot share a parent. */
export function CardRow({
  first,
  last,
  children,
}: {
  first: boolean;
  last: boolean;
  children: ReactNode;
}) {
  return (
    <View
      className={cn(
        'border-border overflow-hidden border-x',
        first && 'rounded-t-[18px] border-t',
        last && 'rounded-b-[18px] border-b'
      )}
    >
      {children}
    </View>
  );
}
