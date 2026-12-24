# Test IDs the app must expose

Flows find almost everything by its visible text (see `copy.md`). A `testID` is needed only where visible text cannot pick one element. On Android, React Native gives `testID` to the accessibility node as its resource id; Maestro reads it with `id:`.

## 1. Every labelled text input: `input-<label>`

The label is the field's visible label in kebab case, without punctuation. One rule, set once in the shared form field component, so screens add nothing.

Why: the label and its input carry the same text, and tapping the label does not focus the input.

| Screen | Label | testID |
|---|---|---|
| Sign in | Email / Password / Full name | `input-email`, `input-password`, `input-full-name` |
| Item form (create, edit, mid-bill) | Item name / Selling price / Buying price | `input-item-name`, `input-selling-price`, `input-buying-price` |
| Item form | Pieces in stock now / KG in stock now | `input-pieces-in-stock-now`, `input-kg-in-stock-now` |
| Customer and supplier forms | Business name / Contact person / Phone / Email (optional) | `input-business-name`, `input-contact-person`, `input-phone`, `input-email-optional` |
| Line price sheet | Price on this bill / How many / How many KG | `input-price-on-this-bill`, `input-how-many`, `input-how-many-kg` |
| Custom item sheet | Name / Price / How many | `input-name`, `input-price`, `input-how-many` |
| Service sheet | Service name / Price | `input-service-name`, `input-price` |
| Check step sheets | Discount on this bill / Vehicle number / Note / Invoice number | `input-discount-on-this-bill`, `input-vehicle-number`, `input-note`, `input-invoice-number` |
| Payment sheet | Received now | `input-received-now` |
| Change stock sheet | Quantity | `input-quantity` |

Search boxes need no ID: flows tap their placeholder (`copy.md`), and every search box has a "Clear search" button that empties it so the placeholder shows again.

## 2. The confirm button of a delete dialog: `confirm-delete-<thing>`

Why: every confirm dialog's action button says only "Delete".

| Dialog | testID |
|---|---|
| Delete bill | `confirm-delete-bill` |
| Delete item | `confirm-delete-item` |
| Delete customer | `confirm-delete-customer` |
| Delete supplier | `confirm-delete-supplier` |
| Discard changes | `confirm-discard` |

## 3. Accessibility labels the flows rely on

Not test IDs, but flows find these by their label, so keep them:

- Skeleton rows: `accessibilityLabel="Loading"` on the skeleton block.
- Home header: the account button `accessibilityLabel="More"`; the store name is a button with the store name as text.
- Search boxes: a clear button with `accessibilityLabel="Clear search"`.
- Stock list of a bill: `Add <item name>`; once on the bill, `Fewer <item name>` and `More <item name>` for pieces (at 1 the minus is `Remove <item name>`), or `Change <item name>, <quantity>` for a measured item.
- Bottom tabs: the visible labels Home, Bills, Stock, Customers.

## Notes

- `index:` is used in three places only, where the order is part of the requirement: the first "Add stock" on Home (lowest stock first), the first "Take payment" on customer detail (newest bill with a due first), and "Clear search" (the icon in the box comes before the empty-state button).
- The PR #3 and PR #4 builds have no test IDs yet. The shared sign-in step falls back to field order for those two builds only; every other flow uses the IDs and fails on a build without them.
