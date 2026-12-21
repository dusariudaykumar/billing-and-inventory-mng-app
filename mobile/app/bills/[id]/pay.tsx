import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  PixelRatio,
  ScrollView,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { toast } from 'sonner-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import Banknote from 'lucide-react-native/icons/banknote';
import Smartphone from 'lucide-react-native/icons/smartphone';
import CreditCard from 'lucide-react-native/icons/credit-card';
import Landmark from 'lucide-react-native/icons/landmark';
import type { LucideIcon } from 'lucide-react-native';
import { api } from '@/data/api';
import { useReloadOnReturn } from '@/data/reload-on-return';
import type { Invoice, InvoiceStatus, PaymentMethod } from '@/data/types';
import { money, toPaise } from '@/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import {
  ToggleGroup,
  ToggleGroupIcon,
  ToggleGroupItem,
} from '@/components/ui/toggle-group';
import { ErrorCard, SkeletonRows } from '@/ui/feedback';
import { stackToaster } from '@/ui/toaster';
import { SafeAreaView } from '@/ui/tab-screen';
import { customerTitle, newKey } from '@/bill/draft';
import { BottomBar, StatusChip } from '@/bill/parts';
import { groupIndian, readPaise, rupeesText } from '@/numbers';
import { amountTyped } from '@/bills/amount-typed';

const methods: { method: PaymentMethod; label: string; icon: LucideIcon }[] = [
  { method: 'Cash', label: 'Cash', icon: Banknote },
  { method: 'UPI', label: 'UPI', icon: Smartphone },
  { method: 'Card', label: 'Card', icon: CreditCard },
  { method: 'Bank Transfer', label: 'Bank', icon: Landmark },
];

type Attempt = {
  request: {
    amount: number;
    paymentMethod: PaymentMethod;
    clientRequestId: string;
  };
  // What the sheet showed when it was sent; a refresh after a lost reply may already include it.
  shown: { invoice: Invoice };
};

function customerDuesOf(invoice: Invoice) {
  return {
    owed: toPaise(invoice.customerDues.stats.totalDueAmount),
    otherBills: invoice.customerDues.invoices.filter(
      (bill) => bill.id !== invoice._id && bill.dueAmount > 0,
    ).length,
  };
}

// No reply, or the server's deadline answered first: the payment may already be saved.
function isResultUnknown(status: unknown) {
  return (
    status === 'FETCH_ERROR' || status === 'TIMEOUT_ERROR' || status === 503
  );
}

const largestAmountSize = 48;
const smallestAmountSize = 16;

// The amount is the one figure here that may shrink, so a crore amount stays on one line.
function fitAmountSize(width: number, characters: number) {
  if (!width) return largestAmountSize;
  const scale = PixelRatio.getFontScale();
  // 72 is the ₹ sign, the gap and the padding; a digit is about 0.62 em wide.
  const size = (width - 72 * scale) / (Math.max(characters, 4) * 0.62 * scale);
  return Math.max(
    smallestAmountSize,
    Math.min(largestAmountSize, Math.floor(size)),
  );
}

export default function TakePayment() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const [openedAt] = useState(Date.now);
  const isLargeText = useWindowDimensions().fontScale > 1.25;
  // Load fresh each time the sheet opens, so the due includes a payment whose reply was lost.
  const fresh = { refetchOnMountOrArgChange: true } as const;
  const invoice = api.useInvoiceQuery(id, fresh);
  useReloadOnReturn(invoice.refetch);
  const loaded = (invoice.fulfilledTimeStamp ?? 0) >= openedAt;
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const data =
    attempt?.shown.invoice ?? (loaded ? invoice.currentData : undefined);
  const [pay, payment] = api.useAddPaymentMutation();
  const [amount, setAmount] = useState<string>();
  const [method, setMethod] = useState<PaymentMethod>('Cash');
  const [problem, setProblem] = useState<string>();
  const [fieldWidth, setFieldWidth] = useState(0);
  const sending = useRef(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const [scrollHeight, setScrollHeight] = useState(0);
  const amountY = useRef(0);
  const methodsBottom = useRef(0);
  const amountFocused = useRef(false);
  // The result sits below the methods on short phones; bring it into view once the choice is made.
  const showResult = () =>
    requestAnimationFrame(() => scroll.current?.scrollToEnd());

  // After the amount is typed, the method choice comes next; show it whole with its heading.
  useEffect(() => {
    const listener = Keyboard.addListener('keyboardDidHide', () => {
      if (!amountFocused.current) return;
      amountFocused.current = false;
      const hidden = methodsBottom.current - scrollHeight;
      if (hidden > 0) scroll.current?.scrollTo({ y: hidden + 16 });
    });
    return () => listener.remove();
  }, [scrollHeight]);

  const due = data ? toPaise(data.dueAmount) : 0;
  if (data && amount === undefined) setAmount(rupeesText(due));

  const typed = readPaise(amount ?? '', { aboveZero: true });
  const paise = attempt ? toPaise(attempt.request.amount) : typed.value;
  const tooMuch = !attempt && paise !== undefined && paise > due;
  const valid = paise !== undefined && !tooMuch;
  const left = valid ? Math.max(due - paise, 0) : due;
  const result: InvoiceStatus = left === 0 ? 'Paid' : 'Partially Paid';
  const name = data?.customerId
    ? customerTitle(data.customerId)
    : 'The customer';

  function owesText(shown: Invoice) {
    const { owed, otherBills } = customerDuesOf(shown);
    const after = owed - (valid ? paise : 0);
    const bills = otherBills + (left > 0 ? 1 : 0);
    return after > 0 && bills > 0
      ? `${name} will still owe ${money(after / 100)} on ${bills} ${
          bills === 1 ? 'bill' : 'bills'
        }.`
      : `${name} will owe nothing.`;
  }

  function save() {
    Keyboard.dismiss();
    if (!data || sending.current) return;
    if (attempt) {
      void send(attempt);
      return;
    }
    if (!valid) return;
    setProblem(undefined);
    // One key belongs to one sent amount and method; kept only while its result is unknown.
    const next = {
      request: {
        amount: paise / 100,
        paymentMethod: method,
        clientRequestId: newKey(),
      },
      shown: { invoice: data },
    };
    setAttempt(next);
    void send(next);
  }

  async function send(sent: Attempt) {
    sending.current = true;
    const outcome = await pay({ id, ...sent.request });
    sending.current = false;
    if (outcome.error) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      const status = 'status' in outcome.error ? outcome.error.status : null;
      if (isResultUnknown(status)) {
        setProblem(
          'The payment may already be saved. Tap Try again to check it safely.',
        );
      } else {
        setAttempt(null);
        setProblem(
          outcome.error.message ?? 'The payment was not saved. Try again.',
        );
      }
      // The failure shows above the amount; bring it and the payment it is about into view.
      requestAnimationFrame(() => scroll.current?.scrollTo({ y: 0 }));
      return;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // Over the header, so the bill's new total, due and balance stay in view.
    toast(
      outcome.data.dueAmount
        ? 'Payment saved.'
        : 'Payment saved. This bill is paid.',
      { toasterId: stackToaster, position: 'top-center' },
    );
    if (from === 'home') router.dismissTo('/');
    else router.back();
  }

  const shownMethod = attempt?.request.paymentMethod ?? method;
  const shownAmount = groupIndian(
    attempt ? rupeesText(paise!) : (amount ?? ''),
  );
  const amountSize = fitAmountSize(fieldWidth, shownAmount.length);
  const fieldError = attempt
    ? null
    : tooMuch
      ? `That is more than the ${money(due / 100)} due.`
      : (typed.error ?? null);
  const shownMethodLabel = methods.find(
    (option) => option.method === shownMethod,
  )?.label;

  // Keep the field and its reason above the keyboard when the reason appears.
  useEffect(() => {
    if (fieldError) scroll.current?.scrollTo({ y: amountY.current });
  }, [fieldError]);

  return (
    <SafeAreaView edges={['top', 'bottom']} className='bg-background flex-1'>
      <View className='flex-row items-center justify-between gap-2 px-5 pt-2'>
        <Button
          size='icon'
          variant='outline'
          accessibilityLabel='Back'
          onPress={() => router.back()}
        >
          <Icon as={ArrowLeft} size={22} />
        </Button>
        <View className='min-w-0 flex-1 items-center'>
          <Text variant='label' className='text-lg'>
            Take payment
          </Text>
          {data && (
            <Text variant='hint' numberOfLines={1}>
              Invoice #{data.invoiceNumber}
            </Text>
          )}
        </View>
        <View className='w-12' />
      </View>
      <ScrollView
        ref={scroll}
        onLayout={(event) => setScrollHeight(event.nativeEvent.layout.height)}
        keyboardShouldPersistTaps='handled'
        contentContainerClassName='gap-3 px-5 pb-4 pt-2'
      >
        {invoice.error && !data && (
          <ErrorCard error={invoice.error} retry={invoice.refetch} />
        )}
        {!data && !invoice.error && <SkeletonRows count={3} />}
        {data && problem && (
          <View className='bg-rose gap-1 rounded-2xl p-3.5'>
            {attempt && (
              <Text variant='label'>
                {money(attempt.request.amount)} by {shownMethodLabel} for
                invoice #{data.invoiceNumber}
              </Text>
            )}
            <Text accessibilityLiveRegion='polite' className='text-destructive'>
              {problem}
            </Text>
          </View>
        )}
        {data && (
          <>
            <View className='items-center gap-1'>
              <Text
                variant='label'
                textBreakStrategy='balanced'
                className={cn(
                  'text-center',
                  !data.customerId && 'text-muted-foreground',
                )}
              >
                {data.customerId ? name : 'Customer deleted'}
              </Text>
              {data.customerPaid > 0 ? (
                <Text className='text-center'>
                  {'Still due '}
                  <Text variant='label' className='text-orange'>
                    {money(data.dueAmount)}
                  </Text>
                  {' of\u00A0' + money(data.totalAmount)}
                </Text>
              ) : (
                <Text className='text-center'>
                  {'To pay '}
                  <Text variant='label'>{money(data.totalAmount)}</Text>
                </Text>
              )}
            </View>
            {due === 0 ? (
              <Card className='items-center gap-2 p-4'>
                <StatusChip status='Paid' className='self-center' />
                <Text>
                  This bill is fully paid. Nothing is left to collect.
                </Text>
              </Card>
            ) : (
              <>
                <View
                  onLayout={(event) => {
                    setFieldWidth(event.nativeEvent.layout.width);
                    amountY.current = event.nativeEvent.layout.y;
                  }}
                  className='items-center gap-2'
                >
                  <Text variant='label' className='text-body text-[15px]'>
                    Received now
                  </Text>
                  <View
                    className={cn(
                      'flex-row items-center gap-2 border-b-2 px-3',
                      fieldError ? 'border-red' : 'border-foreground',
                    )}
                  >
                    <Text variant='title' className='text-muted-foreground'>
                      ₹
                    </Text>
                    <Input
                      accessibilityLabel='Received now'
                      testID='input-received-now'
                      editable={!attempt}
                      value={shownAmount}
                      onChangeText={(value) => {
                        const next = amountTyped(value, due);
                        if (next === null) return;
                        setAmount(next);
                        setProblem(undefined);
                      }}
                      onFocus={() => {
                        amountFocused.current = true;
                      }}
                      keyboardType='decimal-pad'
                      selectTextOnFocus
                      style={{
                        fontSize: amountSize,
                        lineHeight: Math.round(amountSize * 1.33),
                      }}
                      // A payment waiting for Try again is read-only, not wrong, so it keeps full colour.
                      className='font-display h-auto min-h-0 w-auto min-w-12 rounded-none border-0 bg-transparent p-0 text-left opacity-100'
                    />
                  </View>
                  {fieldError && (
                    <Text className='text-red text-center'>{fieldError}</Text>
                  )}
                  <Button
                    variant='secondary'
                    size='sm'
                    className='min-h-12'
                    disabled={!!attempt}
                    onPress={() => {
                      setAmount(rupeesText(due));
                      setProblem(undefined);
                    }}
                  >
                    <Text>{'Full ' + money(due / 100)}</Text>
                  </Button>
                </View>
                <View
                  onLayout={(event) => {
                    const { y, height } = event.nativeEvent.layout;
                    methodsBottom.current = y + height;
                  }}
                  className='gap-3'
                >
                  <Text variant='label' className='text-[15px]'>
                    How did they pay?
                  </Text>
                  <ToggleGroup
                    type='single'
                    variant='outline'
                    value={shownMethod}
                    disabled={!!attempt}
                    onValueChange={(value) => {
                      // Tapping the chosen method again sends no value; the choice stays, with no tick.
                      const chosen = methods.find(
                        (option) => option.method === value,
                      );
                      if (!chosen || chosen.method === method) return;
                      setMethod(chosen.method);
                      showResult();
                      void Haptics.selectionAsync();
                    }}
                    className='gap-2'
                  >
                    {methods.map(({ method: value, label, icon }) => (
                      <ToggleGroupItem
                        key={value}
                        value={value}
                        accessibilityLabel={label}
                        className={cn(
                          'border-input flex-1 flex-col gap-1.5 rounded-[14px] border px-1 py-2.5 active:scale-[0.96]',
                          value === shownMethod && 'border-foreground',
                        )}
                      >
                        <ToggleGroupIcon as={icon} className='size-[22px]' />
                        <Text
                          numberOfLines={1}
                          className='font-label text-base'
                        >
                          {label}
                        </Text>
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </View>
                {valid && (
                  <View
                    className={cn(
                      'gap-1.5 rounded-[18px] border p-4',
                      result === 'Paid'
                        ? 'bg-mint border-green/25'
                        : 'bg-peach border-orange/25',
                    )}
                  >
                    <View className='flex-row flex-wrap items-center justify-between gap-2'>
                      <Text variant='label'>
                        {result === 'Paid'
                          ? 'This invoice will be'
                          : 'Due after this payment'}
                      </Text>
                      {/* The card is the chip's own tint, so the chip takes the card colour to stand out. */}
                      <StatusChip
                        status={result}
                        className={cn(
                          'ml-auto',
                          result !== 'Paid' &&
                            'bg-card border-orange/25 border',
                        )}
                      />
                    </View>
                    {result !== 'Paid' && (
                      // The one figure that may shrink, and only as the last step, so it stays whole.
                      <Text
                        variant='title'
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        className='text-orange'
                      >
                        {money(left / 100)}
                      </Text>
                    )}
                    <Text>{owesText(data)}</Text>
                  </View>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>
      {data && due > 0 && (
        <BottomBar>
          <Button
            busy={payment.isLoading}
            disabled={!attempt && !valid}
            onPress={save}
          >
            <Text>
              {attempt && !payment.isLoading ? 'Try again' : 'Save payment'}
            </Text>
          </Button>
          {/* At large text the methods need the room; the hint also says nothing while a save failed. */}
          {!problem && !isLargeText && (
            <Text
              variant='hint'
              textBreakStrategy='balanced'
              className='text-center text-[13px]'
            >
              The invoice updates. Send it again so they get the new{'\u00A0'}
              copy.
            </Text>
          )}
        </BottomBar>
      )}
    </SafeAreaView>
  );
}
