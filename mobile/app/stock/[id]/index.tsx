import { Alert, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import Minus from 'lucide-react-native/icons/minus';
import Pencil from 'lucide-react-native/icons/pencil';
import Plus from 'lucide-react-native/icons/plus';
import Trash from 'lucide-react-native/icons/trash-2';
import { api } from '@/data/api';
import type { Item } from '@/data/types';
import { money, toPaise } from '@/format';
import { lowThreshold } from '@/stock/inventory';
import { stockQuantity, stockUnit } from '@/stock/quantity';
import { ItemRoute } from '@/stock/item-route';
import { LowBadge } from '@/stock/low-badge';
import { Button, IconButton } from '@/ui/controls';
import { ErrorCard, useSnackbar } from '@/ui/feedback';
import { Divider, ListRow } from '@/ui/list';
import { color, ui } from '@/ui/theme';

function Price({
  label,
  value,
  ink,
}: {
  label: string;
  value: string;
  ink?: string;
}) {
  return (
    <View style={ui.spread}>
      <Text style={[ui.body, { flexShrink: 1 }]}>{label}</Text>
      <Text style={[ui.label, { color: ink ?? color.ink }]}>{value}</Text>
    </View>
  );
}

function Details({
  item,
  loadError,
}: {
  item: Item;
  loadError: React.ReactNode;
}) {
  const { _id, name, units, sellingPrice, purchasePrice } = item;
  const unit = stockUnit(units);
  const quantity = stockQuantity(item.quantity);
  const low = quantity < lowThreshold;
  const price = toPaise(sellingPrice);
  const profit = price - toPaise(purchasePrice);
  const path = '/stock/' + _id;
  const [remove, { isLoading, error }] = api.useDeleteItemMutation();
  const notify = useSnackbar();

  function confirmDelete() {
    if (isLoading) return;
    Alert.alert('Delete ' + name + '?', 'Old bills keep their lines.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete item',
        style: 'destructive',
        onPress: async () => {
          const result = await remove(_id);
          if (!result.error) {
            router.back();
            notify({ message: name + ' deleted.' });
          }
        },
      },
    ]);
  }

  return (
    <SafeAreaView style={ui.screen}>
      <ScrollView contentContainerStyle={[ui.content, { gap: 12 }]}>
        <View style={ui.spread}>
          <IconButton icon={ArrowLeft} label='Back' onPress={router.back} />
          <IconButton
            icon={Pencil}
            label='Edit item'
            onPress={() => router.push(path + '/edit')}
          />
        </View>
        {loadError}
        {low && <LowBadge quantity={quantity} />}
        <Text style={ui.title}>{name}</Text>
        <View style={[ui.card, { padding: 16, alignItems: 'center', gap: 8 }]}>
          <Text style={ui.hint}>In stock</Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[
              ui.title,
              {
                fontSize: 60,
                color:
                  quantity <= 0 ? color.red : low ? color.amber : color.ink,
              },
            ]}
          >
            {quantity}{' '}
            <Text style={{ fontSize: 24, color: color.subtle }}>{unit}</Text>
          </Text>
          <Text style={[ui.hint, { textAlign: 'center' }]}>
            Items below {lowThreshold} show on Home under Running low.
          </Text>
          <View style={[ui.row, { marginTop: 8 }]}>
            <Button
              icon={Plus}
              label='Add stock'
              style={{ flex: 1.3, paddingHorizontal: 8 }}
              onPress={() => router.push(path + '/adjust')}
            />
            <Button
              icon={Minus}
              variant='secondary'
              label='Remove'
              style={{ flex: 1, paddingHorizontal: 8 }}
              onPress={() => router.push(path + '/adjust?mode=remove')}
            />
          </View>
        </View>
        <View style={[ui.card, { padding: 16, gap: 16 }]}>
          <Price label='Selling price' value={money(sellingPrice)} />
          <Price label='Buying price' value={money(purchasePrice)} />
          <Price
            label={'Profit per ' + (unit === 'pcs' ? 'piece' : unit)}
            value={
              money(profit / 100) +
              (price ? ' · ' + Math.round((100 * profit) / price) + '%' : '')
            }
            ink={profit < 0 ? color.red : color.green}
          />
          <Divider />
          <Price
            label='Stock value at buying price'
            value={money(quantity * purchasePrice)}
          />
        </View>
        <View style={ui.card}>
          <ListRow
            title={isLoading ? 'Deleting…' : 'Delete item'}
            subtitle='Old bills keep their lines'
            onPress={confirmDelete}
            leading={
              <View style={[ui.tile, { backgroundColor: color.rose }]}>
                <Trash size={21} color={color.red} />
              </View>
            }
          />
        </View>
        {error && <ErrorCard error={error} retry={confirmDelete} />}
      </ScrollView>
    </SafeAreaView>
  );
}

export default function StockItem() {
  return (
    <ItemRoute>
      {(item, loadError) => <Details item={item} loadError={loadError} />}
    </ItemRoute>
  );
}
