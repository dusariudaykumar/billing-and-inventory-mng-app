import { Text, View } from 'react-native';
import { ui } from '@/ui/theme';
import { initials } from './words';

export function Avatar({ name }: { name: string }) {
  return (
    <View style={[ui.tile, { borderRadius: 21 }]}>
      <Text style={ui.label}>{initials(name)}</Text>
    </View>
  );
}
