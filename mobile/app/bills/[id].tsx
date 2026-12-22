import { useCallback, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { ScrollView, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { toast } from 'sonner-native';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import Banknote from 'lucide-react-native/icons/banknote';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Pencil from 'lucide-react-native/icons/pencil';
import Printer from 'lucide-react-native/icons/printer';
import Trash2 from 'lucide-react-native/icons/trash-2';
import Truck from 'lucide-react-native/icons/truck';
import { BillSummary } from '@/bills/summary';
import { DeleteBillDialog } from '@/bills/delete-dialog';
import { billDeletedToast, deleteBillHint } from '@/bills/delete-words';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { invoiceNumberText } from '@/format';
import { Text } from '@/components/ui/text';
import { api, invoiceTags } from '@/data/api';
import { cn } from '@/lib/utils';
import { useReloadOnReturn } from '@/data/reload-on-return';
import { ErrorCard, SkeletonRows } from '@/ui/feedback';
import { ListRow, Tile } from '@/ui/list';
import { SafeAreaView } from '@/ui/tab-screen';
import { useToastAboveControl } from '@/ui/toaster';
import { useFontScale } from '@/ui/font-scale';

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
    isFetching,
  } = api.useInvoiceQuery(id);
  const isLargeText = useFontScale() >= 1.4;
  const placeToastAbove = useToastAboveControl();
  useReloadOnReturn(refetch);
  const [confirm, setConfirm] = useState(false);
  const [remove, deletion] = api.useDeleteInvoiceMutation();
  // Two fast taps on Delete bill must send one request.
  const deleting = useRef(false);
  // Read before the delete, since the bill is gone from the cache after it.
  const deletedToast = useRef('Bill deleted.');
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
        toast(
          deletion.isSuccess ? deletedToast.current : 'This bill was deleted.'
        );
        goBack();
        if (deletion.isUninitialized)
          dispatch(api.util.invalidateTags([...invoiceTags]));
      }
    }, [deleted, deletion.isSuccess, deletion.isUninitialized, dispatch])
  );

  function closeDialog() {
    setConfirm(false);
    deletion.reset();
  }

  async function deleteBill() {
    if (deleting.current || !bill) return;
    deleting.current = true;
    deletedToast.current = billDeletedToast(bill);
    const result = await remove(id);
    if (result.error) deleting.current = false;
  }

  return (
    <SafeAreaView className='bg-background flex-1'>
      <View className='flex-row items-center gap-3 px-5 pt-3'>
        <Button
          size='icon'
          variant='outline'
          accessibilityLabel='Back'
          onPress={goBack}
        >
          <Icon as={ArrowLeft} size={22} />
        </Button>
        <Text
          variant='label'
          className='min-w-0 flex-1 text-center'
          accessibilityLabel={bill ? 'Bill ' + invoiceNumberText(bill.invoiceNumber).spoken : 'Bill'}
        >
          {bill ? 'Bill ' + invoiceNumberText(bill.invoiceNumber).shown : 'Bill'}
        </Text>
        {bill && (
          <Button
            size='icon'
            variant='outline'
            accessibilityLabel='Print or view PDF'
            onPress={send}
          >
            <Icon as={Printer} size={22} />
          </Button>
        )}
      </View>
      <ScrollView contentContainerClassName='gap-3 p-5'>
        {isLoading && <SkeletonRows count={5} />}
        {/* A refetch, such as after a payment, may clear the error, so the card waits for its result. */}
        {error && !missing && !isFetching && (
          <ErrorCard error={error} retry={refetch} />
        )}
        {bill && (
          <>
            <BillSummary bill={bill} />
            <Card>
              {!!bill.vehicleNumber && (
                <>
                  <ListRow
                    title={bill.vehicleNumber}
                    subtitle='Vehicle number'
                    leading={
                      <Tile>
                        <Icon as={Truck} size={22} className='text-body' />
                      </Tile>
                    }
                  />
                  <Separator />
                </>
              )}
              <ListRow
                title='Edit bill'
                subtitle={
                  <Text variant='hint' textBreakStrategy='balanced'>
                    Change items, prices or customer
                  </Text>
                }
                leading={
                  <Tile>
                    <Icon as={Pencil} size={22} className='text-body' />
                  </Tile>
                }
                trailing={
                  <Icon as={ChevronRight} className='text-muted-foreground' />
                }
                onPress={() => router.push(`/bills/${id}/edit`)}
              />
              <Separator />
              <ListRow
                title='Delete bill'
                subtitle={
                  deleteBillHint(bill) && (
                    <Text variant='hint' textBreakStrategy='balanced'>
                      {deleteBillHint(bill)}
                    </Text>
                  )
                }
                leading={
                  <Tile className='bg-rose'>
                    <Icon as={Trash2} size={22} className='text-red' />
                  </Tile>
                }
                onPress={() => setConfirm(true)}
              />
            </Card>
          </>
        )}
      </ScrollView>
      {bill && (
        <>
          {/* One row at every text size: at large text the icons give their room to the labels. */}
          <View
            onLayout={placeToastAbove}
            className='bg-card flex-row items-center gap-3 px-5 py-3'
          >
            <Button
              onPress={send}
              className={cn(
                'bg-whatsapp',
                bill.status === 'Paid'
                  ? 'flex-1'
                  : !isLargeText && 'min-w-[38%]'
              )}
            >
              {!isLargeText && (
                <Icon
                  as={MessageCircle}
                  size={20}
                  className='text-whatsapp-foreground'
                />
              )}
              <Text numberOfLines={1} className='text-whatsapp-foreground'>
                Send
              </Text>
            </Button>
            {bill.status !== 'Paid' && (
              <Button
                onPress={() => router.push(`/bills/${id}/pay`)}
                className='flex-1'
              >
                {!isLargeText && <Icon as={Banknote} size={20} />}
                <Text numberOfLines={1}>Take payment</Text>
              </Button>
            )}
          </View>
          <DeleteBillDialog
            bill={bill}
            open={confirm}
            busy={deletion.isLoading}
            error={deletion.error}
            onConfirm={deleteBill}
            onClose={closeDialog}
          />
        </>
      )}
    </SafeAreaView>
  );
}
