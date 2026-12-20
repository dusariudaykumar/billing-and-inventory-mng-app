// Stored stock is kept to the milligram (6 places): finer than any typed quantity, and it drops float noise.
const MILLIGRAMS_PER_UNIT = 1_000_000;
// New input is limited to the gram (3 places).
const GRAMS_PER_UNIT = 1000;

export const STOCK_DECIMALS_MESSAGE =
  'can have at most 3 decimal places (1 gram in KG).';

export const hasAtMostThreeDecimals = (quantity: number) =>
  Math.abs(quantity * GRAMS_PER_UNIT - Math.round(quantity * GRAMS_PER_UNIT)) <
  1e-6;

export const isBelowOneGram = (quantity: number) =>
  Math.round(Math.abs(quantity) * GRAMS_PER_UNIT) === 0;

export const roundToGrams = (quantity: number) =>
  Math.round(quantity * GRAMS_PER_UNIT) / GRAMS_PER_UNIT;

export const toMilligrams = (quantity: number) =>
  Math.round(quantity * MILLIGRAMS_PER_UNIT);

export const roundToMilligrams = (quantity: number) =>
  toMilligrams(quantity) / MILLIGRAMS_PER_UNIT;

/** Whole milligrams of a stored quantity, in an update or $expr. */
export const milligramsOf = (field: string) => ({
  $round: { $multiply: [field, MILLIGRAMS_PER_UNIT] },
});

/** An update-pipeline value for the stock after adding `change`, worked out in whole milligrams. */
export const quantityAfterAdding = (change: number) => ({
  // Adding 0 turns a -0 result into 0.
  $add: [
    {
      $divide: [
        { $add: [milligramsOf('$quantity'), toMilligrams(change)] },
        MILLIGRAMS_PER_UNIT,
      ],
    },
    0,
  ],
});
