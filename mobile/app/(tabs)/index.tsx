import { Fragment, useEffect, useState } from 'react';
import {
  AppState,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import Box from 'lucide-react-native/icons/box';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import UserRound from 'lucide-react-native/icons/user-round';
import { MonthlySales, CollectFrom, Totals } from '@/home/summaries';
import { api } from '@/data/api';
import { useSession } from '@/data/session';
import { formatDate, money, startOfDay } from '@/format';
import { IconButton } from '@/ui/controls';
import { ErrorCard, SkeletonRows } from '@/ui/feedback';
import { Divider, ListRow } from '@/ui/list';
import { newBill, TabScreen } from '@/ui/tab-screen';
import { color, ui } from '@/ui/theme';

function useToday() {
  const [midnight, setMidnight] = useState(startOfDay);
  useEffect(() => {
    const refresh = () => setMidnight(startOfDay());
    const next = new Date(midnight);
    next.setDate(next.getDate() + 1);
    const timer = setTimeout(refresh, next.getTime() - Date.now() + 1);
    const listener = AppState.addEventListener('change', refresh);
    return () => {
      clearTimeout(timer);
      listener.remove();
    };
  }, [midnight]);
  return midnight;
}

function Header() {
  const store = useSession()?.store;
  return (
    <View style={ui.spread}>
      <Pressable
        accessibilityRole='button'
        onPress={() => router.push('/stores')}
        style={[
          ui.row,
          ui.card,
          {
            padding: 6,
            paddingRight: 14,
            borderRadius: 30,
            gap: 8,
            flexShrink: 1,
          },
        ]}
      >
        <Image
          source={require('../../assets/mark.png')}
          style={{ width: 34, height: 34, borderRadius: 17 }}
        />
        <Text numberOfLines={1} style={[ui.label, { flexShrink: 1 }]}>
          {store?.name}
        </Text>
        <ChevronDown size={18} color={color.ink} />
      </Pressable>
      <IconButton
        icon={UserRound}
        label='More'
        onPress={() => router.push('/more')}
      />
    </View>
  );
}

export default function Home() {
  const midnight = useToday();
  const { data, isLoading, error, refetch, isFetching } =
    api.useDashboardQuery();
  const today = api.useTodayQuery(midnight);
  const loadError = error ?? today.error;
  function refresh() {
    refetch();
    today.refetch();
  }

  return (
    <TabScreen label='New bill' onPress={newBill}>
      <ScrollView
        contentContainerStyle={[ui.content, { paddingBottom: 104 }]}
        refreshControl={
          <RefreshControl
            refreshing={!!data && isFetching}
            onRefresh={refresh}
          />
        }
      >
        <Header />
        <Text style={ui.hint}>
          {new Date(midnight).toLocaleDateString('en-IN', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          })}
        </Text>
        {loadError && <ErrorCard error={loadError} retry={refresh} />}
        {isLoading && <SkeletonRows />}
        {data && (
          <View
            style={{
              backgroundColor: color.yellow,
              borderRadius: 22,
              padding: 18,
              gap: 6,
            }}
          >
            <View style={ui.spread}>
              <Text style={ui.label}>To collect</Text>
              <Text
                style={[
                  ui.label,
                  {
                    fontSize: 13,
                    paddingVertical: 4,
                    paddingHorizontal: 10,
                    borderRadius: 14,
                    backgroundColor: '#1014181A',
                  },
                ]}
              >
                {data.stats.customersWithDuesCount}{' '}
                {data.stats.customersWithDuesCount === 1
                  ? 'customer'
                  : 'customers'}
              </Text>
            </View>
            <Text
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[ui.title, { fontSize: 44 }]}
            >
              {money(data.stats.totalDue)}
            </Text>
            <Pressable
              accessibilityRole='link'
              onPress={() => router.navigate('/customers?filter=due')}
              hitSlop={8}
              style={[ui.row, { alignSelf: 'flex-end', gap: 4, marginTop: 6 }]}
            >
              <Text style={ui.label}>See who owes</Text>
              <ChevronRight color={color.ink} size={18} />
            </Pressable>
          </View>
        )}
        {today.currentData && (
          <View style={[ui.card, { padding: 16, gap: 6 }]}>
            <View style={ui.spread}>
              <Text style={ui.label}>Bills created today</Text>
              <Text style={ui.hint}>
                {today.currentData.count}{' '}
                {today.currentData.count === 1 ? 'bill' : 'bills'}
              </Text>
            </View>
            <Text style={ui.title}>{money(today.currentData.total)}</Text>
          </View>
        )}
        {data && (
          <>
            <MonthlySales months={data.monthlySalesData} date={midnight} />
            <View style={ui.spread}>
              <Text style={ui.label}>Running low</Text>
              <Text style={ui.link} onPress={() => router.navigate('/stock')}>
                All stock
              </Text>
            </View>
            <View style={ui.card}>
              {!data.lowStockItems.length && (
                <ListRow title='No items are running low.' />
              )}
              {data.lowStockItems.map((item, index) => (
                <Fragment key={item._id}>
                  {index > 0 && <Divider />}
                  <ListRow
                    title={item.name}
                    subtitle={money(item.sellingPrice) + ' / ' + item.units}
                    leading={
                      <View style={ui.tile}>
                        <Box color={color.text} size={21} />
                      </View>
                    }
                    trailing={
                      <Text
                        style={[
                          ui.label,
                          {
                            fontSize: 13,
                            paddingVertical: 4,
                            paddingHorizontal: 9,
                            borderRadius: 16,
                            color: item.quantity > 0 ? color.amber : color.red,
                            backgroundColor:
                              item.quantity > 0 ? color.cream : color.rose,
                          },
                        ]}
                      >
                        {item.quantity} left
                      </Text>
                    }
                  />
                </Fragment>
              ))}
            </View>
            <CollectFrom customers={data.customersWithDues} />
            <View style={ui.spread}>
              <Text style={ui.label}>Recent bills</Text>
              <Text style={ui.link} onPress={() => router.navigate('/bills')}>
                All bills
              </Text>
            </View>
            <View style={ui.card}>
              {!data.recentSales.length && <ListRow title='No bills yet.' />}
              {data.recentSales.map((bill, index) => (
                <Fragment key={bill._id}>
                  {index > 0 && <Divider />}
                  <ListRow
                    title={bill.customerInfo.name}
                    subtitle={
                      '#' + bill.invoiceNumber + ' · ' + formatDate(bill.date)
                    }
                    trailing={
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={ui.amount}>{money(bill.totalAmount)}</Text>
                        <Text
                          style={[
                            ui.hint,
                            {
                              color:
                                bill.status === 'Paid'
                                  ? color.green
                                  : color.orange,
                            },
                          ]}
                        >
                          {bill.status}
                        </Text>
                      </View>
                    }
                  />
                </Fragment>
              ))}
            </View>
            <Totals data={data} />
          </>
        )}
      </ScrollView>
    </TabScreen>
  );
}
