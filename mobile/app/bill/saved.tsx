import { Fragment } from 'react';
import { ScrollView, View } from 'react-native';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { ErrorCard, SkeletonRows } from '@/ui/feedback';
import { motion } from '@/ui/motion';
import { SafeAreaView } from '@/ui/tab-screen';
import { retryPrice, useAfterSave } from '@/bill/after-save';
import { customerTitle } from '@/bill/draft';
import { countText, formatPhone, StatusChip, WrapPair } from '@/bill/parts';
import { useSendInvoice } from '@/bill/send';
import { WhatsAppChoiceDialog } from '@/whatsapp/choice-dialog';

function StockCard({ invoiceId }: { invoiceId: string }) {
  const after = useAfterSave(invoiceId);
  const dispatch = useDispatch();
  if (!after || (after.stock.length === 0 && after.prices.length === 0))
    return null;
  return (
    <Card className='bg-muted gap-2 p-4'>
      <View className='flex-row items-center gap-2'>
        <Icon as={Box} size={18} />
        <Text variant='label'>Stock updated</Text>
      </View>
      {after.stock.map((change) => (
        <View
          key={change.itemId}
          className='flex-row items-center justify-between gap-2'
        >
          <Text className='flex-1' numberOfLines={2}>
            {change.name}
          </Text>
          <Text className='shrink-0 tabular-nums'>
            {change.after === undefined
              ? countText(-change.sold)
              : `${countText(change.after + change.sold)} → ${countText(
                  change.after
                )}`}
          </Text>
        </View>
      ))}
      {after.stockError && (
        <Text variant='hint' className='text-red'>
          {after.stockError}
        </Text>
      )}
      {after.prices.map((change) => (
        <Fragment key={'price' + change.itemId}>
          <View className='flex-row items-center justify-between gap-2'>
            <Text className='flex-1' numberOfLines={2}>
              {change.name} price
            </Text>
            <Text className='shrink-0'>
              {change.state === 'saving'
                ? 'Saving…'
                : `${money(change.from / 100)} → ${money(change.to / 100)}`}
            </Text>
          </View>
          {typeof change.state === 'object' && (
            <View className='flex-row items-start gap-3'>
              <Text variant='hint' className='text-red flex-1'>
                The usual price did not change. {change.state.error}
              </Text>
              <Text
                accessibilityRole='button'
                variant='link'
                className='py-1'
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
    </Card>
  );
}

export default function BillSaved() {
  const { id, number } = useLocalSearchParams<{
    id: string;
    number?: string;
  }>();
  const invoice = api.useInvoiceQuery(id);
  const data = invoice.currentData;
  const send = useSendInvoice(data);
  const customer = data?.customerId;
  const phone = customer?.contactDetails?.phone;

  return (
    <SafeAreaView edges={['top', 'bottom']} className='bg-background flex-1'>
      <View className='items-end px-5 pt-2'>
        <Button
          variant='secondary'
          size='sm'
          className='min-h-12'
          // Opened from a link, the screen has nothing under it to go back to.
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace('/')
          }
        >
          <Text>Done</Text>
        </Button>
      </View>
      <ScrollView contentContainerClassName='grow gap-4 p-5 pt-2'>
        <View className='items-center gap-2'>
          <Animated.View
            entering={ZoomIn.duration(motion.check)}
            className='bg-mint size-[76px] items-center justify-center rounded-full'
          >
            <Icon
              as={Check}
              size={36}
              strokeWidth={2.5}
              className='text-green'
            />
          </Animated.View>
          {data ? (
            <>
              <Text variant='title' className='text-center'>
                Invoice #{data.invoiceNumber} is ready
              </Text>
              <WrapPair
                centered
                first={
                  <Text className='text-center'>
                    {customer ? customerTitle(customer) : 'Customer'}
                  </Text>
                }
                second={<Text>{money(data.totalAmount)}</Text>}
              />
              {data.status === 'Unpaid' ? (
                <Badge variant='destructive' className='self-center'>
                  <Text>Not paid yet</Text>
                </Badge>
              ) : (
                <StatusChip status={data.status} className='self-center' />
              )}
            </>
          ) : (
            <Text variant='title' className='text-center'>
              {number ? `Invoice #${number} is ready` : 'Invoice is ready'}
            </Text>
          )}
        </View>
        {invoice.error && (
          <ErrorCard error={invoice.error} retry={invoice.refetch} />
        )}
        {!data && !invoice.error && <SkeletonRows count={2} />}
        {data && data.status !== 'Paid' && (
          <Card className='border-foreground gap-3.5 border-2 p-4'>
            <View className='gap-1'>
              <Text variant='label'>Getting paid now?</Text>
              <Text variant='hint' textBreakStrategy='balanced'>
                {'Optional. Take it before you send, so the invoice shows\u00a0the\u00a0payment.'}
              </Text>
            </View>
            <Button onPress={() => router.push(`/bills/${id}/pay`)}>
              <Icon as={Banknote} size={22} />
              <Text>Take payment</Text>
            </Button>
          </Card>
        )}
        {data && (
          <View className='gap-2'>
            <Button
              className='bg-whatsapp'
              busy={send.busy === 'whatsapp'}
              onPress={() => send.run('whatsapp')}
            >
              <Icon
                as={MessageCircle}
                size={22}
                className='text-whatsapp-foreground'
              />
              <Text className='text-whatsapp-foreground'>Send on WhatsApp</Text>
            </Button>
            <Text variant='hint' className='text-center'>
              {phone
                ? 'Sends the invoice PDF to ' +
                  formatPhone(phone).replace(/ /g, '\u00a0')
                : 'This customer has no phone number. WhatsApp asks who to send to.'}
            </Text>
            <View className='flex-row flex-wrap gap-2'>
              <Button
                variant='secondary'
                className='grow'
                busy={send.busy === 'print'}
                onPress={() => send.run('print')}
              >
                <Icon as={Printer} size={22} />
                <Text>Print</Text>
              </Button>
              <Button
                variant='secondary'
                className='grow'
                busy={send.busy === 'share'}
                onPress={() => send.run('share')}
              >
                <Icon as={Share2} size={22} />
                <Text>Other apps</Text>
              </Button>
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
      </ScrollView>
      <View className='border-border bg-background border-t px-5 pb-3 pt-3'>
        <Button
          variant='secondary'
          onPress={() => router.replace('/bill/new')}
        >
          <Icon as={Plus} size={22} />
          <Text>Start next bill</Text>
        </Button>
      </View>
      <WhatsAppChoiceDialog {...send.whatsAppChoice} />
    </SafeAreaView>
  );
}
