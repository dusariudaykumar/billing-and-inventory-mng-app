import { useState } from 'react';
import { ScrollView } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { actionGap } from './action-gap';

// The screen padding the row cancels, so it runs to the screen edges (-mx-5, px-5).
const inset = 20;

export type Action = {
  label: string;
  icon: LucideIcon;
  disabled?: boolean;
  onPress: () => void;
};

/** One row of actions that scrolls sideways, with the next action partly in view when they do not all fit. */
export function ActionRow({ actions }: { actions: Action[] }) {
  const [viewport, setViewport] = useState(0);
  const [widths, setWidths] = useState<number[]>(() => actions.map(() => 0));
  const measured = viewport > 0 && widths.every(Boolean);
  const gap = measured ? actionGap(widths, viewport, { inset, gap: 8 }) : 8;
  const measure = (index: number, width: number) =>
    setWidths((current) =>
      current[index] === width
        ? current
        : current.map((old, at) => (at === index ? width : old))
    );
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      onLayout={(event) => setViewport(event.nativeEvent.layout.width)}
      className='-mx-5'
      contentContainerClassName='px-5'
      contentContainerStyle={{ gap }}
    >
      {actions.map(({ label, icon, disabled, onPress }, index) => (
        <Button
          key={label}
          variant='secondary'
          size='sm'
          className='min-h-12'
          disabled={disabled}
          onPress={onPress}
          onLayout={(event) => measure(index, event.nativeEvent.layout.width)}
        >
          <Icon as={icon} />
          <Text numberOfLines={1}>{label}</Text>
        </Button>
      ))}
    </ScrollView>
  );
}
