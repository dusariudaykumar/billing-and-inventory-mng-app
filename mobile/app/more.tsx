import { ScrollView, Text, View } from 'react-native';
import { Version } from '@/ui/version';
import { router } from 'expo-router';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import FileText from 'lucide-react-native/icons/file-text';
import CircleHelp from 'lucide-react-native/icons/circle-question-mark';
import LogOut from 'lucide-react-native/icons/log-out';
import Store from 'lucide-react-native/icons/store';
import Truck from 'lucide-react-native/icons/truck';
import { SafeAreaView } from 'react-native-safe-area-context';
import { signOut, useSession } from '@/data/session';
import { Button, IconButton } from '@/ui/controls';
import { Divider, ListRow } from '@/ui/list';
import { color, ui } from '@/ui/theme';

export default function More() {
  const session = useSession();
  if (!session?.store) return null;
  const { user, store } = session;
  return (
    <SafeAreaView style={ui.screen}>
      <ScrollView contentContainerStyle={ui.content}>
        <View style={ui.spread}>
          <IconButton label='Back' icon={ArrowLeft} onPress={router.back} />
          <Text style={ui.label}>Account</Text>
          <View style={{ width: 46 }} />
        </View>
        <View style={ui.card}>
          <ListRow
            title={user.name}
            subtitle={user.email}
            leading={
              <View
                style={[
                  ui.tile,
                  { backgroundColor: color.yellow, borderRadius: 21 },
                ]}
              >
                <Text style={ui.label}>
                  {user.name
                    .split(' ')
                    .map((word) => word[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </Text>
              </View>
            }
          />
        </View>
        <Text style={ui.label}>Store</Text>
        <View style={ui.card}>
          <ListRow
            title={store.name}
            subtitle='Tap to switch store'
            onPress={() => router.push('/stores')}
            leading={
              <View style={ui.tile}>
                <Store color={color.text} />
              </View>
            }
            trailing={<ChevronRight color={color.subtle} />}
          />
          <Divider />
          <ListRow
            title='Suppliers'
            subtitle='Who you buy stock from'
            onPress={() => router.push('/suppliers')}
            leading={
              <View style={ui.tile}>
                <Truck color={color.text} />
              </View>
            }
            trailing={<ChevronRight color={color.subtle} />}
          />
          <Divider />
          <ListRow
            title='Shop details on bills'
            subtitle='Change them on the web app.'
            leading={
              <View style={ui.tile}>
                <FileText color={color.text} />
              </View>
            }
          />
        </View>
        <Text style={ui.label}>App</Text>
        <View style={ui.card}>
          <Version />
          <Divider />
          <ListRow
            title='How to make a bill'
            subtitle='A 1-minute guide'
            onPress={() => router.push('/guide')}
            leading={
              <View style={ui.tile}>
                <CircleHelp color={color.text} />
              </View>
            }
            trailing={<ChevronRight color={color.subtle} />}
          />
        </View>
        <Button
          label='Sign out'
          icon={LogOut}
          onPress={signOut}
          variant='danger'
          style={{ marginTop: 12 }}
        />
        <Text style={[ui.hint, { textAlign: 'center' }]}>
          You will need your email and password to sign in again.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
