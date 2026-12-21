import * as Haptics from 'expo-haptics';
import { Text } from '@/components/ui/text';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { DueFilter } from '@/data/types';
import { cn } from '@/lib/utils';

export function FilterTabs({
  filter,
  counts,
  onChange,
}: {
  filter: DueFilter;
  counts?: { owing: number; all: number };
  onChange: (filter: DueFilter) => void;
}) {
  const names: Record<DueFilter, string> = { due: 'Owe money', all: 'All' };
  const count = (filter: DueFilter) =>
    counts && (filter === 'due' ? counts.owing : counts.all);
  const label = (filter: DueFilter) =>
    names[filter] + (counts ? ' · ' + count(filter) : '');
  return (
    <ToggleGroup
      type='single'
      value={filter}
      onValueChange={(value) => {
        if (value !== 'due' && value !== 'all') return;
        void Haptics.selectionAsync();
        onChange(value);
      }}
      className='bg-muted gap-1 rounded-2xl p-1'
    >
      {(['due', 'all'] as const).map((item) => (
        <ToggleGroupItem
          key={item}
          value={item}
          accessibilityLabel={label(item)}
          className={cn(
            'min-h-12 flex-1 basis-0 flex-row flex-wrap content-center items-center justify-center rounded-xl border-0 px-2',
            filter !== item && 'bg-transparent'
          )}
        >
          {/* At a large font the count moves under the name instead of cutting it. */}
          <Text>{names[item]}</Text>
          {counts && <Text>{'· ' + count(item)}</Text>}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
