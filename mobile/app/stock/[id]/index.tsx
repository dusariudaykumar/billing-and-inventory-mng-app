import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { toast } from 'sonner-native';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import Minus from 'lucide-react-native/icons/minus';
import Pencil from 'lucide-react-native/icons/pencil';
import Plus from 'lucide-react-native/icons/plus';
import Trash from 'lucide-react-native/icons/trash-2';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { api } from '@/data/api';
import { money, quantity, toPaise, unitLabel } from '@/format';
import { cn } from '@/lib/utils';
import { ItemRoute, type ItemState } from '@/stock/item-route';
import { LowBadge } from '@/stock/low-badge';
import { lowThreshold, roundQuantity } from '@/stock/quantity';
import { ConfirmDialog } from '@/ui/confirm-dialog';
import { ErrorCard } from '@/ui/feedback';
import { ListRow, Tile } from '@/ui/list';
import { SafeAreaView } from '@/ui/tab-screen';

function Price({
  label,
  value,
  detail,
  className,
}: {
  label: string;
  value: string;
  detail?: string;
  className?: string;
}) {
  return (
    <View className='flex-row items-start justify-between gap-3'>
      <Text className='shrink'>{label}</Text>
      <View className='shrink-0 items-end'>
        <Text variant='label' className={className}>
          {value}
        </Text>
        {!!detail && (
          <Text variant='hint' className={className}>
            {detail}
          </Text>
        )}
      </View>
    </View>
  );
}

function Details({ item, loadError }: ItemState) {
  const { _id, name, units, sellingPrice, purchasePrice } = item;
  const unit = unitLabel(units);
  const inStock = roundQuantity(item.quantity);
  const low = inStock < lowThreshold;
  const price = toPaise(sellingPrice);
  const profit = price - toPaise(purchasePrice);
  const path = '/stock/' + _id;
  const [confirming, setConfirming] = useState(false);
  const [remove, { isLoading, error }] = api.useDeleteItemMutation();

  async function deleteItem() {
    if (isLoading) return;
    const result = await remove(_id);
    if (result.error) return;
    router.back();
    toast('Item deleted.');
  }

  return (
    <SafeAreaView className='bg-background flex-1'>
      <ScrollView contentContainerClassName='gap-3 p-5'>
        <View className='flex-row items-center justify-between gap-2'>
          <Button
            size='icon'
            variant='outline'
            accessibilityLabel='Back'
            onPress={() => router.back()}
          >
            <Icon as={ArrowLeft} size={22} />
          </Button>
          <Button
            size='icon'
            variant='outline'
            accessibilityLabel='Edit item'
            onPress={() => router.push(path + '/edit')}
          >
            <Icon as={Pencil} size={22} />
          </Button>
        </View>
        {loadError}
        {low && <LowBadge value={inStock} />}
        <Text variant='title' numberOfLines={2}>
          {name}
        </Text>
        <Card className='items-center gap-2 p-4'>
          <Text variant='hint' className='text-muted-foreground'>
            In stock
          </Text>
          <View className='max-w-full flex-row flex-wrap items-baseline justify-center gap-x-2'>
            <Text
              variant='title'
              className={cn(
                'text-[60px] leading-[76px]',
                inStock <= 0 ? 'text-red' : low && 'text-amber'
              )}
            >
              {quantity(inStock)}
            </Text>
            <Text className='text-muted-foreground text-2xl leading-8'>
              {unit}
            </Text>
          </View>
          <Text
            variant='hint'
            textBreakStrategy='balanced'
            className='text-muted-foreground text-center'
          >
            {'Items below ' + lowThreshold + ' show on Home under Running\u00A0low.'}
          </Text>
          <View className='mt-2 flex-row flex-wrap gap-3'>
            <Button
              className='grow'
              onPress={() => router.push(path + '/adjust')}
            >
              <Icon as={Plus} size={20} className='text-primary-foreground' />
              <Text>Add stock</Text>
            </Button>
            <Button
              variant='secondary'
              className='grow'
              onPress={() => router.push(path + '/adjust?mode=remove')}
            >
              <Icon as={Minus} size={20} />
              <Text>Remove</Text>
            </Button>
          </View>
        </Card>
        <Card className='gap-4 p-4'>
          <Price label='Selling price' value={money(sellingPrice)} />
          <Price label='Buying price' value={money(purchasePrice)} />
          <Price
            label={'Profit per\u00A0' + (unit === 'pcs' ? 'piece' : unit)}
            value={money(profit / 100)}
            detail={
              price
                ? Math.round((100 * profit) / price) + '%'
                : undefined
            }
            className={profit < 0 ? 'text-red' : 'text-green'}
          />
          <Separator />
          <Price
            label='Stock value at buying price'
            value={money(inStock * purchasePrice)}
          />
        </Card>
        <Card>
          <ListRow
            title={isLoading ? 'Deleting…' : 'Delete item'}
            subtitle='Old bills keep their lines'
            onPress={isLoading ? undefined : () => setConfirming(true)}
            leading={
              <Tile className='bg-rose'>
                <Icon as={Trash} size={21} className='text-red' />
              </Tile>
            }
          />
        </Card>
        {error && <ErrorCard error={error} retry={deleteItem} />}
      </ScrollView>
      <ConfirmDialog
        open={confirming}
        title='Delete item?'
        body='Old bills keep their lines.'
        action='Delete'
        destructive
        testID='confirm-delete-item'
        onConfirm={() => {
          setConfirming(false);
          deleteItem();
        }}
        onCancel={() => setConfirming(false)}
      />
    </SafeAreaView>
  );
}

export default function StockItem() {
  return <ItemRoute>{(state) => <Details {...state} />}</ItemRoute>;
}
