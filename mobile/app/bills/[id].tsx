import { useCallback, useState } from 'react';
import { useDispatch } from 'react-redux';
import { ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import Banknote from 'lucide-react-native/icons/banknote';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Pencil from 'lucide-react-native/icons/pencil';
import Printer from 'lucide-react-native/icons/printer';
import Trash2 from 'lucide-react-native/icons/trash-2';
import Truck from 'lucide-react-native/icons/truck';
import { BillSummary } from '@/bills/summary';
import { api, invoiceTags } from '@/data/api';
import { money } from '@/format';
import { Button, IconButton } from '@/ui/controls';
import { ErrorCard, SkeletonRows, useSnackbar } from '@/ui/feedback';
import { Divider, ListRow } from '@/ui/list';
import { Sheet } from '@/ui/sheet';
import { color, ui } from '@/ui/theme';

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/bills');
}

export default function BillDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    currentData: bill,
    error,
    refetch,
    isLoading,
  } = api.useInvoiceQuery(id);
  const [confirm, setConfirm] = useState(false);
  const [remove, deletion] = api.useDeleteInvoiceMutation();
  const notify = useSnackbar();
  const dispatch = useDispatch();
  const missing = error && 'status' in error && error.status === 404;
  const alreadyDeleted =
    deletion.error &&
    'status' in deletion.error &&
    deletion.error.status === 404;
  const send = () => router.push(`/bills/${id}/send`);

  const deleted =
    deletion.isSuccess || alreadyDeleted || (missing && !deletion.isLoading);
  useFocusEffect(
    useCallback(() => {
      if (deleted) {
        notify({
          message: deletion.isSuccess
            ? 'Bill deleted. Stock updated.'
            : 'This bill was deleted.',
        });
        goBack();
        if (deletion.isUninitialized)
          dispatch(api.util.invalidateTags([...invoiceTags]));
      }
    }, [
      deleted,
      deletion.isSuccess,
      deletion.isUninitialized,
      dispatch,
      notify,
    ])
  );

  function closeSheet() {
    setConfirm(false);
    deletion.reset();
  }

  function deleteBill() {
    if (!deletion.isLoading) remove(id);
  }

  return (
    <SafeAreaView style={ui.screen}>
      <View style={[ui.row, { paddingHorizontal: 20, paddingTop: 12 }]}>
        <IconButton icon={ArrowLeft} label='Back' onPress={goBack} />
        <Text
          numberOfLines={1}
          style={[ui.label, { flex: 1, textAlign: 'center' }]}
        >
          {bill ? 'Bill #' + bill.invoiceNumber : 'Bill'}
        </Text>
        {bill && (
          <IconButton icon={Printer} label='Print or view PDF' onPress={send} />
        )}
      </View>
      <ScrollView contentContainerStyle={[ui.content, { gap: 12 }]}>
        {isLoading && <SkeletonRows count={5} />}
        {error && !missing && <ErrorCard error={error} retry={refetch} />}
        {bill && (
          <>
            <BillSummary bill={bill} />
            <View style={ui.card}>
              {!!bill.vehicleNumber && (
                <>
                  <ListRow
                    title={bill.vehicleNumber}
                    subtitle='Vehicle number'
                    leading={
                      <View style={ui.tile}>
                        <Truck size={22} color={color.text} />
                      </View>
                    }
                  />
                  <Divider />
                </>
              )}
              <ListRow
                title='Edit bill'
                subtitle='Change items, prices or customer'
                leading={
                  <View style={ui.tile}>
                    <Pencil size={22} color={color.text} />
                  </View>
                }
                trailing={<ChevronRight size={20} color={color.subtle} />}
                onPress={() => router.push(`/bills/${id}/edit`)}
              />
              <Divider />
              <ListRow
                title='Delete bill'
                subtitle='Stock for its items goes back'
                leading={
                  <View style={[ui.tile, { backgroundColor: color.rose }]}>
                    <Trash2 size={22} color={color.red} />
                  </View>
                }
                onPress={() => setConfirm(true)}
              />
            </View>
          </>
        )}
      </ScrollView>
      {bill && (
        <>
          <View
            style={[
              ui.row,
              {
                backgroundColor: color.white,
                paddingHorizontal: 20,
                paddingVertical: 12,
              },
            ]}
          >
            <Button
              icon={MessageCircle}
              label='Send'
              onPress={send}
              style={{ flex: 1, backgroundColor: color.whatsapp }}
            />
            {bill.status !== 'Paid' && (
              <Button
                icon={Banknote}
                label='Take payment'
                onPress={() => router.push(`/bills/${id}/pay`)}
                style={{ flex: 2 }}
              />
            )}
          </View>
          <Sheet
            open={confirm}
            title='Delete bill?'
            busy={deletion.isLoading}
            onClose={closeSheet}
          >
            <Text style={ui.label}>
              Bill #{bill.invoiceNumber} · {money(bill.totalAmount)}
            </Text>
            <Text style={ui.body}>
              The items on this bill go back into stock. Services do not change
              stock. You cannot undo this.
            </Text>
            {deletion.error && (
              <ErrorCard error={deletion.error} retry={deleteBill} />
            )}
            <Button
              label='Delete bill'
              variant='danger'
              busy={deletion.isLoading}
              onPress={deleteBill}
            />
            <Button
              label='Cancel'
              variant='secondary'
              disabled={deletion.isLoading}
              onPress={closeSheet}
            />
          </Sheet>
        </>
      )}
    </SafeAreaView>
  );
}
