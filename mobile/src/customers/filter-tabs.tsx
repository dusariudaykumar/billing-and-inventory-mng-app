import { useState } from 'react';
import { Text } from '@/components/ui/text';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { DueFilter } from '@/data/types';
import { cn } from '@/lib/utils';

const filters = ['due', 'all'] as const;
const names: Record<DueFilter, string> = { due: 'Owe money', all: 'All' };
// The tab's px-2 on each side, and the room between the label and its count.
const tabPadding = 16;
const countGap = 6;

type Widths = { label: number; count: number; tab: number };
const unmeasured: Widths = { label: 0, count: 0, tab: 0 };

export function FilterTabs({
  filter,
  counts,
  onChange,
}: {
  filter: DueFilter;
  counts?: { owing: number; all: number };
  onChange: (filter: DueFilter) => void;
}) {
  const count = (filter: DueFilter) =>
    counts && (filter === 'due' ? counts.owing : counts.all);
  const label = (filter: DueFilter) =>
    names[filter] + (counts ? ', ' + count(filter) : '');
  const [widths, setWidths] = useState<Record<DueFilter, Widths>>({
    due: unmeasured,
    all: unmeasured,
  });
  function measure(filter: DueFilter, change: Partial<Widths>) {
    setWidths((current) => {
      const next = { ...current[filter], ...change };
      const same = (Object.keys(next) as (keyof Widths)[]).every(
        (key) => Math.round(next[key]) === Math.round(current[filter][key])
      );
      return same ? current : { ...current, [filter]: next };
    });
  }
  // When one label and its count do not fit side by side, both tabs put the count under the label, so they match.
  const stacked =
    !!counts &&
    filters.some((item) => {
      const { label, count, tab } = widths[item];
      return tab > 0 && label + countGap + count > tab - tabPadding;
    });
  return (
    <ToggleGroup
      type='single'
      value={filter}
      onValueChange={(value) => {
        if (value !== 'due' && value !== 'all') return;
        onChange(value);
      }}
      className='bg-muted gap-1 rounded-2xl p-1'
    >
      {filters.map((item) => (
        <ToggleGroupItem
          key={item}
          value={item}
          accessibilityLabel={label(item)}
          onLayout={(event) => measure(item, { tab: event.nativeEvent.layout.width })}
          className={cn(
            'min-h-12 flex-1 basis-0 items-center justify-center gap-x-1.5 rounded-xl border-0 px-2',
            stacked ? 'flex-col py-1' : 'flex-row',
            filter !== item && 'bg-transparent'
          )}
        >
          <Text
            onTextLayout={(event) =>
              measure(item, {
                label: Math.max(...event.nativeEvent.lines.map((line) => line.width)),
              })
            }
          >
            {names[item]}
          </Text>
          {counts && (
            <Text
              className='opacity-70'
              onTextLayout={(event) =>
                measure(item, {
                  count: Math.max(...event.nativeEvent.lines.map((line) => line.width)),
                })
              }
            >
              {count(item)}
            </Text>
          )}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
