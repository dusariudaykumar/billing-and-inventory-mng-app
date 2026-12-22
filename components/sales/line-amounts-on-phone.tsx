import { currencyFormat } from '@/helpers/currency-format';

interface LineAmountsOnPhoneProps {
  units: string;
  rate: number;
  amount: number;
}

// The Unit, Rate and Amount columns are hidden on a phone, so the line shows them under its name.
export const LineAmountsOnPhone = ({
  units,
  rate,
  amount,
}: LineAmountsOnPhoneProps) => (
  <div className='text-muted-foreground mt-1 text-xs md:hidden'>
    <p>
      {units} · {currencyFormat(rate)}
    </p>
    <p className='whitespace-nowrap text-sm font-medium text-gray-900'>
      {currencyFormat(amount)}
    </p>
  </div>
);
