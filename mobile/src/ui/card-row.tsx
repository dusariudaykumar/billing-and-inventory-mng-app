import type { ReactNode } from 'react';
import { View } from 'react-native';
import { color } from './theme';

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
  const top = first ? 18 : 0;
  const bottom = last ? 18 : 0;
  return (
    <View
      style={{
        overflow: 'hidden',
        borderColor: color.line,
        borderLeftWidth: 1,
        borderRightWidth: 1,
        borderTopWidth: first ? 1 : 0,
        borderBottomWidth: last ? 1 : 0,
        borderTopLeftRadius: top,
        borderTopRightRadius: top,
        borderBottomLeftRadius: bottom,
        borderBottomRightRadius: bottom,
      }}
    >
      {children}
    </View>
  );
}
