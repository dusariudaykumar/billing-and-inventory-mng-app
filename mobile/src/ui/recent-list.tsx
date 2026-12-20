import { FlashList } from '@shopify/flash-list';
import { Text, View } from 'react-native';
import { Divider, ListRow } from './list';
import { ErrorCard, SkeletonRows } from './feedback';
import { TabScreen } from './tab-screen';
import { ui } from './theme';

type Row = { id: string; title: string; subtitle: string; amount?: string };
export function RecentList({
  title,
  rows,
  query,
  label,
  onPress,
}: {
  title: string;
  rows?: Row[];
  label: string;
  onPress: () => void;
  query: {
    isLoading: boolean;
    isFetching: boolean;
    error?: { message?: string };
    refetch: () => void;
  };
}) {
  const { isLoading, isFetching, error, refetch } = query;
  const empty = rows?.length === 0;
  return (
    <TabScreen label={label} onPress={onPress}>
      <FlashList
        data={rows}
        maintainVisibleContentPosition={{ disabled: true }}
        keyExtractor={(row) => row.id}
        onRefresh={refetch}
        refreshing={isFetching && !isLoading}
        contentContainerStyle={{ padding: 20, paddingBottom: 100 }}
        ListHeaderComponent={
          <View style={{ gap: 16, paddingBottom: 16 }}>
            <Text style={ui.title}>{title}</Text>
            {error && <ErrorCard error={error} retry={refetch} />}
            {isLoading && <SkeletonRows />}
            {empty && (
              <Text style={ui.body}>
                Nothing here yet. Tap {label} to get started.
              </Text>
            )}
          </View>
        }
        ItemSeparatorComponent={Divider}
        renderItem={({ item }) => (
          <ListRow
            title={item.title}
            subtitle={item.subtitle}
            trailing={
              item.amount && <Text style={ui.amount}>{item.amount}</Text>
            }
          />
        )}
      />
    </TabScreen>
  );
}
