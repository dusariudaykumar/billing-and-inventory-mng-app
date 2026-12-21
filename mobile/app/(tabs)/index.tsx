import { Fragment, useEffect, useState } from 'react';
import {
  AppState,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import { router } from 'expo-router';
import Box from 'lucide-react-native/icons/box';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import UserRound from 'lucide-react-native/icons/user-round';
import Banknote from 'lucide-react-native/icons/banknote';
import { MonthlySales, CollectFrom, Totals } from '@/home/summaries';
import { api } from '@/data/api';
import { useSession } from '@/data/session';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { formatDate, money, indiaDay, pricePer } from '@/format';
import { cn } from '@/lib/utils';
import { ErrorCard, SkeletonRows } from '@/ui/feedback';
import { ListRow, Tile } from '@/ui/list';
import { LowBadge } from '@/stock/low-badge';
import { PaymentStatus } from '@/ui/payment-status';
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
        <Image
          source={require('../../assets/mark.png')}
          className='size-[34px] rounded-full'
        />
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

function SectionTitle({
  title,
  link,
  onPress,
}: {
  title: string;
  link: string;
  onPress: () => void;
}) {
  return (
    <View className='flex-row items-center justify-between gap-2'>
      <Text variant='label'>{title}</Text>
      <Text variant='link' onPress={onPress}>
        {link}
      </Text>
    </View>
  );
}

export default function Home() {
  const day = useToday();
  const date = new Date(day + 'T12:00:00');
  const { data, isLoading, error, refetch, isFetching } =
    api.useDashboardQuery();
  const today = api.useTodayQuery(day);
  const loadError = error ?? today.error;
  function refresh() {
    refetch();
    today.refetch();
  }

  return (
    <TabScreen label='New bill' onPress={newBill}>
      <ScrollView
        contentContainerClassName={cn('gap-4 p-5', fabClearance)}
        refreshControl={
          <RefreshControl
            refreshing={!!data && isFetching}
            onRefresh={refresh}
          />
        }
      >
        <Header />
        <Text variant='hint'>
          {date.toLocaleDateString('en-IN', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          })}
        </Text>
        {loadError && <ErrorCard error={loadError} retry={refresh} />}
        {isLoading && <SkeletonRows />}
        {data && (
          <View className='bg-yellow gap-1.5 rounded-[22px] p-[18px]'>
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
            <Text
              variant='title'
              adjustsFontSizeToFit
              numberOfLines={1}
              className='text-[44px] leading-[65px]'
            >
              {money(data.stats.totalDue)}
            </Text>
            <View className='mt-1.5 flex-row flex-wrap items-center justify-between gap-2'>
              <Button size='sm' onPress={() => router.push('/bill/collect')}>
                <Icon as={Banknote} />
                <Text>Take payment</Text>
              </Button>
              <Button
                variant='link'
                size='sm'
                accessibilityRole='link'
                className='ml-auto'
                onPress={() => router.navigate('/customers?filter=due')}
              >
                <Text className='text-foreground text-base'>See who owes</Text>
                <Icon as={ChevronRight} size={18} />
              </Button>
            </View>
          </View>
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
              onPress={() => router.navigate('/stock?filter=low')}
            />
            <Card>
              {!data.lowStockItems.length && (
                <ListRow title='No items are running low.' />
              )}
              {data.lowStockItems.map((item, index) => (
                <Fragment key={item._id}>
                  {index > 0 && <Separator />}
                  <ListRow
                    title={item.name}
                    subtitle={pricePer(item.sellingPrice, item.units)}
                    onPress={() =>
                      router.push('/stock/' + item._id + '/adjust')
                    }
                    leading={
                      <Tile>
                        <Icon as={Box} size={21} className='text-body' />
                      </Tile>
                    }
                    trailing={
                      <View className='items-end gap-1'>
                        <LowBadge value={item.quantity} units={item.units} />
                        <Text variant='link' className='text-blue'>
                          Add stock
                        </Text>
                      </View>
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
                  <ListRow
                    title={
                      bill.customerInfo.companyName || bill.customerInfo.name
                    }
                    onPress={() => router.push(`/bills/${bill._id}`)}
                    subtitle={
                      '#' + bill.invoiceNumber + ' · ' + formatDate(bill.date)
                    }
                    trailing={
                      <View className='items-end'>
                        <Text variant='amount'>{money(bill.totalAmount)}</Text>
                        <PaymentStatus status={bill.status} />
                      </View>
                    }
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
