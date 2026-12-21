import { type ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView as RNSafeAreaView } from 'react-native-safe-area-context';
import { withUniwind } from 'uniwind';
import Plus from 'lucide-react-native/icons/plus';
import { router } from 'expo-router';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';

export const SafeAreaView = withUniwind(RNSafeAreaView);

// Room under the last row so its buttons sit above the floating action button.
export const fabClearance = 'pb-28';

export function newBill() {
  router.push('/bill/new');
}

export function TabScreen({
  children,
  label,
  onPress,
}: {
  children: ReactNode;
  label: string;
  onPress: () => void;
}) {
  return (
    <SafeAreaView edges={['top']} className='bg-background flex-1'>
      {children}
      <View className='absolute right-4 bottom-4'>
        <Button size='fab' onPress={onPress}>
          <Icon as={Plus} size={22} className='text-primary-foreground' />
          <Text numberOfLines={1}>{label}</Text>
        </Button>
      </View>
    </SafeAreaView>
  );
}
