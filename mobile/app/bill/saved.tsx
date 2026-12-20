import { Fragment } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import { useDispatch } from 'react-redux';
import Check from 'lucide-react-native/icons/check';
import Banknote from 'lucide-react-native/icons/banknote';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Printer from 'lucide-react-native/icons/printer';
import Share2 from 'lucide-react-native/icons/share-2';
import Box from 'lucide-react-native/icons/box';
import Plus from 'lucide-react-native/icons/plus';
import { api } from '@/data/api';
import { money } from '@/format';
import { Button } from '@/ui/controls';
import { ErrorCard, SkeletonRows } from '@/ui/feedback';
import { color, motion, ui } from '@/ui/theme';
import { retryPrice, useAfterSave } from '@/bill/after-save';
import { customerTitle } from '@/bill/draft';
import { countText, formatPhone, StatusChip } from '@/bill/parts';
import { useSendInvoice } from '@/bill/send';

function StockCard({ invoiceId }: { invoiceId: string }) {
  const after = useAfterSave(invoiceId);
  const dispatch = useDispatch();
  if (!after || (after.stock.length === 0 && after.prices.length === 0))
    return null;
  return (
    <View
      style={[ui.card, { padding: 16, gap: 8, backgroundColor: color.tile }]}
    >
      <View style={[ui.row, { gap: 8 }]}>
        <Box size={18} color={color.ink} />
        <Text style={ui.label}>Stock updated</Text>
      </View>
      {after.stock.map((change) => (
        <View key={change.itemId} style={ui.spread}>
          <Text style={[ui.body, { flex: 1 }]} numberOfLines={1}>
            {change.name}
          </Text>
          <Text style={[ui.body, { fontVariant: ['tabular-nums'] }]}>
            {change.after === undefined
              ? countText(-change.sold)
              : `${countText(change.after + change.sold)} → ${countText(
                  change.after
                )}`}
          </Text>
        </View>
      ))}
      {after.stockError && (
        <Text style={[ui.hint, { color: color.red }]}>{after.stockError}</Text>
      )}
      {after.prices.map((change) => (
        <Fragment key={'price' + change.itemId}>
          <View style={ui.spread}>
            <Text style={[ui.body, { flex: 1 }]} numberOfLines={1}>
              {change.name} price
            </Text>
            <Text style={ui.body}>
              {change.state === 'saving'
                ? 'Saving…'
                : `${money(change.from / 100)} → ${money(change.to / 100)}`}
            </Text>
          </View>
          {typeof change.state === 'object' && (
            <View style={[ui.row, { alignItems: 'flex-start' }]}>
              <Text style={[ui.hint, { color: color.red, flex: 1 }]}>
                The usual price did not change. {change.state.error}
              </Text>
              <Text
                accessibilityRole='button'
                style={[ui.link, { paddingVertical: 4 }]}
                onPress={() =>
                  void retryPrice(dispatch, invoiceId, change.itemId)
                }
              >
                Try again
              </Text>
            </View>
          )}
        </Fragment>
      ))}
    </View>
  );
}

export default function BillSaved() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const invoice = api.useInvoiceQuery(id);
  const data = invoice.currentData;
  const send = useSendInvoice(data);
  const customer = data?.customerId;
  const phone = customer?.contactDetails?.phone;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={ui.screen}>
      <ScrollView contentContainerStyle={[ui.content, { flexGrow: 1 }]}>
        <Button
          variant='secondary'
          label='Done'
          onPress={() => router.back()}
          style={{ alignSelf: 'flex-end', minHeight: 44 }}
        />
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Animated.View
            entering={ZoomIn.duration(motion.check)}
            style={{
              width: 76,
              height: 76,
              borderRadius: 38,
              backgroundColor: color.mint,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Check size={36} color={color.green} strokeWidth={2.5} />
          </Animated.View>
          {data ? (
            <>
              <Text
                style={[ui.title, { textAlign: 'center' }]}
                adjustsFontSizeToFit
                numberOfLines={1}
              >
                Invoice #{data.invoiceNumber} is ready
              </Text>
              <Text style={ui.body}>
                {customer ? customerTitle(customer) : 'Customer'} ·{' '}
                {money(data.totalAmount)}
              </Text>
              <StatusChip status={data.status} />
            </>
          ) : (
            <Text style={ui.title}>Invoice is ready</Text>
          )}
        </View>
        {invoice.error && (
          <ErrorCard error={invoice.error} retry={invoice.refetch} />
        )}
        {!data && !invoice.error && <SkeletonRows count={2} />}
        {data && data.status !== 'Paid' && (
          <View
            style={[
              ui.card,
              { padding: 16, gap: 14, borderWidth: 2, borderColor: color.ink },
            ]}
          >
            <View style={{ gap: 4 }}>
              <Text style={ui.label}>Getting paid now?</Text>
              <Text style={ui.hint}>
                Optional. Take it before you send, so the invoice shows the
                payment.
              </Text>
            </View>
            <Button
              icon={Banknote}
              label='Take payment'
              onPress={() => router.push(`/bills/${id}/pay`)}
            />
          </View>
        )}
        {data && (
          <View style={{ gap: 8 }}>
            <Button
              icon={MessageCircle}
              label='Send on WhatsApp'
              busy={send.busy === 'whatsapp'}
              onPress={() => send.run('whatsapp')}
              style={{ backgroundColor: color.whatsapp }}
            />
            <Text style={[ui.hint, { textAlign: 'center' }]}>
              {phone
                ? 'Sends the invoice PDF to ' + formatPhone(phone)
                : 'This customer has no phone number. WhatsApp asks who to send to.'}
            </Text>
            <View style={[ui.row, { gap: 8 }]}>
              <Button
                variant='secondary'
                icon={Printer}
                label='Print'
                busy={send.busy === 'print'}
                onPress={() => send.run('print')}
                style={{ flex: 1 }}
              />
              <Button
                variant='secondary'
                icon={Share2}
                label='Other apps'
                busy={send.busy === 'share'}
                onPress={() => send.run('share')}
                style={{ flex: 1 }}
              />
            </View>
            {send.error && (
              <ErrorCard
                error={send.error}
                retry={() => send.run(send.error!.action)}
              />
            )}
          </View>
        )}
        <StockCard invoiceId={id} />
        <Button
          variant='secondary'
          icon={Plus}
          label='Start next bill'
          onPress={() => router.replace('/bill/new')}
          style={{ marginTop: 'auto' }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
