import { memo } from 'react';
import { Pressable, View } from 'react-native';
import Plus from 'lucide-react-native/icons/plus';
import type { Item } from '@/data/types';
import { money } from '@/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { stockCountText, useStableCallback } from './parts';

function stockLabel(item: Item) {
  return item.quantity > 0 && item.quantity < 10
    ? stockCountText(item.quantity, item.units).replace(/ in stock$/, ' left')
    : stockCountText(item.quantity, item.units);
}

const StockRow = memo(function StockRow({
  item,
  onAdd,
}: {
  item: Item;
  onAdd: (item: Item) => void;
}) {
  return (
    <Pressable
      accessibilityRole='button'
      onPress={() => onAdd(item)}
      android_ripple={{ color: '#80808033', foreground: true }}
      className='bg-card gap-1 px-4 py-3'
    >
      <View className='flex-row items-center gap-3'>
        <Text variant='label' className='flex-1'>
          {item.name}
        </Text>
        <Button
          variant='secondary'
          size='sm'
          className='min-h-12 -my-2 px-3.5'
          accessibilityLabel={'Add ' + item.name}
          onPress={() => onAdd(item)}
        >
          <Icon as={Plus} size={22} />
          <Text>Add</Text>
        </Button>
      </View>
      <Text variant='hint'>
        {money(item.sellingPrice) + ' · '}
        <Text variant='hint' className={cn(item.quantity < 0 && 'text-red')}>
          {stockLabel(item)}
        </Text>
      </Text>
    </Pressable>
  );
});

export function StockView({
  items,
  onAdd,
}: {
  items: Item[];
  onAdd: (item: Item) => void;
}) {
  const add = useStableCallback(onAdd);
  return (
    <Card>
      {items.map((item, index) => (
        <View key={item._id}>
          {index > 0 && <Separator />}
          <StockRow item={item} onAdd={add} />
        </View>
      ))}
    </Card>
  );
}
