import * as Haptics from 'expo-haptics';
import { Text } from '@/components/ui/text';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { DueFilter } from '@/data/types';

export function FilterTabs({
  filter,
  counts,
  onChange,
}: {
  filter: DueFilter;
  counts?: { owing: number; all: number };
  onChange: (filter: DueFilter) => void;
}) {
  const labels: Record<DueFilter, string> = {
    due: 'Owe money' + (counts ? ' · ' + counts.owing : ''),
    all: 'All' + (counts ? ' · ' + counts.all : ''),
  };
  return (
    <ToggleGroup
      type='single'
      value={filter}
      onValueChange={(value) => {
        if (value !== 'due' && value !== 'all') return;
        void Haptics.selectionAsync();
        onChange(value);
      }}
      className='bg-border gap-1 rounded-2xl p-1'
    >
      {(['due', 'all'] as const).map((item) => (
        <ToggleGroupItem
          key={item}
          value={item}
          accessibilityLabel={labels[item]}
          className='min-h-11 flex-1 rounded-xl border-0'
        >
          <Text numberOfLines={1}>{labels[item]}</Text>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
