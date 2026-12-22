import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Tile } from '@/ui/list';
import { SafeAreaView } from '@/ui/tab-screen';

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
    <SafeAreaView className='bg-background flex-1'>
      <ScrollView contentContainerClassName='gap-4 p-5'>
        <Button
          size='icon'
          variant='outline'
          accessibilityLabel='Back'
          onPress={() => router.back()}
        >
          <Icon as={ArrowLeft} size={22} />
        </Button>
        <Text variant='title'>How to make a bill</Text>
        {steps.map(([title, body], index) => (
          <View key={title} className='flex-row items-start gap-3'>
            <Tile className='bg-yellow rounded-full'>
              <Text variant='heading' className='text-accent-foreground'>
                {index + 1}
              </Text>
            </Tile>
            <View className='flex-1 gap-1'>
              <Text variant='label'>{title}</Text>
              <Text textBreakStrategy='balanced'>{body}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
