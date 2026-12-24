import { useMemo, useState } from 'react';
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
import { invoiceNumberText, money } from '@/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { ErrorCard, SkeletonRows } from '@/ui/feedback';
import { motion } from '@/ui/motion';
import { useToastAboveControl } from '@/ui/toaster';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cn } from '@/lib/utils';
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
  const { id, number } = useLocalSearchParams<{
    id: string;
    number?: string;
  }>();
  // The bill is already in the cache from the create reply.
  const invoice = api.useInvoiceQuery(id, { refetchOnMountOrArgChange: false });
  useReloadOnReturn(invoice.refetch);
  const data = invoice.currentData;
  const send = useSendInvoice(data);
  const customer = data?.customerId;
  const phone = customer?.contactDetails?.phone;
  // Insets from context are known before the first paint; a native safe-area view jumped down after it.
  const insets = useSafeAreaInsets();
  const [scrolled, setScrolled] = useState(false);
  const placeToastAbove = useToastAboveControl();

  return (
    <View
      className='bg-background flex-1'
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
    >
      <View
        className={cn(
          'bg-background items-end border-b px-5 pb-2 pt-2',
          scrolled ? 'border-border' : 'border-transparent'
        )}
      >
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
      <ScrollView
        contentContainerClassName='grow gap-3 p-5 pt-0'
        scrollEventThrottle={32}
        onScroll={(event) =>
          setScrolled(event.nativeEvent.contentOffset.y > 0)
        }
      >
        <View className='items-center gap-2'>
          <Animated.View
            entering={ZoomIn.duration(motion.check)}
            className='bg-mint size-12 items-center justify-center rounded-full'
          >
            <Icon
              as={Check}
              size={26}
              strokeWidth={2.5}
              className='text-green'
            />
          </Animated.View>
          {data ? (
            <>
              <Text
                variant='title'
                className='text-center'
                accessibilityLabel={`Invoice ${invoiceNumberText(data.invoiceNumber).spoken} is ready`}
              >
                Invoice {invoiceNumberText(data.invoiceNumber).shown} is ready
              </Text>
              <Text className='text-center' textBreakStrategy='balanced'>
                {customer ? customerTitle(customer) : 'Customer'}
              </Text>
              {/* Amount and status share a row, so Send on WhatsApp shows without scrolling. */}
              <View className='flex-row flex-wrap items-center justify-center gap-x-2.5 gap-y-1'>
                <Text variant='label'>{money(data.totalAmount)}</Text>
                {data.status === 'Unpaid' ? (
                  <Badge variant='destructive'>
                    <Text>Not paid yet</Text>
                  </Badge>
                ) : (
                  <StatusChip status={data.status} />
                )}
              </View>
            </>
          ) : (
            <Text
              variant='title'
              className='text-center'
              accessibilityLabel={
                number
                  ? `Invoice ${invoiceNumberText(number).spoken} is ready`
                  : 'Invoice is ready'
              }
            >
              {number
                ? `Invoice ${invoiceNumberText(number).shown} is ready`
                : 'Invoice is ready'}
            </Text>
          )}
        </View>
        {invoice.error && (
          <ErrorCard
            error={invoice.error}
            retry={invoice.refetch}
            isRetrying={invoice.isFetching}
          />
        )}
        {!data && !invoice.error && <SkeletonRows count={2} />}
        {data && data.status !== 'Paid' && (
          <Card className='border-foreground gap-2.5 border-2 p-3.5'>
            <View className='gap-0.5'>
              <Text variant='label'>Getting paid now?</Text>
              <Text variant='hint' textBreakStrategy='balanced'>
                {'Take it before you send, so the invoice shows\u00a0it.'}
              </Text>
            </View>
            <Button onPress={() => router.push(`/bills/${id}/pay`)}>
              <Icon as={Banknote} size={22} />
              <Text>Take payment</Text>
            </Button>
          </Card>
        )}
        {data && (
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
        )}
        <PriceErrors invoiceId={id} />
      </ScrollView>
      {/* Sending is the usual next step, so it stays in view at any font size and name length. */}
      <View
        onLayout={placeToastAbove}
        className='border-border bg-background gap-2 border-t px-5 pb-3 pt-3'
      >
        {send.error && (
          <ErrorCard
            error={send.error}
            retry={() => send.run(send.error!.action)}
          />
        )}
        {data && (
          <>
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
          </>
        )}
        <Button
          variant='secondary'
          onPress={() => router.replace('/bill/new')}
        >
          <Icon as={Plus} size={22} />
          <Text>Start next bill</Text>
        </Button>
      </View>
      <WhatsAppChoiceDialog {...send.whatsAppChoice} />
    </View>
  );
}
