import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

/** Widths of the texts drawn on one line; onLayout reports each again when its text or the font size changes. */
export function useOneLineWidths(count: number) {
  const [widths, setWidths] = useState<number[]>(() => Array(count).fill(0));
  return {
    widths,
    isComplete: widths.length === count && widths.every((width) => width > 0),
    onLayout: (index: number) => (event: LayoutChangeEvent) => {
      const width = event.nativeEvent.layout.width;
      setWidths((current) =>
        current[index] === width
          ? current
          : Array.from({ length: count }, (_, at) => (at === index ? width : (current[at] ?? 0)))
      );
    },
  };
}
