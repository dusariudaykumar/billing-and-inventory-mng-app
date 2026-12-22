import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { partsThatFit } from './row-words';

/** Shows the leading parts that fit whole, so a cut never leaves a lone separator. */
export function FittingParts({ parts }: { parts: string[] }) {
  const key = parts.join('|');
  const [available, setAvailable] = useState(0);
  const [measured, setMeasured] = useState<{ key: string; widths: number[] }>({
    key: '',
    widths: [],
  });
  const widths = measured.key === key ? measured.widths : [];
  const isMeasured =
    available > 0 &&
    widths.filter((width) => width > 0).length === parts.length;
  const shown = isMeasured ? partsThatFit(available, widths) : 1;

  function measure(index: number, width: number) {
    setMeasured((current) => {
      const next = current.key === key ? [...current.widths] : [];
      if (next[index] === width) return current;
      next[index] = width;
      return { key, widths: next };
    });
  }

  return (
    <View
      onLayout={(event) => setAvailable(event.nativeEvent.layout.width)}
      // The first part never shrinks; a row that is too narrow for it moves its neighbour to the next line.
      style={{ minWidth: widths[0] ?? 0 }}
      className='flex-1 overflow-hidden'
    >
      <Text variant='hint' numberOfLines={1}>
        {parts.slice(0, shown).join('')}
      </Text>
      {/* Natural widths, read off screen; 2000 only keeps the copy unwrapped. */}
      {/* Keyed by the text, so a recycled list row measures its new parts again. */}
      <View
        key={key}
        pointerEvents='none'
        accessibilityElementsHidden
        importantForAccessibility='no-hide-descendants'
        className='absolute left-0 top-0 w-[2000px] flex-row opacity-0'
      >
        {parts.map((part, index) => (
          <Text
            key={index}
            variant='hint'
            onLayout={(event) => measure(index, event.nativeEvent.layout.width)}
          >
            {part}
          </Text>
        ))}
      </View>
    </View>
  );
}
