import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import FileText from 'lucide-react-native/icons/file-text';
import CircleHelp from 'lucide-react-native/icons/circle-question-mark';
import LogOut from 'lucide-react-native/icons/log-out';
import Store from 'lucide-react-native/icons/store';
import Truck from 'lucide-react-native/icons/truck';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { signOut, useSession } from '@/data/session';
import { ListRow, Tile } from '@/ui/list';
import { SafeAreaView } from '@/ui/tab-screen';
import { Version } from '@/ui/version';

export default function More() {
  const session = useSession();
  if (!session?.store) return null;
  const { user, store } = session;
  const chevron = <Icon as={ChevronRight} className='text-muted-foreground' />;
  return (
    <SafeAreaView className='bg-background flex-1'>
      <ScrollView contentContainerClassName='gap-4 p-5'>
        <View className='flex-row items-center justify-between gap-2'>
          <Button
            size='icon'
            variant='outline'
            accessibilityLabel='Back'
            onPress={() => router.back()}
          >
            <Icon as={ArrowLeft} size={22} />
          </Button>
          <Text variant='label'>Account</Text>
          <View className='w-[46px]' />
        </View>
        <Card>
          <ListRow
            title={user.name}
            subtitle={user.email}
            leading={
              <Tile className='bg-yellow rounded-full'>
                <Text variant='label'>
                  {user.name
                    .split(' ')
                    .map((word) => word[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </Text>
              </Tile>
            }
          />
        </Card>
        <Text variant='label'>Store</Text>
        <Card>
          <ListRow
            title={store.name}
            subtitle='Tap to switch store'
            onPress={() => router.push('/stores')}
            leading={
              <Tile>
                <Icon as={Store} className='text-body' />
              </Tile>
            }
            trailing={chevron}
          />
          <Separator />
          <ListRow
            title='Suppliers'
            subtitle='Who you buy stock from'
            onPress={() => router.push('/suppliers')}
            leading={
              <Tile>
                <Icon as={Truck} className='text-body' />
              </Tile>
            }
            trailing={chevron}
          />
          <Separator />
          <ListRow
            title='Shop details on bills'
            subtitle='Change them on the web app.'
            leading={
              <Tile>
                <Icon as={FileText} className='text-body' />
              </Tile>
            }
          />
        </Card>
        <Text variant='label'>App</Text>
        <Card>
          <Version />
          <Separator />
          <ListRow
            title='How to make a bill'
            subtitle='A 1-minute guide'
            onPress={() => router.push('/guide')}
            leading={
              <Tile>
                <Icon as={CircleHelp} className='text-body' />
              </Tile>
            }
            trailing={chevron}
          />
        </Card>
        <Button variant='destructive' onPress={signOut} className='mt-3'>
          <Icon as={LogOut} size={22} />
          <Text>Sign out</Text>
        </Button>
        <Text variant='hint' className='text-center'>
          You will need your email and password to sign in again.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
