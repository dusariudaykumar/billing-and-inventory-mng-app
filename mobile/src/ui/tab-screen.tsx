import { type ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import Plus from 'lucide-react-native/icons/plus';
import { router } from 'expo-router';
import { Button } from './controls';
import { ui } from './theme';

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
    <SafeAreaView edges={['top']} style={ui.screen}>
      {children}
      <Button
        icon={Plus}
        label={label}
        onPress={onPress}
        variant='fab'
        style={{ position: 'absolute', right: 16, bottom: 16 }}
      />
    </SafeAreaView>
  );
}
