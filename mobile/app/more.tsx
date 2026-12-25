import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import FileText from 'lucide-react-native/icons/file-text';
import CircleHelp from 'lucide-react-native/icons/circle-question-mark';
import LogOut from 'lucide-react-native/icons/log-out';
import Store from 'lucide-react-native/icons/store';
import Truck from 'lucide-react-native/icons/truck';
import UserPlus from 'lucide-react-native/icons/user-plus';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import { signOut, useSession } from '@/data/session';
import type { Store as StoreDetails } from '@/data/types';
import { displayPhone } from '@/customers/contact';
import { initials } from '@/format';
import { AddUserSheet } from '@/more/add-user-sheet';
import { ThemeSetting } from '@/more/theme-setting';
import { ListRow, Tile } from '@/ui/list';
import { SafeAreaView } from '@/ui/tab-screen';
import { Version } from '@/ui/version';

export default function More() {
  const session = useSession();
  const [addingUser, setAddingUser] = useState(false);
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
          <View className='w-12' />
        </View>
        <Card>
          <ListRow
            title={user.name}
            subtitle={<EmailText email={user.email} />}
            leading={
              <Tile className='bg-yellow rounded-full'>
                <Text variant='label' className='text-accent-foreground'>
                  {initials(user.name)}
                </Text>
              </Tile>
            }
          />
          <Separator />
          <ListRow
            title='Add a user'
            subtitle='Make a sign-in for a worker'
            onPress={() => setAddingUser(true)}
            leading={
              <Tile>
                <Icon as={UserPlus} className='text-body' />
              </Tile>
            }
            trailing={chevron}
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
            subtitle={<ShopDetails store={store} />}
            leading={
              <Tile>
                <Icon as={FileText} className='text-body' />
              </Tile>
            }
          />
        </Card>
        <Text variant='label'>App</Text>
        <Card>
          <ThemeSetting />
          <Separator />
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
        <Text variant='hint' textBreakStrategy='balanced' className='text-center'>
          You will need your email and password to sign{'\u00A0'}in{'\u00A0'}again.
        </Text>
      </ScrollView>
      <AddUserSheet open={addingUser} onClose={() => setAddingUser(false)} />
    </SafeAreaView>
  );
}

function ShopDetails({ store }: { store: StoreDetails }) {
  const phone = store.contactDetails?.phone;
  const address = store.address?.trim();
  const email = store.contactDetails?.email?.trim();
  if (!address && !phone && !email)
    return <Text variant='hint'>No address or phone saved for this store.</Text>;
  return (
    <View>
      {!!address && <Text variant='hint'>{address}</Text>}
      {!!phone && <Text variant='hint'>{displayPhone(phone)}</Text>}
      {!!email && <EmailText email={email} />}
    </View>
  );
}

// Android breaks an email at any dot; as two pieces it breaks only after the @, and only when it must.
function EmailText({ email }: { email: string }) {
  const at = email.lastIndexOf('@');
  if (at === -1) return <Text variant='hint'>{email}</Text>;
  return (
    <View accessible accessibilityLabel={email} className='flex-row flex-wrap'>
      <Text variant='hint'>{email.slice(0, at + 1)}</Text>
      <Text variant='hint'>{email.slice(at + 1)}</Text>
    </View>
  );
}
