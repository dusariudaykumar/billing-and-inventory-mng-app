import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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
import { Button, IconButton } from '@/ui/controls';
import { ErrorCard, SkeletonRows, useSnackbar } from '@/ui/feedback';
import { color, font, ui } from '@/ui/theme';
import { customerTitle, newKey } from '@/bill/draft';
import { BottomBar, StatusChip } from '@/bill/parts';
import { parseRupees, rupeesText } from '@/bill/sheets';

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
  const notify = useSnackbar();
  const [amount, setAmount] = useState<string>();
  const [method, setMethod] = useState<PaymentMethod>('Cash');
  const [problem, setProblem] = useState<string>();
  const sending = useRef(false);
  const scroll = useRef<ScrollViewInstance>(null);
  // The result sits below the methods on short phones; bring it into view once the choice is made.
  const showResult = () =>
    requestAnimationFrame(() => scroll.current?.scrollToEnd());

  const due = data ? toPaise(data.dueAmount) : 0;
  useEffect(() => {
    if (data && amount === undefined)
      setAmount(rupeesText(toPaise(data.dueAmount)));
  }, [data, amount]);

  const paise = attempt
    ? toPaise(attempt.request.amount)
    : parseRupees(amount ?? '');
  const tooMuch = !attempt && paise !== null && paise > due;
  const valid = paise !== null && paise > 0 && !tooMuch;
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
        ? `Could not load what ${name} owes: ${error.message}`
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
      setProblem(
        tooMuch
          ? `That is more than the ${money(due / 100)} due.`
          : 'Enter the amount received, above ₹0.'
      );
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
      const message = outcome.error.message ?? 'The request failed.';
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
    notify({
      message: outcome.data.dueAmount
        ? 'Payment saved.'
        : 'Payment saved. This bill is paid.',
    });
    if (from === 'home') router.dismissTo('/');
    else router.back();
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={ui.screen}>
      <View style={[ui.spread, { paddingHorizontal: 20, paddingTop: 8 }]}>
        <IconButton
          label='Back'
          icon={ArrowLeft}
          onPress={() => router.back()}
        />
        <Text style={[ui.label, { fontSize: 18 }]}>Take payment</Text>
        <View style={{ width: 46 }} />
      </View>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps='handled'
        contentContainerStyle={ui.content}
      >
        {invoice.error && !data && (
          <ErrorCard error={invoice.error} retry={invoice.refetch} />
        )}
        {!data && !invoice.error && <SkeletonRows count={3} />}
        {data && (
          <>
            <View style={{ alignItems: 'center', gap: 4 }}>
              <Text style={[ui.body, { color: color.subtle }]}>
                Invoice #{data.invoiceNumber} · {name}
              </Text>
              {data.customerPaid > 0 ? (
                <View style={[ui.row, { gap: 6 }]}>
                  <Text style={ui.body}>Still due</Text>
                  <Text style={[ui.label, { color: color.orange }]}>
                    {money(data.dueAmount)}
                  </Text>
                  <Text style={ui.body}>of {money(data.totalAmount)}</Text>
                </View>
              ) : (
                <View style={[ui.row, { gap: 6 }]}>
                  <Text style={ui.body}>To pay</Text>
                  <Text style={ui.label}>{money(data.totalAmount)}</Text>
                </View>
              )}
            </View>
            {due === 0 ? (
              <View
                style={[ui.card, { padding: 16, gap: 8, alignItems: 'center' }]}
              >
                <StatusChip status='Paid' />
                <Text style={ui.body}>
                  This bill is fully paid. Nothing is left to collect.
                </Text>
              </View>
            ) : (
              <>
                <View style={{ alignItems: 'center', gap: 10 }}>
                  <Text style={[ui.label, { color: color.text, fontSize: 15 }]}>
                    Received now
                  </Text>
                  <View
                    style={[
                      ui.row,
                      {
                        borderBottomWidth: 2,
                        borderBottomColor: problem ? color.red : color.ink,
                        paddingHorizontal: 12,
                        gap: 8,
                      },
                    ]}
                  >
                    <Text
                      style={[ui.title, { color: color.subtle, fontSize: 30 }]}
                    >
                      ₹
                    </Text>
                    <TextInput
                      accessibilityLabel='Received now'
                      testID='input-received-now'
                      editable={!attempt}
                      value={attempt ? rupeesText(paise!) : amount}
                      onChangeText={(value) => {
                        setAmount(value);
                        setProblem(undefined);
                      }}
                      keyboardType='decimal-pad'
                      selectTextOnFocus
                      selectionColor={color.yellow}
                      style={{
                        fontFamily: font.display,
                        fontSize: 48,
                        color: color.ink,
                        minWidth: 140,
                        textAlign: 'center',
                        padding: 0,
                      }}
                    />
                  </View>
                  <Button
                    variant='secondary'
                    label={'Full ' + money(due / 100)}
                    disabled={!!attempt}
                    onPress={() => {
                      setAmount(rupeesText(due));
                      setProblem(undefined);
                    }}
                    style={{ minHeight: 44 }}
                  />
                  {(problem ??
                    (tooMuch
                      ? `That is more than the ${money(due / 100)} due.`
                      : null)) && (
                    <Text
                      style={[
                        ui.body,
                        { color: color.red, textAlign: 'center' },
                      ]}
                    >
                      {problem ??
                        `That is more than the ${money(due / 100)} due.`}
                    </Text>
                  )}
                </View>
                <Text style={[ui.label, { fontSize: 15 }]}>
                  How did they pay?
                </Text>
                <View style={[ui.row, { gap: 8 }]}>
                  {methods.map(({ method: value, label, icon: Icon }) => {
                    const chosen =
                      value === (attempt?.request.paymentMethod ?? method);
                    return (
                      <Pressable
                        key={value}
                        accessibilityRole='radio'
                        accessibilityState={{
                          checked: chosen,
                          disabled: !!attempt,
                        }}
                        disabled={!!attempt}
                        accessibilityLabel={label}
                        onPress={() => {
                          setMethod(value);
                          showResult();
                          void Haptics.selectionAsync();
                        }}
                        style={({ pressed }) => [
                          ui.card,
                          {
                            flex: 1,
                            alignItems: 'center',
                            gap: 6,
                            paddingVertical: 14,
                            borderRadius: 14,
                            backgroundColor: chosen ? color.ink : color.white,
                            borderColor: chosen ? color.ink : color.border,
                            transform: [{ scale: pressed ? 0.96 : 1 }],
                          },
                        ]}
                      >
                        <Icon
                          size={22}
                          color={chosen ? color.white : color.ink}
                        />
                        <Text
                          style={[
                            ui.label,
                            { color: chosen ? color.white : color.ink },
                          ]}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View
                  style={{
                    padding: 16,
                    gap: 6,
                    borderRadius: 18,
                    borderWidth: 1,
                    backgroundColor:
                      result === 'Paid' ? color.mint : color.peach,
                    borderColor: result === 'Paid' ? '#B7DFC3' : '#F6CDB3',
                  }}
                >
                  <View style={ui.spread}>
                    <Text style={ui.label}>This invoice will be</Text>
                    <StatusChip status={result} />
                  </View>
                  {result !== 'Paid' && (
                    <Text style={[ui.title, { color: color.orange }]}>
                      {money(left / 100)} still due
                    </Text>
                  )}
                  <Text style={ui.body}>{owesText()}</Text>
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>
      {data && due > 0 && (
        <BottomBar>
          <Button
            label={attempt && !payment.isLoading ? 'Try again' : 'Save payment'}
            busy={payment.isLoading}
            onPress={save}
          />
          <Text style={[ui.hint, { textAlign: 'center', fontSize: 13 }]}>
            The invoice updates. Send it again so they get the new copy.
          </Text>
        </BottomBar>
      )}
    </SafeAreaView>
  );
}
