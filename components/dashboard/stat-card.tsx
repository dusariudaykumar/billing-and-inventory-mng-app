import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import React from 'react';

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  icon: React.ReactNode;
  iconBackground: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  icon,
  iconBackground,
}) => (
  <Card className='min-w-0'>
    <CardContent className='p-4 [container-type:inline-size] md:p-6'>
      <div className='flex items-center justify-between gap-2'>
        <p className='text-muted-foreground text-xs font-medium md:text-sm'>
          {label}
        </p>
        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
            iconBackground
          )}
        >
          {icon}
        </div>
      </div>
      {/* Crore totals are 16 characters; the size follows the card's width so they never run out of it. */}
      <h3 className='mt-1 whitespace-nowrap text-[clamp(0.875rem,8.5cqi,1.5rem)] font-bold tabular-nums md:mt-2'>
        {value}
      </h3>
    </CardContent>
  </Card>
);
