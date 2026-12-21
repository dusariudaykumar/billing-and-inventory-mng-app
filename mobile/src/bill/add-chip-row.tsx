import { useState } from 'react';
import { ScrollView } from 'react-native';
import Plus from 'lucide-react-native/icons/plus';
import PackagePlus from 'lucide-react-native/icons/package-plus';
import Wrench from 'lucide-react-native/icons/wrench';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { peekGap } from './peek';

// The row spans the screen; its first and last chip keep the screen padding (px-5).
const inset = 20;

/** New item to stock, Custom item and Service in one row that scrolls sideways. */
export function AddChipRow({
  openNewItem,
  openCustom,
}: {
  openNewItem: () => void;
  openCustom: (kind: 'custom' | 'service') => void;
}) {
  const [viewport, setViewport] = useState(0);
  const [widths, setWidths] = useState([0, 0, 0]);
  const measured = viewport > 0 && widths.every(Boolean);
  const gap = measured ? peekGap(widths, viewport, { inset, gap: 8 }) : 8;
  const measure = (index: number) => (width: number) =>
    setWidths((current) =>
      current[index] === width
        ? current
        : current.map((old, at) => (at === index ? width : old))
    );
  const chips = [
    { label: 'New item to stock', icon: Plus, onPress: openNewItem },
    {
      label: 'Custom item',
      icon: PackagePlus,
      onPress: () => openCustom('custom'),
    },
    { label: 'Service', icon: Wrench, onPress: () => openCustom('service') },
  ];
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps='handled'
      onLayout={(event) => setViewport(event.nativeEvent.layout.width)}
      contentContainerClassName='px-5'
      contentContainerStyle={{ gap }}
    >
      {chips.map(({ label, icon, onPress }, index) => (
        <Button
          key={label}
          variant='outline'
          size='sm'
          className='min-h-12 overflow-hidden'
          onPress={onPress}
          onLayout={(event) => measure(index)(event.nativeEvent.layout.width)}
        >
          <Icon as={icon} size={20} />
          <Text>{label}</Text>
        </Button>
      ))}
    </ScrollView>
  );
}
