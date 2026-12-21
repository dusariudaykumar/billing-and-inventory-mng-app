import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import { useDispatch } from 'react-redux';
import Check from 'lucide-react-native/icons/check';
import Banknote from 'lucide-react-native/icons/banknote';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Printer from 'lucide-react-native/icons/printer';
import Share2 from 'lucide-react-native/icons/share-2';
import Plus from 'lucide-react-native/icons/plus';
import { api } from '@/data/api';
import { useReloadOnReturn } from '@/data/reload-on-return';
import { money } from '@/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { ErrorCard, SkeletonRows } from '@/ui/feedback';
import { motion } from '@/ui/motion';
import { SafeAreaView } from '@/ui/tab-screen';
import { retryPrice, useSavedPriceChanges, type PriceChange } from '@/bill/after-save';
import { customerTitle } from '@/bill/draft';
import { formatPhone, StatusChip } from '@/bill/parts';
import { useSendInvoice } from '@/bill/send';
import { WhatsAppChoiceDialog } from '@/whatsapp/choice-dialog';

function PriceError({
  invoiceId,
  change,
}: {
  invoiceId: string;
  change: PriceChange & { state: { error: string } };
}) {
  const dispatch = useDispatch();
  const message = `The usual price of ${change.name} did not change. ${change.state.error}`;
  const error = useMemo(() => ({ message }), [message]);
  return (
    <ErrorCard
      error={error}
      retry={() => void retryPrice(dispatch, invoiceId, change.itemId)}
    />
  );
}

function PriceErrors({ invoiceId }: { invoiceId: string }) {
  const prices = useSavedPriceChanges(invoiceId) ?? [];
  return prices.map(
    (change) =>
      typeof change.state === 'object' && (
        <PriceError
          key={change.itemId}
          invoiceId={invoiceId}
          change={{ ...change, state: change.state }}
        />
      )
  );
}

export default function BillSaved() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // The bill is already in the cache from the create reply.
  const invoice = api.useInvoiceQuery(id, { refetchOnMountOrArgChange: false });
  useReloadOnReturn(invoice.refetch);
  const data = invoice.currentData;
  const send = useSendInvoice(data);
  const customer = data?.customerId;
  const phone = customer?.contactDetails?.phone;

  return (
    <SafeAreaView edges={['top', 'bottom']} className='bg-background flex-1'>
      <ScrollView contentContainerClassName='grow gap-4 p-5'>
        <Button
          variant='secondary'
          size='sm'
          className='self-end'
          onPress={() => router.back()}
        >
          <Text>Done</Text>
        </Button>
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
              <View className='max-w-full flex-row items-center gap-1'>
                <Text numberOfLines={1} className='shrink'>
                  {customer ? customerTitle(customer) : 'Customer'}
                </Text>
                <Text className='shrink-0'>· {money(data.totalAmount)}</Text>
              </View>
              {data.status === 'Unpaid' ? (
                <Badge variant='destructive' className='self-center'>
                  <Text>Not paid yet</Text>
                </Badge>
              ) : (
                <StatusChip status={data.status} className='self-center' />
              )}
            </>
          ) : (
            <Text variant='title'>Invoice is ready</Text>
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
              <Text variant='hint'>
                Optional. Take it before you send, so the invoice shows the
                payment.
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
        <PriceErrors invoiceId={id} />
        <Button
          variant='secondary'
          className='mt-auto'
          onPress={() => router.replace('/bill/new')}
        >
          <Icon as={Plus} size={22} />
          <Text>Start next bill</Text>
        </Button>
      </ScrollView>
      <WhatsAppChoiceDialog {...send.whatsAppChoice} />
    </SafeAreaView>
  );
}
