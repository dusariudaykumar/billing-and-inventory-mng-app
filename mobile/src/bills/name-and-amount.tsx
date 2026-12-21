import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { nameNeedsFullWidth } from './row-words';

const gap = 12;

/**
 * A name with its amount on the right. When the name would wrap badly beside the amount
 * (see nameNeedsFullWidth), it takes the full width and the amount moves under it, on the right.
 */
export function NameAndAmount({
  name,
  amount,
  nameLines,
  nameClassName,
}: {
  name: string;
  amount: string;
  /** Leave out to always show the whole name. */
  nameLines?: number;
  nameClassName?: string;
}) {
  const [rowWidth, setRowWidth] = useState(0);
  const [amountWidth, setAmountWidth] = useState(0);
  const [decision, setDecision] = useState({ key: '', fullWidth: false });
  const besideWidth = Math.floor(rowWidth - amountWidth - gap);
  const key = name + '|' + besideWidth;
  const fullWidth = decision.key === key && decision.fullWidth;

  return (
    <View
      onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}
      className={fullWidth ? 'gap-0.5' : 'flex-row items-start gap-3'}
    >
      <Text
        variant='label'
        numberOfLines={nameLines}
        className={cn(!fullWidth && 'min-w-0 flex-1', nameClassName)}
      >
        {name}
      </Text>
      <Text
        variant='amount'
        numberOfLines={1}
        onLayout={(event) => setAmountWidth(event.nativeEvent.layout.width)}
        className={cn('shrink-0', fullWidth && 'self-end')}
      >
        {amount}
      </Text>
      {/* The name laid out at the width beside the amount, read off screen to choose the layout. */}
      {besideWidth > 0 && amountWidth > 0 && (
        <Text
          key={key}
          variant='label'
          pointerEvents='none'
          accessibilityElementsHidden
          importantForAccessibility='no-hide-descendants'
          onTextLayout={(event) => {
            const lines = event.nativeEvent.lines.map((line) => line.text);
            setDecision({ key, fullWidth: nameNeedsFullWidth(lines, 2) });
          }}
          style={{ width: besideWidth }}
          className={cn('absolute left-0 top-0 opacity-0', nameClassName)}
        >
          {name}
        </Text>
      )}
    </View>
  );
}
