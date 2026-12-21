import { Pressable, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { withUniwind } from 'uniwind';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Shop from 'lucide-react-native/icons/store';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { api } from '@/data/api';
import { useReloadOnReturn } from '@/data/reload-on-return';
import { selectStore, signOut, useSession } from '@/data/session';
import { EmptyState, ErrorCard, SkeletonRows } from '@/ui/feedback';
import { Tile } from '@/ui/list';
import { SafeAreaView } from '@/ui/tab-screen';

const List = withUniwind(FlashList) as typeof FlashList;

function storeCity(address?: string) {
  if (!address) return '';
  const parts = address.split(',').map((part) => part.trim());
  const city = parts.length > 1 ? parts[parts.length - 2] : parts[0];
  return city
    .replace(/^Dist:\s*/i, '')
    .replace(/\s*-?\s*\d{3}\s?\d{3}\.?$/, '')
    .trim();
}

export default function Stores() {
  const session = useSession();
  const { data, isLoading, isFetching, error, refetch } = api.useStoresQuery();
  useReloadOnReturn(refetch);
  const back = session?.store ? () => router.back() : signOut;
  return (
    <SafeAreaView className='bg-background flex-1'>
      <List
        contentContainerClassName='p-5'
        data={data}
        keyExtractor={(item) => item._id}
        onRefresh={refetch}
        refreshing={isFetching && !isLoading}
        ListHeaderComponent={
          <View className='mb-6 gap-3.5'>
            <Button
              size='icon'
              variant='outline'
              accessibilityLabel={session?.store ? 'Back' : 'Sign out'}
              onPress={back}
            >
              <Icon as={ArrowLeft} size={22} />
            </Button>
            <Text variant='title' className='text-[26px] leading-[34px]'>
              Which store are you in?
            </Text>
            <Text variant='hint' className='text-[15px] leading-[21px]'>
              Bills, stock and customers are kept separate for each store. You
              can switch any time from Home.
            </Text>
            {isLoading && <SkeletonRows count={2} />}
            {error && <ErrorCard error={error} retry={refetch} />}
            {data?.length === 0 && (
              <EmptyState
                message='There are no stores yet. Add one on the web.'
                label='Check again'
                onPress={refetch}
              />
            )}
          </View>
        }
        renderItem={({ item }) => {
          const city = storeCity(item.address);
          const selected = session?.store?._id === item._id;
          return (
            <Pressable
              accessibilityRole='button'
              onPress={() => {
                if (session?.store) router.dismissAll();
                if (!selected) selectStore(item);
              }}
              className={cn(
                'border-border bg-card mb-3 flex-row items-center gap-3 overflow-hidden rounded-[18px] border p-4',
                selected && 'border-foreground border-2',
              )}
            >
              <Tile className={cn(selected && 'bg-yellow')}>
                <Icon
                  as={Shop}
                  className={cn(selected && 'text-accent-foreground')}
                />
              </Tile>
              <View className='min-w-0 flex-1'>
                <Text variant='label' numberOfLines={2}>
                  {item.name}
                </Text>
                <Text variant='hint' numberOfLines={1}>
                  {city ? city + ' · ' : ''}Code {item.code}
                </Text>
              </View>
              {selected ? (
                <Badge className='bg-sky'>
                  <Text numberOfLines={1} className='text-blue'>
                    Last used
                  </Text>
                </Badge>
              ) : (
                <Icon as={ChevronRight} className='text-muted-foreground' />
              )}
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}
