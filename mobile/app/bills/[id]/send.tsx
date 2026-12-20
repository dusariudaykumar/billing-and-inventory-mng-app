import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { router, useLocalSearchParams } from 'expo-router';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import Download from 'lucide-react-native/icons/download';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Printer from 'lucide-react-native/icons/printer';
import Share2 from 'lucide-react-native/icons/share-2';
import { api } from '@/data/api';
import { Button, IconButton } from '@/ui/controls';
import { ErrorCard, SkeletonRows } from '@/ui/feedback';
import { color, ui } from '@/ui/theme';
import { invoiceHtml } from '@/bill/invoice-html';
import { useSendInvoice } from '@/bill/send';

const dark = '#2A2D33';

export default function SendInvoice() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const invoice = api.useInvoiceQuery(id);
  const data = invoice.currentData;
  const send = useSendInvoice(data);
  const html = useMemo(() => data && invoiceHtml(data), [data]);

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={[ui.screen, { backgroundColor: dark }]}
    >
      <View style={[ui.spread, { padding: 16 }]}>
        <IconButton
          label='Back'
          icon={ArrowLeft}
          onPress={() => router.back()}
        />
        <Text style={[ui.label, { color: color.white, fontSize: 18 }]}>
          Send invoice {data ? '#' + data.invoiceNumber : ''}
        </Text>
        <IconButton
          label='Save PDF'
          icon={Download}
          onPress={() => send.run('save')}
        />
      </View>
      <View style={{ flex: 1, paddingHorizontal: 16, gap: 12 }}>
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
        <Text style={[ui.hint, { color: '#C9CDD3', textAlign: 'center' }]}>
          Same layout as today's invoice. Pinch to zoom.
        </Text>
        {send.notice && (
          <Text style={[ui.body, { color: color.mint, textAlign: 'center' }]}>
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
      <View
        style={{
          padding: 16,
          gap: 8,
          borderTopWidth: 1,
          borderTopColor: '#3A3E45',
        }}
      >
        <View style={[ui.row, { gap: 8 }]}>
          <Button
            icon={MessageCircle}
            label='Send on WhatsApp'
            busy={send.busy === 'whatsapp'}
            disabled={!data}
            onPress={() => send.run('whatsapp')}
            style={{ flex: 1, backgroundColor: color.whatsapp }}
          />
          <Button
            variant='secondary'
            icon={Printer}
            label='Print'
            busy={send.busy === 'print'}
            disabled={!data}
            onPress={() => send.run('print')}
            style={{ flex: 1 }}
          />
        </View>
        <Button
          variant='secondary'
          icon={Share2}
          label='Other apps'
          busy={send.busy === 'share'}
          disabled={!data}
          onPress={() => send.run('share')}
        />
      </View>
    </SafeAreaView>
  );
}
