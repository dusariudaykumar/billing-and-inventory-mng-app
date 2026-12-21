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
import { useReloadOnReturn } from '@/data/reload-on-return';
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
  useReloadOnReturn(invoice.refetch);
  const data = invoice.currentData;
  const send = useSendInvoice(data);
  const html = useMemo(() => data && invoiceHtml(data), [data]);

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      className='bg-primary dark:bg-background flex-1'
    >
      <View className='flex-row items-center justify-between gap-2 p-4'>
        <Button
          size='icon'
          variant='outline'
          accessibilityLabel='Back'
          onPress={() => router.back()}
        >
          <Icon as={ArrowLeft} size={22} />
        </Button>
        <Text
          variant='label'
          className='text-primary-foreground dark:text-foreground text-lg'
        >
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
        {send.notice && (
          <Text className='text-mint dark:text-green text-center'>
            {send.notice}
          </Text>
        )}
        {send.error && (
          <ErrorCard
            error={send.error}
            retry={() => send.run(send.error!.action)}
          />
        )}
      </View>
      <View className='border-primary-foreground/15 dark:border-foreground/15 gap-2 border-t p-4'>
        <View className='flex-row flex-wrap items-center gap-2'>
          <Button
            className='bg-whatsapp grow'
            busy={send.busy === 'whatsapp'}
            disabled={!data}
            onPress={() => send.run('whatsapp')}
          >
            <Icon
              as={MessageCircle}
              size={22}
              className='text-whatsapp-foreground'
            />
            <Text numberOfLines={1} className='text-whatsapp-foreground'>
              Send on WhatsApp
            </Text>
          </Button>
          <Button
            variant='secondary'
            className='grow'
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
