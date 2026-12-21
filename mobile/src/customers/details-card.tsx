import { View } from 'react-native';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Text } from '@/components/ui/text';
import type { CustomerDetails } from '@/data/types';
import { displayPhone } from './contact';

export function DetailsCard({ customer }: { customer: CustomerDetails }) {
  const facts = [
    { label: 'Business name', value: customer.companyName },
    { label: 'Contact person', value: customer.name },
    { label: 'Phone', value: customer.phone && displayPhone(customer.phone) },
    { label: 'Email', value: customer.email },
    { label: 'Address', value: customer.address },
    { label: 'Customer since', value: customer.customerSince },
  ].filter((fact) => !!fact.value);
  return (
    <>
      <Text variant='heading' className='text-lg'>
        Details
      </Text>
      <Card>
        {facts.map((fact, index) => (
          <View key={fact.label}>
            {index > 0 && <Separator />}
            <View className='gap-0.5 px-4 py-3'>
              <Text variant='hint'>{fact.label}</Text>
              <Text>{fact.value}</Text>
            </View>
          </View>
        ))}
      </Card>
    </>
  );
}
