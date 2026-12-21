import { FlashList } from '@shopify/flash-list';
import { View } from 'react-native';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { ListRow } from './list';
import { ErrorCard, SkeletonRows } from './feedback';
import { fabClearance, TabScreen } from './tab-screen';
import { withUniwind } from 'uniwind';

const List = withUniwind(FlashList) as typeof FlashList;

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
      <List
        data={rows}
        maintainVisibleContentPosition={{ disabled: true }}
        keyExtractor={(row) => row.id}
        onRefresh={refetch}
        refreshing={isFetching && !isLoading}
        contentContainerClassName={'p-5 ' + fabClearance}
        ListHeaderComponent={
          <View className='gap-4 pb-4'>
            <Text variant='title'>{title}</Text>
            {error && <ErrorCard error={error} retry={refetch} />}
            {isLoading && <SkeletonRows />}
            {empty && <Text>Nothing here yet. Tap {label} to get started.</Text>}
          </View>
        }
        ItemSeparatorComponent={Separator}
        renderItem={({ item }) => (
          <ListRow
            title={item.title}
            subtitle={item.subtitle}
            trailing={item.amount && <Text variant='amount'>{item.amount}</Text>}
          />
        )}
      />
    </TabScreen>
  );
}
