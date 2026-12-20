import { useEffect, useState } from 'react';
import {
  Keyboard,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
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
import type { InvoiceStatus, PaymentMethod } from '@/data/types';
import { money, toPaise } from '@/format';
import { Button, IconButton } from '@/ui/controls';
import { ErrorCard, SkeletonRows, useSnackbar } from '@/ui/feedback';
import { color, font, ui } from '@/ui/theme';
import { customerTitle } from '@/bill/draft';
import { BottomBar, StatusChip } from '@/bill/parts';
import { paymentKey, paymentSaved } from '@/bill/payment';
import { parseRupees } from '@/bill/sheets';

const methods: { method: PaymentMethod; label: string; icon: LucideIcon }[] = [
  { method: 'Cash', label: 'Cash', icon: Banknote },
  { method: 'UPI', label: 'UPI', icon: Smartphone },
  { method: 'Card', label: 'Card', icon: CreditCard },
  { method: 'Bank Transfer', label: 'Bank', icon: Landmark },
];

function rupeesText(paise: number) {
  return paise % 100 ? (paise / 100).toFixed(2) : String(paise / 100);
}

export default function TakePayment() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const invoice = api.useInvoiceQuery(id);
  const data = invoice.currentData;
  const customerId = data?.customerId?._id;
  const customer = api.useCustomerQuery(customerId ?? '', {
    skip: !customerId,
  });
  const unpaid = api.useUnpaidInvoicesQuery(customerId ?? '', {
    skip: !customerId,
  });
  const [pay, payment] = api.useAddPaymentMutation();
  const notify = useSnackbar();
  const [amount, setAmount] = useState<string>();
  const [method, setMethod] = useState<PaymentMethod>('Cash');
  const [problem, setProblem] = useState<string>();

  const due = data ? toPaise(data.dueAmount) : 0;
  useEffect(() => {
    if (data && amount === undefined)
      setAmount(rupeesText(toPaise(data.dueAmount)));
  }, [data, amount]);

  const paise = parseRupees(amount ?? '');
  const valid = paise !== null && paise > 0 && paise <= due;
  const left = valid ? due - paise : due;
  const result: InvoiceStatus = left === 0 ? 'Paid' : 'Partially Paid';
  const owed = customer.currentData
    ? toPaise(customer.currentData.stats.dueAmount)
    : null;
  const others = unpaid.currentData?.invoices.filter(
    (bill) => bill.id !== id && bill.dueAmount > 0
  ).length;
  const name = data?.customerId
    ? customerTitle(data.customerId)
    : 'The customer';

  async function save() {
    Keyboard.dismiss();
    if (!data || payment.isLoading) return;
    if (!valid) {
      setProblem(
        paise === null || paise <= 0
          ? 'Enter the amount received, above ₹0.'
          : `The amount is more than the ${money(due / 100)} still due.`
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    setProblem(undefined);
    const outcome = await pay({
      id,
      amount: paise / 100,
      paymentMethod: method,
      clientRequestId: paymentKey(id),
    });
    if (outcome.error) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    paymentSaved(id);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    notify({
      message: outcome.data.dueAmount
        ? `Payment saved. ${money(
            outcome.data.dueAmount
          )} is still due on this bill.`
        : 'Payment saved. This bill is paid.',
    });
    router.back();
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
        keyboardShouldPersistTaps='handled'
        contentContainerStyle={ui.content}
      >
        {invoice.error && (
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
                <Text style={ui.body}>
                  Still due{' '}
                  <Text style={[ui.label, { color: color.orange }]}>
                    {money(data.dueAmount)}
                  </Text>{' '}
                  of {money(data.totalAmount)}
                </Text>
              ) : (
                <Text style={ui.body}>
                  To pay <Text style={ui.label}>{money(data.totalAmount)}</Text>
                </Text>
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
                      accessibilityLabel='Amount received'
                      value={amount}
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
                    onPress={() => setAmount(rupeesText(due))}
                    style={{ minHeight: 44 }}
                  />
                  {problem && (
                    <Text
                      style={[
                        ui.body,
                        { color: color.red, textAlign: 'center' },
                      ]}
                    >
                      {problem}
                    </Text>
                  )}
                </View>
                <Text style={[ui.label, { fontSize: 15 }]}>
                  How did they pay?
                </Text>
                <View style={[ui.row, { gap: 8 }]}>
                  {methods.map(({ method: value, label, icon: Icon }) => {
                    const chosen = value === method;
                    return (
                      <Pressable
                        key={value}
                        accessibilityRole='radio'
                        accessibilityState={{ checked: chosen }}
                        accessibilityLabel={label}
                        onPress={() => {
                          setMethod(value);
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
                    <Text style={ui.label}>
                      {result === 'Paid'
                        ? 'This invoice will be'
                        : 'Still due on this invoice'}
                    </Text>
                    <StatusChip status={result} />
                  </View>
                  {result !== 'Paid' && (
                    <Text style={[ui.title, { color: color.orange }]}>
                      {money(left / 100)}
                    </Text>
                  )}
                  <Text style={ui.body}>
                    {owed === null
                      ? customer.error
                        ? 'Could not load what ' +
                          name +
                          ' owes: ' +
                          customer.error.message
                        : 'Loading what ' + name + ' owes…'
                      : result === 'Paid' && owed - (valid ? paise : 0) > 0
                      ? `${name} will still owe ${money(
                          (owed - paise!) / 100
                        )}${
                          others
                            ? ` on ${others} older ${
                                others === 1 ? 'bill' : 'bills'
                              }`
                            : ''
                        }.`
                      : owed - (valid ? paise! : 0) > 0
                      ? `${name} will owe ${money(
                          (owed - (valid ? paise! : 0)) / 100
                        )} in total.`
                      : `${name} will owe nothing.`}
                  </Text>
                </View>
                {payment.error && (
                  <ErrorCard error={payment.error} retry={save} />
                )}
              </>
            )}
          </>
        )}
      </ScrollView>
      {data && due > 0 && (
        <BottomBar>
          <Button
            label='Save payment'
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
