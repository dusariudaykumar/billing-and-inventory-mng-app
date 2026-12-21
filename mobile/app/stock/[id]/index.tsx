import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { toast } from 'sonner-native';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import Minus from 'lucide-react-native/icons/minus';
import Pencil from 'lucide-react-native/icons/pencil';
import Plus from 'lucide-react-native/icons/plus';
import Trash from 'lucide-react-native/icons/trash-2';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button, buttonVariants } from '@/components/ui/button';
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
import { ErrorCard } from '@/ui/feedback';
import { ListRow, Tile } from '@/ui/list';
import { SafeAreaView } from '@/ui/tab-screen';

function Price({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <View className='flex-row items-center justify-between gap-2'>
      <Text className='shrink'>{label}</Text>
      <Text variant='label' className={className}>
        {value}
      </Text>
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
        <Text variant='title'>{name}</Text>
        <Card className='items-center gap-2 p-4'>
          <Text variant='hint' className='text-muted-foreground'>
            In stock
          </Text>
          <View className='max-w-full flex-row items-baseline gap-2'>
            <Text
              variant='title'
              numberOfLines={1}
              adjustsFontSizeToFit
              className={cn(
                'shrink text-[60px] leading-[76px]',
                inStock <= 0 ? 'text-destructive' : low && 'text-amber'
              )}
            >
              {quantity(inStock)}
            </Text>
            <Text className='text-muted-foreground text-2xl leading-8'>
              {unit}
            </Text>
          </View>
          <Text variant='hint' className='text-muted-foreground text-center'>
            Items below {lowThreshold} show on Home under Running low.
          </Text>
          <View className='mt-2 flex-row gap-3'>
            <Button
              className='flex-[1.3] px-2'
              onPress={() => router.push(path + '/adjust')}
            >
              <Icon as={Plus} size={20} className='text-primary-foreground' />
              <Text>Add stock</Text>
            </Button>
            <Button
              variant='secondary'
              className='flex-1 px-2'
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
            label={'Profit per ' + (unit === 'pcs' ? 'piece' : unit)}
            value={
              money(profit / 100) +
              (price ? ' · ' + Math.round((100 * profit) / price) + '%' : '')
            }
            className={profit < 0 ? 'text-destructive' : 'text-green'}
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
                <Icon as={Trash} size={21} className='text-destructive' />
              </Tile>
            }
          />
        </Card>
        {error && <ErrorCard error={error} retry={deleteItem} />}
      </ScrollView>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className='font-display text-[21px] font-normal'>
              {'Delete ' + name + '?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Old bills keep their lines.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              <Text>Keep item</Text>
            </AlertDialogCancel>
            <AlertDialogAction
              testID='confirm-delete-item'
              className={buttonVariants({ variant: 'destructive' })}
              onPress={deleteItem}
            >
              <Text className='text-destructive'>Delete item</Text>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SafeAreaView>
  );
}

export default function StockItem() {
  return <ItemRoute>{(state) => <Details {...state} />}</ItemRoute>;
}
