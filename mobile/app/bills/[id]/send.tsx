import { useMemo } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';
import { router, useLocalSearchParams } from 'expo-router';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import Download from 'lucide-react-native/icons/download';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Printer from 'lucide-react-native/icons/printer';
import Share2 from 'lucide-react-native/icons/share-2';
import { api } from '@/data/api';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { ErrorCard, SkeletonRows } from '@/ui/feedback';
import { SafeAreaView } from '@/ui/tab-screen';
import { invoiceHtml } from '@/bill/invoice-html';
import { useSendInvoice } from '@/bill/send';
import { WhatsAppChoiceDialog } from '@/whatsapp/choice-dialog';

export default function SendInvoice() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const invoice = api.useInvoiceQuery(id);
  const data = invoice.currentData;
  const send = useSendInvoice(data);
  const html = useMemo(() => data && invoiceHtml(data), [data]);

  return (
    <SafeAreaView edges={['top', 'bottom']} className='bg-foreground flex-1'>
      <View className='flex-row items-center justify-between gap-2 p-4'>
        <Button
          size='icon'
          variant='outline'
          accessibilityLabel='Back'
          onPress={() => router.back()}
        >
          <Icon as={ArrowLeft} size={22} />
        </Button>
        <Text variant='label' className='text-lg text-white'>
          Send invoice {data ? '#' + data.invoiceNumber : ''}
        </Text>
        <Button
          size='icon'
          variant='outline'
          accessibilityLabel='Save PDF'
          onPress={() => send.run('save')}
        >
          <Icon as={Download} size={22} />
        </Button>
      </View>
      <View className='flex-1 gap-3 px-4'>
        {invoice.error && (
          <ErrorCard error={invoice.error} retry={invoice.refetch} />
        )}
        {!html && !invoice.error && <SkeletonRows count={4} />}
        {html && (
          <WebView
            source={{ html }}
            setBuiltInZoomControls
            setDisplayZoomControls={false}
            javaScriptEnabled={false}
            style={{ flex: 1, borderRadius: 8 }}
          />
        )}
        <Text variant='hint' className='text-center text-white/75'>
          {"Same layout as today's invoice. Pinch to zoom."}
        </Text>
        {send.notice && (
          <Text className='text-mint text-center'>{send.notice}</Text>
        )}
        {send.error && (
          <ErrorCard
            error={send.error}
            retry={() => send.run(send.error!.action)}
          />
        )}
      </View>
      <View className='gap-2 border-t border-white/15 p-4'>
        <View className='flex-row items-center gap-2'>
          <Button
            className='bg-whatsapp flex-1'
            busy={send.busy === 'whatsapp'}
            disabled={!data}
            onPress={() => send.run('whatsapp')}
          >
            <Icon as={MessageCircle} size={22} />
            <Text numberOfLines={1} adjustsFontSizeToFit>
              Send on WhatsApp
            </Text>
          </Button>
          <Button
            variant='secondary'
            className='flex-1'
            busy={send.busy === 'print'}
            disabled={!data}
            onPress={() => send.run('print')}
          >
            <Icon as={Printer} size={22} />
            <Text>Print</Text>
          </Button>
        </View>
        <Button
          variant='secondary'
          busy={send.busy === 'share'}
          disabled={!data}
          onPress={() => send.run('share')}
        >
          <Icon as={Share2} size={22} />
          <Text>Other apps</Text>
        </Button>
      </View>
      <WhatsAppChoiceDialog {...send.whatsAppChoice} />
    </SafeAreaView>
  );
}
