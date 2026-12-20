import { useRef, useState } from 'react';
import { nanoid } from '@reduxjs/toolkit';
import { Keyboard, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import Animated, { FadeInDown } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Minus from 'lucide-react-native/icons/minus';
import Plus from 'lucide-react-native/icons/plus';
import { api } from '@/data/api';
import type { Item } from '@/data/types';
import { quantityError, stockQuantity, stockUnit } from '@/stock/quantity';
import { ItemRoute } from '@/stock/item-route';
import { Button, IconButton } from '@/ui/controls';
import { ErrorCard, useSnackbar } from '@/ui/feedback';
import { Sheet } from '@/ui/sheet';
import { color, motion, ui } from '@/ui/theme';

const drafts = new WeakMap<
  Item,
  { action: string; amount: string; clientRequestId?: string }
>();

function Adjustment({
  item,
  loadError,
}: {
  item: Item;
  loadError: React.ReactNode;
}) {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const [action, setAction] = useState(mode === 'remove' ? 'Remove' : 'Add');
  const [amount, setAmount] = useState(() => {
    const draft = drafts.get(item);
    return draft?.action === action ? draft.amount : '';
  });
  const saving = useRef(false);
  // A lost reply can hide a successful save, even if the user edits the amount before retrying.
  const [clientRequestId] = useState(
    () => drafts.get(item)?.clientRequestId ?? nanoid()
  );
  const [adjust, { isLoading, error, reset }] = api.useAddStockMutation();
  const notify = useSnackbar();
  const unit = stockUnit(item.units);
  const value = Number(amount);
  const quantity = stockQuantity(item.quantity);
  const invalid =
    quantityError(amount, unit) ??
    (value <= 0 ? 'Enter a quantity above zero.' : undefined);
  const change = action === 'Remove' ? -value : value;
  const after = stockQuantity(quantity + change);
  const ink = after < 0 ? color.red : color.green;

  function select(next: string) {
    reset();
    setAmount(next);
  }
  function step(by: number) {
    void Haptics.selectionAsync();
    select(String(Math.max(0, stockQuantity((invalid ? 0 : value) + by))));
  }
  async function save() {
    if (invalid || saving.current) return;
    saving.current = true;
    Keyboard.dismiss();
    const result = await adjust({
      id: item._id,
      addQuantity: change,
      clientRequestId,
    });
    if (!result.data) {
      saving.current = false;
      return;
    }
    drafts.delete(item);
    router.back();
    notify({
      message:
        item.name +
        ' · ' +
        stockQuantity(result.data.quantity) +
        ' ' +
        unit +
        ' in stock.',
    });
  }

  return (
    <Sheet
      open
      title='Change stock'
      busy={isLoading}
      footer={
        !error && (
          <Button
            label='Save'
            disabled={!!invalid}
            busy={isLoading}
            onPress={save}
          />
        )
      }
      onClose={() => {
        if (error && 'status' in error && error.status === 409)
          drafts.delete(item);
        else drafts.set(item, { action, amount, clientRequestId });
        router.back();
      }}
    >
      {loadError}
      <Text style={ui.body}>
        {item.name} · {quantity} {unit} now
      </Text>
      <View pointerEvents={isLoading ? 'none' : 'auto'} style={{ gap: 20 }}>
        <View
          style={[
            ui.row,
            {
              gap: 4,
              padding: 4,
              borderRadius: 16,
              backgroundColor: color.tile,
            },
          ]}
        >
          {['Add', 'Remove'].map((label) => (
            <Button
              key={label}
              label={label}
              variant='secondary'
              style={{
                flex: 1,
                minHeight: 46,
                borderWidth: 0,
                backgroundColor: action === label ? color.white : color.tile,
              }}
              onPress={() => {
                reset();
                setAction(label);
                void Haptics.selectionAsync();
              }}
            />
          ))}
        </View>
        <View style={[ui.row, { justifyContent: 'center' }]}>
          <IconButton label='Less' icon={Minus} onPress={() => step(-1)} />
          <View style={{ flex: 1, alignItems: 'center' }}>
            <BottomSheetTextInput
              accessibilityLabel='Quantity'
              keyboardType={unit === 'pcs' ? 'number-pad' : 'decimal-pad'}
              selectTextOnFocus
              value={amount}
              onChangeText={select}
              placeholder='0'
              placeholderTextColor={color.subtle}
              style={[
                ui.title,
                {
                  width: '100%',
                  fontSize: 46,
                  padding: 0,
                  textAlign: 'center',
                },
              ]}
            />
            <Text style={ui.hint}>{unit}</Text>
          </View>
          <IconButton label='More' icon={Plus} onPress={() => step(1)} />
        </View>
        <View style={[ui.row, { gap: 8, justifyContent: 'center' }]}>
          {[5, 10, 20, 50].map((by) => (
            <Button
              key={by}
              label={'+' + by}
              onPress={() => step(by)}
              variant={value === by ? 'primary' : 'secondary'}
              style={{
                minHeight: 44,
                flex: 1,
                paddingHorizontal: 4,
                borderRadius: 12,
              }}
            />
          ))}
        </View>
        {error ? (
          <ErrorCard error={error} retry={save} />
        ) : isLoading ? null : amount && invalid ? (
          <Text style={[ui.hint, { color: color.red }]}>{invalid}</Text>
        ) : (
          <View
            style={[
              ui.row,
              {
                padding: 14,
                justifyContent: 'center',
                backgroundColor: after < 0 ? color.rose : color.mint,
                borderRadius: 16,
              },
            ]}
          >
            <Text style={ui.heading}>{quantity}</Text>
            <ChevronRight size={20} color={ink} />
            <Animated.Text
              key={after}
              entering={FadeInDown.duration(motion.step)}
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[ui.heading, { color: ink, flexShrink: 1 }]}
            >
              {after} {unit}
            </Animated.Text>
            <Text style={[ui.hint, { color: ink }]}>after saving</Text>
          </View>
        )}
      </View>
    </Sheet>
  );
}

export default function AdjustStock() {
  return (
    <ItemRoute>
      {(item, loadError) => <Adjustment item={item} loadError={loadError} />}
    </ItemRoute>
  );
}
