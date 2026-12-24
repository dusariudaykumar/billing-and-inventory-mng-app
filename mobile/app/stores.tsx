import { useState } from 'react';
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
import { wrapAfterHyphens } from '@/format';
import { useReloadOnReturn } from '@/data/reload-on-return';
import { selectStore, signOut, useSession } from '@/data/session';
import { ConfirmDialog } from '@/ui/confirm-dialog';
import { EmptyState, ErrorCard, SkeletonRows } from '@/ui/feedback';
import { Tile } from '@/ui/list';
import { SafeAreaView } from '@/ui/tab-screen';

const List = withUniwind(FlashList) as typeof FlashList;

export default function Stores() {
  const session = useSession();
  const { data, isLoading, isFetching, error, refetch } = api.useStoresQuery();
  useReloadOnReturn(refetch);
  const [askingSignOut, setAskingSignOut] = useState(false);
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
            {session?.store ? (
              <Button
                size='icon'
                variant='outline'
                accessibilityLabel='Back'
                onPress={() => router.back()}
              >
                <Icon as={ArrowLeft} size={22} />
              </Button>
            ) : (
              // Before a store is chosen there is no screen to go back to; an arrow here read as Back.
              <Button
                variant='outline'
                size='sm'
                className='min-h-12 self-start'
                onPress={() => setAskingSignOut(true)}
              >
                <Text>Sign out</Text>
              </Button>
            )}
            <Text variant='title' className='text-[26px] leading-[34px]'>
              Which store are you in?
            </Text>
            <Text variant='hint' className='text-[15px] leading-[21px]'>
              Bills, stock and customers are kept separate for each store. You
              can switch any time from Home.
            </Text>
            {isLoading && <SkeletonRows count={2} />}
            {error && (
              <ErrorCard error={error} retry={refetch} isRetrying={isFetching} />
            )}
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
          const selected = session?.store?._id === item._id;
          return (
            <Pressable
              accessibilityRole='button'
              onPress={() => {
                if (session?.store) router.dismissAll();
                if (!selected) selectStore(item);
              }}
              className={cn(
                'border-border bg-card mb-3 gap-2 overflow-hidden rounded-[18px] border p-4',
                selected && 'border-foreground border-2',
              )}
            >
              <View className='flex-row items-center justify-between gap-3'>
                <Tile className={cn(selected && 'bg-yellow')}>
                  <Icon
                    as={Shop}
                    className={cn(selected && 'text-accent-foreground')}
                  />
                </Tile>
                {selected ? (
                  <Badge className='bg-sky'>
                    <Text className='text-blue'>Last used</Text>
                  </Badge>
                ) : (
                  <Icon as={ChevronRight} className='text-muted-foreground' />
                )}
              </View>
              <Text variant='label'>{item.name}</Text>
              <View className='gap-0.5'>
                <Text variant='hint' accessibilityLabel={'Code ' + item.code}>
                  Code {wrapAfterHyphens(item.code)}
                </Text>
                {!!item.address && <Text variant='hint'>{item.address}</Text>}
              </View>
            </Pressable>
          );
        }}
      />
      <ConfirmDialog
        open={askingSignOut}
        title='Sign out?'
        body='You will need your email and password to sign in again.'
        action='Sign out'
        testID='confirm-sign-out'
        onConfirm={() => {
          setAskingSignOut(false);
          signOut();
        }}
        onCancel={() => setAskingSignOut(false)}
      />
    </SafeAreaView>
  );
}
