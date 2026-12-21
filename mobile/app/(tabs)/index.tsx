import { Fragment, useEffect, useState } from 'react';
import {
  AppState,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import { ScopedTheme } from 'uniwind';
import { router } from 'expo-router';
import Box from 'lucide-react-native/icons/box';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import UserRound from 'lucide-react-native/icons/user-round';
import {
  MonthlySales,
  CollectFrom,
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
import { figuresTime, formatDate, money, indiaDay, pricePer } from '@/format';
import { cn } from '@/lib/utils';
import { ErrorCard, SkeletonRows } from '@/ui/feedback';
import { HeroAmount } from '@/ui/hero-amount';
import { ListRow, Tile, TwoLineRow } from '@/ui/list';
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

function Header({ onLayout }: { onLayout: (bottom: number) => void }) {
  const store = useSession()?.store;
  return (
    <View
      className='flex-row items-center justify-between gap-2'
      onLayout={(event) => {
        const { y, height } = event.nativeEvent.layout;
        onLayout(y + height);
      }}
    >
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
  const [headerBottom, setHeaderBottom] = useState(0);
  function refresh() {
    refetch();
    today.refetch();
  }
  useReloadOnReturn(refresh);

  return (
    <TabScreen label='New bill' onPress={newBill}>
      <ScrollView
        contentContainerClassName={cn('gap-4 p-5', fabClearance)}
        refreshControl={
          <RefreshControl
            refreshing={!!data && isFetching}
            onRefresh={refresh}
            // Below the store switcher, so the store name stays readable while figures load.
            progressViewOffset={headerBottom}
          />
        }
      >
        <Header onLayout={setHeaderBottom} />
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
                message:
                  'Showing figures from ' +
                  figuresTime(Math.min(...shownSince), day) +
                  '. Could not reach the server.',
              }}
              retry={refresh}
            />
          ) : (
            <ErrorCard error={loadError} retry={refresh} />
          ))}
        {isLoading && <SkeletonRows />}
        {data && (
          <ScopedTheme theme='light'>
            <View className='bg-yellow gap-1 rounded-[22px] p-[18px] pb-2'>
              <View className='flex-row items-center justify-between'>
                <Text variant='label'>To collect</Text>
                <Badge className='bg-foreground/10'>
                  <Text className='text-foreground'>
                    {data.stats.customersWithDuesCount}{' '}
                    {data.stats.customersWithDuesCount === 1
                      ? 'customer'
                      : 'customers'}
                  </Text>
                </Badge>
              </View>
              <HeroAmount amount={data.stats.totalDue} />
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
              link='All stock'
              onPress={() => router.navigate('/stock?filter=all')}
            />
            <Card>
              {!data.lowStockItems.length && (
                <ListRow title='No items are running low.' />
              )}
              {data.lowStockItems.map((item, index) => (
                <Fragment key={item._id}>
                  {index > 0 && <Separator />}
                  <TwoLineRow
                    title={item.name}
                    detail={pricePer(item.sellingPrice, item.units)}
                    onPress={() =>
                      router.push('/stock/' + item._id + '/adjust')
                    }
                    leading={
                      <Tile>
                        <Icon as={Box} size={21} className='text-body' />
                      </Tile>
                    }
                    aside={
                      <LowBadge value={item.quantity} units={item.units} />
                    }
                  />
                </Fragment>
              ))}
            </Card>
            <CollectFrom customers={data.customersWithDues} />
            <SectionTitle
              title='Recent bills'
              link='All bills'
              onPress={() => router.navigate('/bills')}
            />
            <Card>
              {!data.recentSales.length && <ListRow title='No bills yet.' />}
              {data.recentSales.map((bill, index) => (
                <Fragment key={bill._id}>
                  {index > 0 && <Separator />}
                  <TwoLineRow
                    title={
                      bill.customerInfo.companyName || bill.customerInfo.name
                    }
                    onPress={() => router.push(`/bills/${bill._id}`)}
                    detail={
                      '#' + bill.invoiceNumber + ' · ' + formatDate(bill.date)
                    }
                    aside={
                      <Text variant='amount'>{money(bill.totalAmount)}</Text>
                    }
                    asideDetail={<StatusBadge status={bill.status} />}
                  />
                </Fragment>
              ))}
            </Card>
            <Totals data={data} />
          </>
        )}
      </ScrollView>
    </TabScreen>
  );
}
