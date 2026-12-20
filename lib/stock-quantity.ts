// Stock sold in KG is kept to the gram: 3 decimal places.
const UNITS_PER_STOCK_UNIT = 1000;

export const STOCK_DECIMALS_MESSAGE =
  'can have at most 3 decimal places (1 gram in KG).';

export const hasAtMostThreeDecimals = (quantity: number) =>
  Math.abs(
    quantity * UNITS_PER_STOCK_UNIT -
      Math.round(quantity * UNITS_PER_STOCK_UNIT)
  ) < 1e-6;

export const roundStockQuantity = (quantity: number) =>
  Math.round(quantity * UNITS_PER_STOCK_UNIT) / UNITS_PER_STOCK_UNIT;

/** An update-pipeline value for the stock after adding `change`; rounding in the database keeps 1 - 0.8 - 0.2 at exactly 0. */
export const quantityAfterAdding = (change: number) => ({
  $divide: [
    {
      $round: {
        $multiply: [{ $add: ['$quantity', change] }, UNITS_PER_STOCK_UNIT],
      },
    },
    UNITS_PER_STOCK_UNIT,
  ],
});
