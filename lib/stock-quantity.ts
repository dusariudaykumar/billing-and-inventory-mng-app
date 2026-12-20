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

export const isBelowOneGram = (quantity: number) =>
  Math.round(Math.abs(quantity) * UNITS_PER_STOCK_UNIT) === 0;

// Summing old float quantities leaves noise such as 5e-17 where the true change is 0.
export const isNegligibleStockChange = (quantity: number) =>
  Math.abs(quantity) < 1e-7;

/** Whole grams of a stored quantity, so stock saved before rounding (0.19999999999999996) counts as 200 g. */
export const gramsOf = (field: string) => ({
  $round: { $multiply: [field, UNITS_PER_STOCK_UNIT] },
});

export const toGrams = (quantity: number) =>
  Math.round(quantity * UNITS_PER_STOCK_UNIT);

/** An update-pipeline value for the stock after adding `change`; rounding in the database keeps 1 - 0.8 - 0.2 at exactly 0. */
export const quantityAfterAdding = (change: number) => ({
  // Adding 0 turns a rounded -0 into 0.
  $add: [
    {
      $divide: [
        {
          $round: {
            $multiply: [{ $add: ['$quantity', change] }, UNITS_PER_STOCK_UNIT],
          },
        },
        UNITS_PER_STOCK_UNIT,
      ],
    },
    0,
  ],
});
