import { useRef, useState } from 'react';
import { Keyboard, TextInput, View } from 'react-native';
import { nanoid } from '@reduxjs/toolkit';
import { router, useLocalSearchParams } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Minus from 'lucide-react-native/icons/minus';
import Plus from 'lucide-react-native/icons/plus';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { api } from '@/data/api';
import { quantity as formatQuantity, unitLabel } from '@/format';
import { cn } from '@/lib/utils';
import { ItemRoute, type ItemState } from '@/stock/item-route';
import { readQuantity, stockAfterAddingError } from '@/numbers';
import { isPieces, roundQuantity } from '@/stock/quantity';
import { removeLimitText } from '@/stock/stock-words';
import { ErrorCard } from '@/ui/feedback';
import { motion } from '@/ui/motion';
import { Sheet, SheetFieldBox } from '@/ui/sheet';
import { stackToaster, useToastOnUnmount } from '@/ui/toaster';

type Action = 'Add' | 'Remove';

// No reply, or a server failure: the change may already be applied.
function isUnknownResult(error: object) {
  return (
    !('status' in error) ||
    typeof error.status !== 'number' ||
    error.status >= 500
  );
}

function Adjustment({ item, loadError, fetchedAt, refresh }: ItemState) {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const [openedAt] = useState(Date.now);
  const fresh = fetchedAt >= openedAt;
  const toastOnClose = useToastOnUnmount(stackToaster);
  const [action, setAction] = useState<Action>(
    mode === 'remove' ? 'Remove' : 'Add'
  );
  const [amount, setAmount] = useState('');
  // One key per attempt: a retry of the same details reuses it, any edit makes a new one.
  const requestId = useRef(nanoid());
  const saving = useRef(false);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [adjust, { isLoading, error, reset }] = api.useAddStockMutation();
  const unknown = !!error && isUnknownResult(error);
  const locked = isLoading || unknown;

  const unit = unitLabel(item.units);
  const typed = readQuantity(amount, {
    pieces: isPieces(item.units),
    aboveZero: true,
  });
  const value = typed.value ?? 0;
  const current = roundQuantity(item.quantity);
  const change = action === 'Remove' ? -value : value;
  const after = roundQuantity(current + change);
  const invalid =
    typed.error ??
    (action === 'Remove' && fresh && value > current
      ? removeLimitText(current, item.units)
      : undefined) ??
    (action === 'Add' && fresh ? stockAfterAddingError(after) : undefined);

  function edit(next: string) {
    reset();
    requestId.current = nanoid();
    setAmount(next);
  }
  function step(by: number) {
    void Haptics.selectionAsync();
    edit(String(Math.max(0, roundQuantity((typed.error ? 0 : value) + by))));
  }
  async function save() {
    if (invalid || !fresh || saving.current) return;
    saving.current = true;
    Keyboard.dismiss();
    const result = await adjust({
      id: item._id,
      addQuantity: change,
      clientRequestId: requestId.current,
    });
    saving.current = false;
    if (!result.data) return;
    toastOnClose('Stock updated.');
    router.back();
  }

  return (
    <Sheet
      open
      title='Change stock'
      busy={isLoading}
      hasChanges={amount !== ''}
      footer={
        !unknown && (
          <Button
            disabled={!!invalid || !fresh || !!error}
            busy={isLoading}
            onPress={save}
          >
            <Text>Save</Text>
          </Button>
        )
      }
      onClose={() => {
        if (unknown) refresh();
        router.back();
      }}
    >
      {!error && loadError}
      <View className='flex-row'>
        <Text numberOfLines={1} className='shrink'>
          {item.name}
        </Text>
        {fresh && (
          <Text className='shrink-0'>
            {' · ' + formatQuantity(current) + ' ' + unit + ' now'}
          </Text>
        )}
      </View>
      <SheetFieldBox className='gap-5'>
        <View pointerEvents={locked ? 'none' : 'auto'} className='gap-5'>
          <ToggleGroup
            type='single'
            value={action}
            onValueChange={(next) => {
              if (next !== 'Add' && next !== 'Remove') return;
              edit(amount);
              setAction(next);
              void Haptics.selectionAsync();
            }}
            className='bg-muted gap-1 rounded-2xl p-1'
          >
            {(['Add', 'Remove'] as const).map((option) => (
              <ToggleGroupItem
                key={option}
                value={option}
                accessibilityLabel={option}
                className={cn(
                  'min-h-12 flex-1 rounded-xl border-0',
                  action !== option && 'bg-transparent'
                )}
              >
                <Text className='text-[17px]'>{option}</Text>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <View className='flex-row items-center justify-center gap-3'>
            <Button
              size='icon'
              variant='outline'
              className='size-12'
              accessibilityLabel='Less'
              onPress={() => step(-1)}
            >
              <Icon as={Minus} size={22} />
            </Button>
            <View className='flex-1 items-center'>
              <Input
                sheet
                ref={input}
                // A tap on the focused field would put the cursor mid-number; select it all so typing replaces it.
                onPressOut={() =>
                  requestAnimationFrame(() =>
                    input.current?.setSelection(0, amount.length)
                  )
                }
                testID='input-quantity'
                accessibilityLabel='Quantity'
                keyboardType={
                  isPieces(item.units) ? 'number-pad' : 'decimal-pad'
                }
                selectTextOnFocus
                editable={!locked}
                value={amount}
                onChangeText={edit}
                placeholder='0'
                className='font-display h-auto min-h-0 border-0 bg-transparent p-0 text-center text-[46px] leading-[60px] opacity-100'
              />
              <Text variant='hint'>{unit}</Text>
            </View>
            <Button
              size='icon'
              className='border-primary bg-primary size-12'
              accessibilityLabel='More'
              onPress={() => step(1)}
            >
              <Icon as={Plus} size={22} className='text-primary-foreground' />
            </Button>
          </View>
          <View className='flex-row justify-center gap-2'>
            {[5, 10, 20, 50].map((by) => (
              <Button
                key={by}
                size='sm'
                variant={value === by ? 'default' : 'secondary'}
                className='min-h-12 flex-1 rounded-xl px-1'
                onPress={() => step(by)}
              >
                <Text>{'+' + by}</Text>
              </Button>
            ))}
          </View>
        </View>
        {error ? (
          <ErrorCard error={error} retry={unknown ? save : undefined} />
        ) : !fresh ? (
          <Skeleton className='h-[54px] rounded-2xl' />
        ) : isLoading ? null : amount && invalid ? (
          <Text variant='hint' className='text-red'>
            {invalid}
          </Text>
        ) : value === 0 ? null : (
          <View
            className={cn(
              'flex-row flex-wrap items-center justify-center gap-x-2 rounded-2xl p-3.5',
              after < 0 ? 'bg-rose' : 'bg-mint'
            )}
          >
            <Text variant='heading'>{formatQuantity(current)}</Text>
            <Icon
              as={ChevronRight}
              size={20}
              className={after < 0 ? 'text-red' : 'text-green'}
            />
            <Animated.View
              key={after}
              entering={FadeInDown.duration(motion.step)}
            >
              <Text
                variant='heading'
                className={after < 0 ? 'text-red' : 'text-green'}
              >
                {formatQuantity(after)} {unit}
              </Text>
            </Animated.View>
            <Text
              variant='hint'
              className={after < 0 ? 'text-red' : 'text-green'}
            >
              after saving
            </Text>
          </View>
        )}
      </SheetFieldBox>
    </Sheet>
  );
}

export default function AdjustStock() {
  return <ItemRoute>{(state) => <Adjustment {...state} />}</ItemRoute>;
}
