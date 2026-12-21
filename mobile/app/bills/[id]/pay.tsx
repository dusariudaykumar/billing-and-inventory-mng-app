import { useRef, useState } from 'react';
import {
  Keyboard,
  PixelRatio,
  ScrollView,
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
import { SafeAreaView } from '@/ui/tab-screen';
import { customerTitle, newKey } from '@/bill/draft';
import { BottomBar, StatusChip } from '@/bill/parts';
import { groupIndian, readPaise, rupeesText } from '@/numbers';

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
  shown: {
    invoice: Invoice;
    owed: number | null;
    otherBills: number | undefined;
  };
};

// No reply, or the server's deadline answered first: the payment may already be saved.
function isResultUnknown(status: unknown) {
  return (
    status === 'FETCH_ERROR' || status === 'TIMEOUT_ERROR' || status === 503
  );
}

const largestAmountSize = 48;
const smallestAmountSize = 24;

// The amount is the one figure here that may shrink, so a crore amount stays on one line.
function fitAmountSize(width: number, characters: number) {
  if (!width) return largestAmountSize;
  const scale = PixelRatio.getFontScale();
  // 72 is the ₹ sign, the gap and the padding; a digit is about 0.62 em wide.
  const size = (width - 72 * scale) / (Math.max(characters, 4) * 0.62 * scale);
  return Math.max(
    smallestAmountSize,
    Math.min(largestAmountSize, Math.floor(size))
  );
}

export default function TakePayment() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const [openedAt] = useState(Date.now);
  // Load fresh each time the sheet opens, so the due includes a payment whose reply was lost.
  const fresh = { refetchOnMountOrArgChange: true } as const;
  const invoice = api.useInvoiceQuery(id, fresh);
  const loaded = (invoice.fulfilledTimeStamp ?? 0) >= openedAt;
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const data =
    attempt?.shown.invoice ?? (loaded ? invoice.currentData : undefined);
  const customerId = data?.customerId?._id;
  const customer = api.useCustomerQuery(customerId ?? '', {
    skip: !customerId,
    ...fresh,
  });
  const unpaid = api.useUnpaidInvoicesQuery(customerId ?? '', {
    skip: !customerId,
    ...fresh,
  });
  const [pay, payment] = api.useAddPaymentMutation();
  const [amount, setAmount] = useState<string>();
  const [method, setMethod] = useState<PaymentMethod>('Cash');
  const [problem, setProblem] = useState<string>();
  const [fieldWidth, setFieldWidth] = useState(0);
  const sending = useRef(false);
  const scroll = useRef<ScrollViewInstance>(null);
  // The result sits below the methods on short phones; bring it into view once the choice is made.
  const showResult = () =>
    requestAnimationFrame(() => scroll.current?.scrollToEnd());

  const due = data ? toPaise(data.dueAmount) : 0;
  if (data && amount === undefined) setAmount(rupeesText(due));

  const typed = readPaise(amount ?? '', { aboveZero: true });
  const paise = attempt ? toPaise(attempt.request.amount) : typed.value;
  const tooMuch = !attempt && paise !== undefined && paise > due;
  const valid = paise !== undefined && !tooMuch;
  const left = valid ? Math.max(due - paise, 0) : due;
  const result: InvoiceStatus = left === 0 ? 'Paid' : 'Partially Paid';
  const owed = attempt
    ? attempt.shown.owed
    : customer.currentData
      ? toPaise(customer.currentData.stats.dueAmount)
      : null;
  const otherBills = attempt
    ? attempt.shown.otherBills
    : unpaid.currentData?.invoices.filter(
        (bill) => bill.id !== id && bill.dueAmount > 0
      ).length;
  const name = data?.customerId
    ? customerTitle(data.customerId)
    : 'The customer';

  function owesText() {
    if (owed === null || otherBills === undefined) {
      const error = customer.error ?? unpaid.error;
      return error
        ? `Could not load what ${name} owes. ${error.message}`
        : `Loading what ${name} owes…`;
    }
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
    if (!valid) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    setProblem(undefined);
    // One key belongs to one sent amount and method; kept only while its result is unknown.
    const next = {
      request: {
        amount: paise / 100,
        paymentMethod: method,
        clientRequestId: newKey(),
      },
      shown: { invoice: data, owed, otherBills },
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
      const message =
        outcome.error.message ?? 'The payment was not saved. Try again.';
      if (isResultUnknown(status)) {
        setProblem(
          `${message} The payment may already be saved. Try again saves it once, never twice.`
        );
      } else {
        setAttempt(null);
        setProblem(message);
      }
      return;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    toast(
      outcome.data.dueAmount
        ? 'Payment saved.'
        : 'Payment saved. This bill is paid.'
    );
    if (from === 'home') router.dismissTo('/');
    else router.back();
  }

  const shownMethod = attempt?.request.paymentMethod ?? method;
  const shownAmount = groupIndian(
    attempt ? rupeesText(paise!) : (amount ?? '')
  );
  const amountSize = fitAmountSize(fieldWidth, shownAmount.length);
  const warning =
    problem ??
    (attempt
      ? null
      : tooMuch
        ? `That is more than the ${money(due / 100)} due.`
        : (typed.error ?? null));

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
        <Text variant='label' className='text-lg'>
          Take payment
        </Text>
        <View className='w-[46px]' />
      </View>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps='handled'
        contentContainerClassName='gap-4 p-5'
      >
        {invoice.error && !data && (
          <ErrorCard error={invoice.error} retry={invoice.refetch} />
        )}
        {!data && !invoice.error && <SkeletonRows count={3} />}
        {data && (
          <>
            <View className='items-center gap-1'>
              <Text numberOfLines={1} className='text-muted-foreground'>
                Invoice #{data.invoiceNumber} · {name}
              </Text>
              {data.customerPaid > 0 ? (
                <Text className='text-center'>
                  {'Still due '}
                  <Text variant='label' className='text-orange'>
                    {money(data.dueAmount)}
                  </Text>
                  {' of ' + money(data.totalAmount)}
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
                  onLayout={(event) =>
                    setFieldWidth(event.nativeEvent.layout.width)
                  }
                  className='items-center gap-2.5'
                >
                  <Text variant='label' className='text-body text-[15px]'>
                    Received now
                  </Text>
                  <View
                    className={cn(
                      'flex-row items-center gap-2 border-b-2 px-3',
                      warning ? 'border-red' : 'border-foreground'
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
                        setAmount(value.replace(/,/g, ''));
                        setProblem(undefined);
                      }}
                      keyboardType='decimal-pad'
                      selectTextOnFocus
                      style={{
                        fontSize: amountSize,
                        lineHeight: Math.round(amountSize * 1.33),
                      }}
                      className='font-display h-auto min-h-0 w-auto min-w-[140px] rounded-none border-0 bg-transparent p-0 text-center'
                    />
                  </View>
                  <Button
                    variant='secondary'
                    size='sm'
                    disabled={!!attempt}
                    onPress={() => {
                      setAmount(rupeesText(due));
                      setProblem(undefined);
                    }}
                  >
                    <Text>{'Full ' + money(due / 100)}</Text>
                  </Button>
                  {warning && (
                    <Text className='text-red text-center'>{warning}</Text>
                  )}
                </View>
                <Text variant='label' className='text-[15px]'>
                  How did they pay?
                </Text>
                <ToggleGroup
                  type='single'
                  variant='outline'
                  value={shownMethod}
                  disabled={!!attempt}
                  onValueChange={(value) => {
                    // Tapping the chosen method again sends no value; the choice stays.
                    const chosen = methods.find(
                      (option) => option.method === value
                    );
                    if (chosen) setMethod(chosen.method);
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
                        'border-input flex-1 flex-col gap-1.5 rounded-[14px] border py-3.5 active:scale-[0.96]',
                        value === shownMethod && 'border-foreground'
                      )}
                    >
                      <ToggleGroupIcon as={icon} className='size-[22px]' />
                      <Text className='font-label text-base'>{label}</Text>
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                {valid && (
                  <View
                    className={cn(
                      'gap-1.5 rounded-[18px] border p-4',
                      result === 'Paid'
                        ? 'bg-mint border-green/25'
                        : 'bg-peach border-orange/25'
                    )}
                  >
                    <View className='flex-row items-center justify-between gap-2'>
                      <Text variant='label'>This invoice will be</Text>
                      <StatusChip status={result} />
                    </View>
                    {result !== 'Paid' && (
                      <Text variant='title' className='text-orange'>
                        {money(left / 100)} still due
                      </Text>
                    )}
                    <Text>{owesText()}</Text>
                  </View>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>
      {data && due > 0 && (
        <BottomBar>
          <Button busy={payment.isLoading} onPress={save}>
            <Text>
              {attempt && !payment.isLoading ? 'Try again' : 'Save payment'}
            </Text>
          </Button>
          <Text variant='hint' className='text-center text-[13px]'>
            The invoice updates. Send it again so they get the new copy.
          </Text>
        </BottomBar>
      )}
    </SafeAreaView>
  );
}
