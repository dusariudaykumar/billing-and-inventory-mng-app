import { Fragment, useEffect, useState } from 'react';
import {
  AppState,
  Image,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import { ScopedTheme } from 'uniwind';
import { router } from 'expo-router';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import UserRound from 'lucide-react-native/icons/user-round';
import {
  MonthlySales,
  CollectFrom,
  EmptyNote,
  SectionTitle,
  Totals,
} from '@/home/summaries';
import { api } from '@/data/api';
import { useReloadOnReturn } from '@/data/reload-on-return';
import { useSession } from '@/data/session';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import {
  figuresTime,
  formatDate,
  invoiceNumberText,
  money,
  indiaDay,
  pricePer,
  unbroken,
} from '@/format';
import { cn } from '@/lib/utils';
import { ErrorCard, SkeletonRows } from '@/ui/feedback';
import { HeroAmount } from '@/ui/hero-amount';
import { StackedList, StackedRow } from '@/ui/list';
import { UpdateNotice } from '@/home/update-notice';
import { LowBadge } from '@/stock/low-badge';
import { StatusBadge } from '@/bills/status';
import { fabClearance, newBill, TabScreen } from '@/ui/tab-screen';

function useToday() {
  const [day, setDay] = useState(indiaDay);
  useEffect(() => {
    const refresh = () => setDay(indiaDay());
    const next = Date.parse(day + 'T00:00:00+05:30') + 86400000;
    const timer = setTimeout(refresh, next - Date.now() + 1);
    const listener = AppState.addEventListener('change', refresh);
    return () => {
      clearTimeout(timer);
      listener.remove();
    };
  }, [day]);
  return day;
}

function Header() {
  const store = useSession()?.store;
  return (
    <View className='flex-row items-center justify-between gap-2'>
      <Pressable
        accessibilityRole='button'
        onPress={() => router.push('/stores')}
        className='border-border bg-card shrink flex-row items-center gap-2 rounded-[30px] border p-1.5 pr-3.5'
      >
        <View className='bg-yellow size-[34px] items-center justify-center rounded-full'>
          <Image
            source={require('../../assets/mark.png')}
            resizeMode='contain'
            className='size-6'
          />
        </View>
        <Text variant='label' numberOfLines={1} className='shrink'>
          {store?.name}
        </Text>
        <Icon as={ChevronDown} size={18} />
      </Pressable>
      <Button
        size='icon'
        variant='outline'
        accessibilityLabel='More'
        onPress={() => router.push('/more')}
      >
        <Icon as={UserRound} size={22} />
      </Button>
    </View>
  );
}

export default function Home() {
  const day = useToday();
  const date = new Date(day + 'T12:00:00');
  const { data, isLoading, error, refetch, isFetching, fulfilledTimeStamp } =
    api.useDashboardQuery();
  const today = api.useTodayQuery(day);
  const loadError = error ?? today.error;
  // After a failed refresh the last figures stay; the notice says how old they are.
  const shownSince = [
    data && fulfilledTimeStamp,
    today.currentData && today.fulfilledTimeStamp,
  ].filter((time): time is number => !!time);
  const [toCollectBottom, setToCollectBottom] = useState(0);
  const [isScrolled, setIsScrolled] = useState(false);
  // Only a pull shows the spinner; a reload on return would cover whatever row is in view.
  const [isPulled, setIsPulled] = useState(false);
  const isRefreshing = isFetching || today.isFetching;
  if (isPulled && !isRefreshing) setIsPulled(false);
  function refresh() {
    refetch();
    today.refetch();
  }
  useReloadOnReturn(refresh, !!loadError);
  function trackScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    setIsScrolled(event.nativeEvent.contentOffset.y > 8);
  }
  const hasDues = !!data?.stats.customersWithDuesCount;
  const loadStatus = loadError && 'status' in loadError ? loadError.status : undefined;
  const reason =
    loadStatus === 'FETCH_ERROR' || loadStatus === 'TIMEOUT_ERROR'
      ? 'Could not reach the server.'
      : loadError?.message || 'The server could not finish this. Try again.';

  return (
    <TabScreen label='New bill' iconOnly={isScrolled} onPress={newBill}>
      <ScrollView
        contentContainerClassName={cn('gap-4 p-5', fabClearance)}
        scrollEventThrottle={100}
        onScroll={trackScroll}
        // The throttle can drop the last scroll event, so the button would keep its icon-only shape at the top.
        onScrollEndDrag={trackScroll}
        onMomentumScrollEnd={trackScroll}
        refreshControl={
          <RefreshControl
            refreshing={isPulled}
            onRefresh={() => {
              setIsPulled(true);
              refresh();
            }}
            // React Native puts the 40 dp spinner's top 24 dp below this offset, which centres it in the gap under
            // the To collect card, over empty card padding only.
            progressViewOffset={Math.max(0, toCollectBottom - 36)}
          />
        }
      >
        <Header />
        <UpdateNotice />
        <Text variant='hint'>
          {date.toLocaleDateString('en-IN', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          })}
        </Text>
        {loadError &&
          (shownSince.length ? (
            <ErrorCard
              error={{
                status: loadStatus,
                message:
                  'Showing figures from ' +
                  figuresTime(Math.min(...shownSince), day) +
                  '. ' +
                  reason,
              }}
              retry={refresh}
              isRetrying={isRefreshing}
            />
          ) : (
            <ErrorCard
              error={loadError}
              retry={refresh}
              isRetrying={isRefreshing}
            />
          ))}
        {isLoading && <SkeletonRows />}
        {data && (
          <ScopedTheme theme='light'>
            <View
              className={cn('bg-yellow gap-1 rounded-[22px] p-[18px]', hasDues && 'pb-2')}
              onLayout={(event) => {
                const { y, height } = event.nativeEvent.layout;
                setToCollectBottom(y + height);
              }}
            >
              <View className='min-h-8 flex-row items-center justify-between'>
                <Text variant='label'>To collect</Text>
                {hasDues && (
                  <Badge className='bg-foreground/10'>
                    <Text className='text-foreground'>
                      {data.stats.customersWithDuesCount}{' '}
                      {data.stats.customersWithDuesCount === 1
                        ? 'customer'
                        : 'customers'}
                    </Text>
                  </Badge>
                )}
              </View>
              <HeroAmount amount={data.stats.totalDue} />
              {hasDues && (
              <View className='flex-row justify-end'>
                <Button
                  variant='link'
                  size='sm'
                  accessibilityRole='link'
                  onPress={() => router.navigate('/customers?filter=due')}
                >
                  <Text className='text-foreground'>See who owes</Text>
                  <Icon
                    as={ChevronRight}
                    size={18}
                    className='text-foreground'
                  />
                </Button>
              </View>
              )}
            </View>
          </ScopedTheme>
        )}
        {today.currentData && (
          <Card className='gap-1.5 p-4'>
            <View className='flex-row items-center justify-between gap-2'>
              <Text variant='label'>Today</Text>
              <Text variant='hint'>
                {today.currentData.billCount}{' '}
                {today.currentData.billCount === 1 ? 'bill' : 'bills'}
              </Text>
            </View>
            <Text variant='title'>{money(today.currentData.totalAmount)}</Text>
          </Card>
        )}
        {data && (
          <>
            <MonthlySales
              months={data.monthlySalesData}
              date={date.getTime()}
            />
            <SectionTitle
              title='Running low'
              link={data.stats.totalItems ? 'All stock' : undefined}
              onPress={() => router.navigate('/stock?filter=all')}
            />
            <Card>
              {!data.lowStockItems.length && (
                <EmptyNote>No items are running low.</EmptyNote>
              )}
              <StackedList>
              {data.lowStockItems.map((item, index) => (
                <Fragment key={item._id}>
                  {index > 0 && <Separator />}
                  <StackedRow
                    title={item.name}
                    detail={pricePer(item.sellingPrice, item.units)}
                    onPress={() =>
                      router.push('/stock/' + item._id + '/adjust')
                    }
                    aside={
                      <LowBadge value={item.quantity} units={item.units} />
                    }
                  />
                </Fragment>
              ))}
              </StackedList>
            </Card>
            <CollectFrom customers={data.customersWithDues} />
            <SectionTitle
              title='Recent bills'
              link={data.recentSales.length ? 'All bills' : undefined}
              onPress={() => router.navigate('/bills')}
            />
            <Card>
              {!data.recentSales.length && <EmptyNote>No bills yet.</EmptyNote>}
              <StackedList>
              {data.recentSales.map((bill, index) => (
                <Fragment key={bill._id}>
                  {index > 0 && <Separator />}
                  <StackedRow
                    title={
                      bill.customerInfo.companyName || bill.customerInfo.name
                    }
                    onPress={() => router.push(`/bills/${bill._id}`)}
                    detail={
                      invoiceNumberText(bill.invoiceNumber).shown +
                      ' · ' +
                      unbroken(formatDate(bill.date))
                    }
                    aside={
                      <View className='max-w-full flex-row flex-wrap items-center justify-end gap-2'>
                        <StatusBadge status={bill.status} />
                        <Text variant='amount'>{money(bill.totalAmount)}</Text>
                      </View>
                    }
                  />
                </Fragment>
              ))}
              </StackedList>
            </Card>
            <Totals data={data} />
          </>
        )}
      </ScrollView>
    </TabScreen>
  );
}
