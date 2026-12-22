const toPaise = (rupees: number) => Math.round(rupees * 100);

// The phone app's rule (mobile/src/bill/draft.ts lineAmount), also checked by the server on every save:
// a service with no quantity costs its price; other lines are whole paise × thousandths of a unit, so ₹399 × 0.205 is ₹81.80.
export const getLineAmountPaise = (line: {
  sellingPrice: number;
  quantity: number;
  isCustomService?: boolean;
}) => {
  const pricePaise = toPaise(line.sellingPrice);
  if (line.isCustomService && line.quantity === 0) return pricePaise;
  const quantityThousandths = Math.round(line.quantity * 1000);
  return Math.round((pricePaise * quantityThousandths) / 1000);
};

export const getLineAmount = (line: Parameters<typeof getLineAmountPaise>[0]) =>
  getLineAmountPaise(line) / 100;

export const getBillTotals = (lineAmounts: number[], discount: number) => {
  const subtotalPaise = lineAmounts.reduce(
    (sum, amount) => sum + toPaise(amount),
    0
  );
  return {
    beforeDiscountTotalAmount: subtotalPaise / 100,
    afterDiscountTotalAmount: (subtotalPaise - toPaise(discount)) / 100,
  };
};
