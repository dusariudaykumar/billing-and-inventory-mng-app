import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import { SafeAreaView } from 'react-native-safe-area-context';
import { IconButton } from '@/ui/controls';
import { color, ui } from '@/ui/theme';

const steps = [
  [
    'Add items',
    'On Home or Bills, tap New bill. Choose items, set the quantity and check the price. You can bill more than the stock shown.',
  ],
  [
    'Choose a customer',
    'Search by name or phone. For a new customer, enter their business and contact details.',
  ],
  [
    'Check the bill',
    'Check the invoice number, date and total. Add a discount or note if needed. Tap Generate invoice once.',
  ],
  [
    'Record a payment',
    'If the customer paid, tap Take payment. Enter the amount and choose how they paid. You can also do this later.',
  ],
  [
    'Share the invoice',
    'Send the saved invoice on WhatsApp, save the PDF or print it.',
  ],
];

export default function Guide() {
  return (
    <SafeAreaView style={ui.screen}>
      <ScrollView contentContainerStyle={ui.content}>
        <IconButton icon={ArrowLeft} label='Back' onPress={router.back} />
        <Text style={ui.title}>How to make a bill</Text>
        {steps.map(([title, body], index) => (
          <View key={title} style={[ui.row, { alignItems: 'flex-start' }]}>
            <View
              style={[
                ui.tile,
                { backgroundColor: color.yellow, borderRadius: 21 },
              ]}
            >
              <Text style={ui.heading}>{index + 1}</Text>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={ui.label}>{title}</Text>
              <Text style={ui.body}>{body}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
