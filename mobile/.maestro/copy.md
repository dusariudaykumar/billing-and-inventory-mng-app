# Copy the flows assert, per screen

Builders use these words exactly. Where the spec (`spec/html/*.html`) has the copy, this file repeats it. Where it has none, the line is marked **(decided)**; most of those reuse wording a builder already wrote, so nothing changes for them. `<…>` is a value. Example values are the seed's (`$SRD_TOOLS/seed.mjs`, store Pedda Amberpet).

## Formats (every screen)

- Money: `₹` with Indian grouping, no decimals when whole: `₹1,59,480`, `₹57,880`, `₹5,740`; two decimals only when there are paise: `₹12.50`. The invoice PDF always shows two decimals: `₹8,100.00`.
- A negative discount line: `− ₹400` (minus sign U+2212, a space, then the amount).
- Quantities: pieces are whole numbers. KG takes up to 3 decimals and shows without trailing zeros or float noise: `2.5`, `2.425`, `0.2`, never `2.4250` or `2.4249999`.
- Number rule, every typed amount and quantity: commas and outer spaces are ignored (`1,250` is 1250). Refusals: `Enter an amount.` / `Enter a quantity.`, `Enter numbers only.`, `The amount cannot be less than zero.` / `The quantity cannot be less than zero.`, `Enter an amount above zero.` / `Enter a quantity above zero.`, `Use at most 2 digits after the point.` (3 for quantities not in pieces), `Pieces must be a whole number.`, `That amount is too large to save.`
- Units shown: `pcs` for Piece and pcs, `KG` for KG and kg (any case), anything else as stored (`L`, `m`, `can`).
- Phone numbers: two groups of five digits: `98765 43210`.
- Dates: `13 Nov` in rows; day headers `Today`, `Yesterday`, else a label that contains `<D Mon>` (spec `Monday, 14 Dec`; PR #4's `Mon, 14 Dec, 2026` also passes); Home date `<Weekday>, <D Month>` (`Sunday, 20 December`). All dates in Asia/Kolkata.
- Status words, everywhere (chips, rows, totals, payment result): `Paid`, `Partly paid`, `Not paid`. Never `Partially Paid` or `Unpaid`.
- Counts: `1 bill`, `2 bills`; `1 line`, `2 lines`; `1 item`, `3 items`.
- Customer names on Home, Bills and bill detail: the business name (`Balaji Borewells`), not the contact person (`Balaji Naidu`).

## Dialogs (every screen)

- A confirm dialog has a question title, at most two short body sentences, then `Cancel` and one action verb (`Delete`, `Discard`).
- A sheet with unsaved changes asks before Back or Close (X) closes it: `Discard changes?` with no body, `Cancel`, `Discard` (`testID confirm-discard`). Swipe down and a tap outside do nothing.

## Errors (every screen)

| When | Sentence | Action |
|---|---|---|
| No network | `Could not reach the server. Check your connection and try again.` | `Retry` |
| Server answers 503 | `The server is unavailable. Please try again.` | `Retry` |
| Server answers 409 on a save | `This was changed on another device. Check the newer details and save again.` (then the screen shows the newer data) | none |
| Server answers 401 | Sign-in screen shows `Please sign in again` and `For safety you are signed out every 7 days.` with the email filled in | sign in |
| Any other server error | the server's `message`, as is; with no message: `The server could not finish this. Try again.` | `Retry` where a retry makes sense |

Loading: skeleton rows with `accessibilityLabel="Loading"`.

## Sign in

- `SRD Billing`, `Bills, stock and dues for every SRD store.` (`SRD store` never breaks, so flows match the space with `.`)
- Fields `Email`, `Password` with `Show` / `Hide`; button `Sign in`.
- An email with no `@` or no domain: `Enter a valid email address.` under `Email`, before sending.
- `Forgot password? Ask the owner to reset it.`, `You stay signed in on this phone for 7 days.`
- No sign-up on this screen **(decided: a signed-in user adds accounts from More, `Add a user`)**. Email has the keyboard's Next key, Password has Done.
- Server sentences shown as is (the server answers one sentence for an unknown email and a wrong password: `Email or password is wrong.`).

## Store picker

- Before a store is chosen, a `Sign out` button at the top asks `Sign out?`, `You will need your email and password to sign in again.`, with `Cancel` and `Sign out` **(decided, VA1-025)**. After a store is chosen, the top button is `Back`.
- `Which store are you in?`
- `Bills, stock and customers are kept separate for each store. You can switch any time from Home.`
- Card: store icon with `Last used` (current store) or a chevron on the top line; the full store name below it; then `Code <code>` (`Code SRD-01`); then the full address. Nothing is cut **(decided, AU009 and AU010)**.

## Home

- Header: store name (a button that opens the picker), account button `More`; date line `Sunday, 20 December`.
- To collect card: `To collect`, `₹57,880` (paise smaller and grey; the amount shrinks to keep them, and only when the whole figure does not fit at the smallest size it shows whole rupees, rounded half up), `8 customers`, `See who owes` **(decided: no Take payment button on the card; payments start from a bill or a customer)**.
- Today card **(decided, from U2 fix 1)**: `Today`, `1 bill`, `₹5,740` (bills by invoice date, today in India).
- `Sales in December`, `4 bills`, `₹19,490`, `₹7,340 more than November` in whole rupees with an up or down arrow (or `less than`, or `Same as November`; the words after the amount never break, so flows match them with `.`); chart month labels `Jul` … `Dec`. **(decided: the full month name, as in the title `Sales in December`; the dashboard API gives `Nov`, so the app maps it)**
- `Running low`, `All stock` (opens the complete Stock list); rows lowest first: `Coupling sleeve R32`, `₹780 each`, `Out` (`600.25 pcs short` below zero, in red); tapping a row opens `Change stock` (no `Add stock` label, per the design). Empty: `No items are running low.`
- `Collect from`, `All dues`; rows: business name, `3 bills` (bills with dues), due `₹9,170 due`.
- A refresh that fails while figures are shown: `Showing figures from 4:33 pm. Could not reach the server.` with `Retry`; when the server answered with an error, the second part is that error's own sentence (`The server is unavailable. Please try again.` for 503) (the date is added when the figures are from an earlier day).
- `Recent bills`, `All bills`; rows: business name, `#0030 · <date or time>`, total, status word.
- `All time` **(decided, H7)**: `Revenue` `₹1,59,480`, `Customers` `12`, `Items` `25`, then `Paid` `₹84,200`, `Partly paid` `₹43,750`, `Not paid` `₹31,530`.
- Floating button `New bill`: the label at the top of Home, the plus icon only while Home is scrolled.

## More

- `Account`: name `Review Owner`, email `review@example.test`.
- `Store`: store name, `Tap to switch store`.
- `Account` also has `Add a user`, `Make a sign-in for a worker`: a sheet `Add a user` with `Name`, `Email`, `Password` (`Show` / `Hide`), buttons `Cancel` and `Add user`. Empty name: `Enter a name.`; bad email: `Enter a valid email address.`; empty password: `Enter a password.`; server refusals shown as is: `This email already has a sign-in. Use another email.` and `This email is not approved yet. Ask the owner to approve it, then try again.` Success: toast `User added. They can sign in now.`
- `Shop details on bills`, then the store's address, phone and email, each on its own line; with none saved: `No address or phone saved for this store.`
- `App`: `Theme` with `System`, `Light`, `Dark` (one is always selected; `System` follows the phone; the choice stays after sign out). Then `Version 1.0.0` **(decided: the full version name; the spec's "1.0" was a mock)**, then one of: `Checking for updates…`, `Up to date`, `Update available`, `Could not check for updates. Try again later.` / `Could not check for updates. Check your connection and try again.` / `The update check took too long. Check your connection and try again.` / `The update file is damaged. Try again later.` Never `Update available` together with a check error. More checks the update file every time it opens **(decided)**.
- Update offer: `Download version <name>. Allow installation if Android asks, then tap Install or Update.`, button `Download update`. A failed download: `Could not download the update. Try again later.`; a lost connection: `Could not download the update. Check the internet connection and try again.`; an installer that does not open: `Could not open the installer. Try again.`; a slow one: `The update download took too long. Check your connection and try again.`; an empty file: `The update file is empty. Try again later.` A missing version file shows `Could not check for updates. Try again later.` The spec's "Updates install by themselves" is not used (Android always asks).
- `How to make a bill`, `A 1-minute guide`.
- `Suppliers`, `Who you buy stock from` (U4b).
- Button `Sign out`, line `You will need your email and password to sign in again.` (the last three words never break, so flows match them with `.`) No confirm sheet **(decided: the spec has none)**.

## How to make a bill (guide)

Title `How to make a bill`; steps `Add items`, `Choose a customer`, `Check the bill`, `Record a payment`, `Share the invoice` (PR #3 wording).

## Bills tab

- Title `Bills`; search placeholder `Bill number, name or phone` (`Search bills` at text size 1.4 and up); clear button `Clear search`.
- Day header: label and day total (`Today` `₹5,740`; `Monday, 14 Dec` `₹5,750`). During a search the total still covers every bill of that day: `All bills today ₹5,740`, `All bills yesterday ₹5,740`, `All bills that day ₹5,750`. The total moves under the label, on the right, when both do not fit; the amount never splits from itself.
- Row, two lines: business name (up to 2 lines) and total; when the name would wrap badly beside the total (more than 2 lines, a word broken, or one lone word on line 1), the name takes the full width and the total goes under it, on the right; then `#0030 · 2 items` (lines, services included) and the status chip; a partly paid row's chip is `₹1,020 due`. A search that matched the customer's phone shows it after the number: `#0002 · 98765 00001 · 1 item`. The detail drops `· 2 items`, then the phone, whole, when it does not fit.
- Empty: `No bills yet.` (the floating `New bill` is the one add button); no match: `No bills match your search.` (the X in the box clears it). A bill whose customer was deleted: `Customer deleted` in grey. Offline with bills shown: `Showing bills from <time>. Could not reach the server.` with `Retry`.
- Floating button: the plus icon only; its spoken name is `New bill`.

## Bill detail

- Title `Bill #0011`; status word; total; `₹4,900 due`; a date line that contains `24 Aug` (spec `24 Aug, 10:22 pm`).
- Customer: business name, then under it, full width, `Owes ₹4,270 on 2 other bills` (their dues on other bills); when none: `No other dues` **(decided: PR #4 wording; clearer than the spec mock, whose numbers mixed this bill in)**.
- Customer deleted: the card shows their name with `Customer deleted` under it in grey, and does not open their page (a card `Customer deleted` alone when the record is gone).
- Lines: full name, never cut (the amount goes under it, on the right, when the name would wrap badly beside it), `₹3,200 × 2 pcs` (price × quantity, then the unit), amount; a service line: `Service · ₹150 × 4`. Flows accept the unit or not after the quantity.
- `Subtotal`, `Discount` `− ₹400`, `Total`, `Paid` (no method: the bill keeps only the last one, which is wrong for mixed payments; hidden when nothing is paid), `Balance due`. When any of these has paise, all show paise. An amount that does not fit beside its label goes to the next line, on the right.
- Vehicle: value `TG 08 M 4521` above `Vehicle number`. Note when present.
- Rows `Edit bill` / `Change items, prices or customer`; `Delete bill` / `Items go back to stock` (no hint when the bill has only service or custom lines).
- Buttons `Send`, `Take payment` (hidden when paid), always one row; no icons at text size 1.4 and up.

## Delete bill dialog (spec States "Delete a bill")

- Title `Delete bill #0028?` **(decided by the owner, 21 Dec: one body sentence, no lists)**.
- Body, by case: stock lines and a due `Its items go back to stock, and the customer's due goes down by ₹6,380. You cannot undo this.`; stock lines, nothing due `Its items go back to stock. You cannot undo this.`; no stock lines, a due `The customer's due goes down by ₹6,380. You cannot undo this.`; neither `You cannot undo this.`
- Buttons `Cancel`, `Delete` (`testID confirm-delete-bill`). A failed delete shows its error in the dialog with `Retry`.
- After: toast `Bill deleted. Stock updated.` (`Bill deleted.` for a bill of only service or custom lines); when another device deleted it first: `This bill was deleted.`

## New bill, step 1: items

- Header `New bill`, `#0031` (last invoice number + 1).
- Two views: the bill, and the stock list. A bill with no lines opens on the stock list; a bill with lines, and every return from another step, opens on the bill.
- Bill view: a button `Find or add an item` that looks like the search box and opens the stock list with the keyboard up; then the buttons below; then `On this bill`.
- Stock list: search label `Search stock`, placeholder `Find or add an item`, `Clear search`. The search stays after an add and clears when the list closes. Android Back returns to the bill when it has lines.
- Buttons `New item to stock`, `Custom item`, `Service` (outline, icon and label; one row that scrolls sideways, the next button partly visible). They hide in the stock list while a search is typed. Saving any of the three, or `View bill` after adding from stock, shows the bill with the newest line in view; only new lines are highlighted.
- Stock rows, under `Add from stock` when nothing is searched: name with `Add` beside it; below, full width: `₹2,750 · 3 pcs left`, `₹780 · 0 pcs in stock` at zero, or `₹780 · 6 pcs short` (red) below zero (no unit when the item has none). Tapping a row adds one. An item on the bill keeps its place: `Add` becomes the stepper (minus at 1 removes the line), or for a measured item a button with its quantity (`1.5 KG`) that opens the line sheet; tapping the row also opens the sheet. That row shows the price on the bill, and `1 pcs short after this bill.` (amber) in place of the stock count when the bill takes more than the stock has.
- `No stock item matches “<search>”.` with `New item to stock` only when the server finds nothing; an empty store shows `No items in stock yet.`
- Empty bill: `Nothing on this bill yet. Add items from stock, a custom item or a service.`
- `On this bill`, `Tap a line to change price`. Line: name, `₹2,750 × 4 =`, `₹11,000`; a measured item keeps its unit: `₹9,200.50 × 3.125 m`.
- Removing a line (swipe left, or `Remove from bill`) shows `Line removed.` with `Undo` above the footer for five seconds. Undo puts the line back in its place; a tap just after the bar leaves does nothing. While the bar shows, adding the same stock item again is the same as Undo. Opening New bill with an unsaved bill shows `Unsaved bill restored.` with `Start over` in the same bar.
- Quiet note under a line above stock: `1 pcs short after this bill.` (amber), then `You can still make this bill. Fix the stock count later in Stock.` It never blocks. Piece lines have a stepper; measured lines show their count with the unit (`1.5 KG`).
- Footer: a total row `2 lines` `₹14,200` above a full-width `Next` **(decided in UI3: also when a customer is already chosen; editing a bill shows `Done`)**. In the stock list the button is `View bill`; with the keyboard open the footer is one row above it: lines and total on the left, `View bill` on the right.

## Line price sheet

- Title `Change this line`; name; `34 pcs in stock · usual price ₹1,850`.
- `Price on this bill`; `Back to usual ₹1,850` (shown when the price differs).
- `How many` (`How many KG` for KG items).
- Switch `Make ₹1,900 the usual price`; text `Stock price changes from ₹1,850 to ₹1,900 when the invoice is made. Leave this off for a one-time price.`
- `Line total` `₹3,800` (not on a service); button `Update line`; text action `Remove from bill` (red, under the total, existing lines only).
- Typed rupees are grouped as typed (`1,550.75`). With typed changes, swipe down and tap outside do nothing; Back and Close ask `Discard changes?`.
- On step 3, a line with a new usual price shows `new usual price`.

## Custom item sheet (decided; spec has none)

Title `Custom item`; fields `Name` (placeholder `Item name`), `Price`, `How many`; button `Add to bill`. The line shows the chip `Custom item` and the stepper. Saved as the web's custom line: `isCustomService: true`, units `Piece`, the quantity.

## Service sheet (decided; spec has none)

Title `Service`; fields `Service name` (placeholder `Bit grinding`), `Price`; button `Add to bill`. The line shows the chip `Service` and its price, no stepper. Saved as the web's service: `isCustomService: true`, quantity 0, amount = price. A saved custom line with quantity 0 shows `Service`, above 0 `Custom item`.

## New item while billing

Title `New item`; `Goes into stock and onto this bill.`; the shared item form fields; button `Add to stock and bill`.

## Step 2: customer

- `2 lines on this bill`, `₹14,200`.
- `New customer`, `Add them and use them on this bill`.
- Search placeholder `Name or phone number` **(decided: same as the Customers tab, because search covers phones)**.
- `Recent customers` (customers of the latest bills); row: business name, `98765 99001 · ₹6,380 due` or `98765 20202 · no dues`; when phone and due do not fit on one line, the due moves to its own line. While the search has the keyboard, the bill summary hides and matches come before `New customer`.
- New customer sheet: the shared customer form; button `Save and use on this bill`.
- A new bill whose customer was deleted (on the website, or before a restored bill came back): Next and Generate open this step with `Ram was deleted. Choose another customer for this bill.` in red at the top. On the check step the customer card says `Customer deleted` in red instead of what they owe.

## Step 3: check

- Customer card: initials with `Change` under them; the full name; phone (when there is one); `Already owes ₹9,170`, `Owes nothing`, or on Edit bill `Owes ₹9,170 in total`.
- `Items`, `Add more`; lines as on bill detail.
- Rows that open a one-field sheet with a `Done` button: `Discount` (field `Discount on this bill`), `Vehicle number`, `Invoice date` (value `Today, 20 Dec`), `Note` (`Optional, kept with the bill`; field help `Kept with the bill. Not printed.`), `Invoice number` (value `#0031`, editable; sheet title `Change invoice number`). A discount above the subtotal shows `The discount cannot be more than the subtotal, ₹14,200.`
- `Subtotal`, `Discount` `− ₹400`, `Total`. Edit bill: while no line and no discount has changed, `Total` is the bill's saved total and `Subtotal` is that total plus the discount; after a change both come from the lines.
- Button `Generate invoice · ₹6,500`; when the amount does not fit in the button, a `Total` `₹10,00,04,800.25` row shows above it and the button reads `Generate invoice`. Line `Stock goes down now. You can take payment next, or later.` (Edit bill: `Save changes`, `Stock moves only if you changed the items.`)

## Generate failed

- No reply came (no connection, a lost reply, or the server's 504 deadline): `Invoice not confirmed`, the error's own sentence, then `If the invoice was made, Try again opens it and never makes a second one. Your bill is still here.` Edit bill: `Changes not confirmed`, the error's sentence, then `Your changes are still here.` **(decided)** While the result is unknown the edit stays as sent (each save has its own request key, and Try again sends the same one); a tap on a line or a field shows `Changes not confirmed` / `The last save got no reply, so your changes may already be saved. Try again saves them once. Your changes are still here.`
- Once a save is not confirmed, it stays so until a reply settles it (a save, an already-saved reply, or the server refusing the bill). A 503 or 500 on `Try again` keeps the title, with `The server did not answer, so it is still not known whether the invoice was made.` (Edit bill: `… whether your changes were saved.`) in place of the error's sentence. **(decided)**
- `Invoice not made` (Edit bill: `Changes not saved`) only when the server refused or was not reached; 503: `The server is unavailable. Your bill is still here. Trying again is safe.` **(decided)**
- Buttons `Try again` (same request ID after no reply), `Back to bill`.
- Item removed on another device: the server's `Grinding cup was removed from stock. Reload.`; that line offers `Remove` and `Replace` **(decided)**.

## Bill saved

- `Done` (fixed at the top); `Invoice #0031 is ready` (the number shows at once, before the invoice loads); the customer name; `₹14,000` with `Not paid yet` beside it (or the status word after a payment).
- `Getting paid now?`, `Take it before you send, so the invoice shows it.`, `Take payment`.
- `Print`; `Other apps` under the payment card. Fixed at the bottom, always in view: `Send on WhatsApp`, `Sends the invoice PDF to 98765 43210`, then `Start next bill`.
- No stock or price box. Only when a new usual price fails to save: an error card `The usual price of Drill rod 6 ft did not change. <reason>` with `Retry`.
- A send failure shows above `Send on WhatsApp` in the bottom bar.

## Payment sheet

- Title `Take payment` with `Invoice #0011` under it; the business name on its own line, whole (it wraps, never cut).
- `Still due` `₹4,900` `of ₹8,100` (`of` stays with the total when it wraps) (a bill just made, with nothing paid: `To pay` `₹14,000`).
- `Received now` (₹ prefix) shows Indian grouping while typing (`12,48,749.25`), chip `Full ₹4,900`.
- `How did they pay?`: `Cash`, `UPI`, `Card`, `Bank` (`Bank` saves as `Bank Transfer`).
- `This invoice will be` `Paid`, or `Due after this payment` `Partly paid` with the amount on its own line; shown only while the amount is valid; otherwise the reason shows under the field and `Save payment` is disabled.
- `<Business> will still owe ₹8,170 on 3 bills.` (all their dues after this payment; bills that still have a due) or `<Business> will owe nothing.` **(decided: one rule instead of the spec's two phrasings)**
- More than due: `That is more than the ₹320 due.` and Save does nothing **(decided)**.
- `Save payment`; `The invoice updates. Send it again so they get the new copy.` (hidden while a failure box shows, and above text size 1.25).
- No reply from the server: a red box at the top with the payment (`₹2.25 by UPI for invoice #0253`) and `The payment may already be saved. Tap Try again to check it safely.`; the button reads `Try again`.
- Toast, at the top: `Payment saved.`; when the bill becomes paid: `Payment saved. This bill is paid.`

## Send invoice

- Title `Send invoice #0011`; a preview of the PDF in the web invoice layout: `ESTIMATE`, `M/s.` and the customer, `Vehicle No.`, `Cell No.`, `Sl. No`, `PARTICULARS`, `Qty.`, `Rate`, `AMOUNT`, `SUB TOTAL:`, `DISCOUNT:`, `TOTAL:`, amounts with two decimals. `No.` shows the bill number as stored (`0011`). Under the paper: `Pinch to zoom`.
- Buttons `Send on WhatsApp`, `Print`, `Save PDF`, `Other apps`.
- Totals, same as the web template: `SUB TOTAL:` is the bill before discount, `DISCOUNT:` `- ₹400.00`; with something paid, `PAID:` `- ₹3,200.00` and `BALANCE DUE:` `₹4,900.00`; with nothing paid, `TOTAL:` (the amount due). For #0011: `₹8,500.00`, `- ₹400.00`, `- ₹3,200.00`, `₹4,900.00`. Each page after the first starts with `Bill 0011 · Page 2 of 2` (needs Android System WebView 131 or later).
- No WhatsApp installed: the error has no `Retry`, and `Other apps` becomes the main button.
- `Save PDF` opens the Android folder picker; the user opens a folder (Documents: Android does not let an app use the root of Download), taps `Use this folder` and `Allow`; the app then shows a notice that starts with `Saved` **(decided)**: `Saved SRD_INVOICE_0011.pdf in the folder you chose.`
- `Send on WhatsApp` attaches the PDF and adds no text. Neither WhatsApp nor WhatsApp Business installed: `WhatsApp is not installed on this phone. Use Other apps to send the PDF.` Both installed: a dialog `Send with` with `WhatsApp`, `WhatsApp Business` and `Cancel`.

## Edit bill (decided: opens at the check step)

Title `Edit bill #0028`; same rows as step 3; button `Save changes · ₹5,300`. 409: `This was changed on another device. Check the newer details and save again.`, then the newer bill shows.

## Stock tab

- Title `Stock`; banner `16 items are running low` with `Show`; while filtered the button reads `Show all`, and a search in the filter reads `1 of 16 running low`. `running low` never breaks across lines. An empty store shows `No items in stock yet.` only (the floating `Add item` is the way to add) and no banner.
- Search placeholder `Search stock`; `Clear search`; no match: `No matching items.`; empty store: `No items in stock yet.` with no button.
- Row: name at full width on line 1; line 2: price `₹1,650 each` (`₹280 per KG` for KG) on the left, on the right `8 pcs left` (`2.5 KG left`) when under 10 (`Out` at zero, `600.25 pcs short` below zero, in red), else `<qty> <unit>` (`35 L`, `29 KG`).
- Order: newest first, as the server returns.
- Floating button: the plus icon only; its spoken name is `Add item`.

## Item detail

- `Running low` (under 10; `Out` at zero or below); the whole name; `In stock`, `6`, `pcs` (below zero: `Short`, `6.375`, `pcs`, in red); `Items below 10 show on Home under Running low.`
- `Add stock`, `Remove` side by side on one row (no icons above font 1.3); button `Edit item`.
- `Selling price` `₹1,450`; `Buying price` `₹1,120`; `Profit per piece` (`Profit per KG`) `₹330` with `23%` under it (percent of the selling price, rounded); `Stock value at buying price` `₹6,720` (not shown when the stock is below zero).
- `Delete item` (outlined red button, as on customer and supplier).
- Delete dialog: `Delete item?`, `Old bills keep their lines. You cannot undo this.`, `Cancel`, `Delete` (`confirm-delete-item`); toast `Item deleted.`

## Change stock sheet

- `Change stock`; the whole item name, and under it `6 pcs in stock now` (`6.375 pcs short now` below zero); `Add` / `Remove`; field `Quantity`; chips `+5`, `+10`, `+20`, `+50` (each adds to the field).
- Result `21 pcs` (`2.625 KG`) and `after saving` on a line under it; its room is kept from the start, so the sheet never moves; button `Save`; toast `Stock updated.`
- No reply to a save (no connection or a lost reply): `Changes not confirmed. <the error's sentence> Retry checks it and never changes the stock twice.` with `Retry` (XF-1, 8efbcf6).
- With nothing typed or 0, no before-and-after line, no error, `Less` disabled, and Back closes without `Discard changes?`. Remove more than in stock: `Only 17 pcs in stock.` under the field (`No stock to remove.` at zero or below), `Save` disabled. A server refusal (stock changed on another device) is shown as is, `Only 17 pcs in stock. You cannot remove 30.` (`This item is 4.245 KG short. You cannot remove stock from it.` below zero, `This item has no stock. You cannot remove stock from it.` at zero), and `Save` stays on screen, disabled until the amount changes.

## Item form (create and edit)

- Title `New item` / `Edit item`; `Item name`; `Sold by` `Piece` / `KG`; `Selling price`; `Buying price`; `Buying price is not printed on bills.`
- Profit line: `Profit ₹300 per piece (25%)` / `Profit ₹75 per KG (21%)`.
- Stock field `Pieces in stock now` / `KG in stock now` (create only).
- Button `Save item`; toast `Item saved.`
- Checks: `Enter an item name.`; prices and stock follow the number rule at the top of this file.
- A name already used (letter case and spaces do not count, on add and on rename): the server's `An item named Bit already exists.` under `Item name`, no Retry; it goes when the name changes. The app knows it by the server's code `ITEM_NAME_TAKEN`.

## Customers tab

- Title `Customers` (hidden while the keyboard is open); filters `Owe money` `8`, `All` `12` (spoken `Owe money, 8`; when one count does not fit beside its name, both counts go under the names; no counts while a search is typed; the filters hide while the keyboard is open); `Total to collect` `₹57,880`, `Total to collect, all customers` while a search is typed.
- `Total to collect` counts every unpaid bill in the store, also bills of deleted customers, the same as Home's To collect, the web dashboard and the Bills tab. The customer counts (`Owe money` `8`, Home's `8 customers`) count customers who are not deleted. No line under the total says how much of it is from deleted customers. **(decided by the owner, 21 Dec)**
- Row: business name; `2 bills · last on 13 Nov` (bills with dues on Owe money, all bills on All; last = their latest bill; `last today` / `last yesterday`); right side the due with `due` under it in grey, or `No dues`. No initials. When the name needs a third line beside the amount, the amount moves to a line of its own under the detail. A customer without bills: `No bills yet`.
- Search placeholder `Name or phone number`; no match `No customers match your search.`; empty Owe money `Nobody owes you money right now.`; empty store `No customers yet.` on both filters (the floating `New customer` is the way to add).
- Floating button: the plus icon only; its spoken name is `New customer`.
- Refresh failed with a list on screen: `Showing customers from 3:14 pm. Could not reach the server.` with `Retry`.

## Customer detail

- The whole name; `98765 55667` under it.
- `Details` card, one row per fact that has a value, label above value: `Business name`, `Contact person`, `Phone`, `Email`, `Address`, `Customer since` (`<Month YYYY>`).
- Buttons `New bill` (opens a bill with this customer chosen), `Call`, `WhatsApp` in one row that scrolls sideways, the next button partly in view when they do not all fit. Totals `Business`, `Paid`, `Bills` as three tiles, or as three rows of label and amount when an amount does not fit a tile; when one amount does not fit beside its label, every amount goes under its label.
- `Owes you` `₹9,170`, `on 3 bills · oldest from 24 Aug` (`on 1 bill from 24 Aug` for one).
- `Send reminder` (spoken `Send reminder on WhatsApp`): attaches one PDF per unpaid bill and adds no text; no message preview under it. A failure shows under the button until the next try or leaving the screen; no WhatsApp: `WhatsApp is not installed on this phone. To send a bill another way, open a bill below, tap Send and choose Other apps.`
- `Business` `₹26,870`, `Paid` `₹17,700`, `Bills` `4`.
- `Bills with dues` (newest first): `#0020` with `19 Oct` beside it (under it when both do not fit), `Not paid` `· Bill ₹320` or `₹3,950 due` `of ₹6,650` on the line under the bill number (a break only between the two), `Take payment` always beside the bill number.
- `Paid bills`, `Last 10 shown` only when the customer has more paid bills than shown: `#0022`, `31 Oct · 3 items`, `₹11,800`, `Paid`.
- `Edit customer`; `Delete customer` with dialog `Delete customer?`, `Their bills stay in Bills. You cannot undo this.`, `Cancel`, `Delete` (`confirm-delete-customer`); toast `Customer deleted.`
- A customer who owes cannot be deleted **(decided by the owner, 21 Dec)**: `Delete customer` opens a dialog with no delete button: `Cannot delete customer`, `This customer still owes ₹9,170 on 3 bills. Take the payment first.` (the name is already on the screen behind it) (`1 bill` for one), `Cancel`, `Take payment` (the payment sheet of their newest bill with a due). If the server still refuses, its sentence shows: `This customer owes ₹9,170 on 3 bills. Clear the dues before you delete the customer.`

## Customer form (create and edit)

- Business name, contact person and email grow to more lines to show a long value whole. After Save with empty fields the errors show without opening the keyboard.
- Title `New customer` / `Edit customer`; `Business name` (help `Printed on the invoice after "M/s."`), `Contact person`, `Phone` (help `Invoices and reminders go to this number on WhatsApp.`), `Email (optional)`.
- Button `Save customer`; toast `Customer saved.`
- Checks: `Enter the business name.`, `Enter the contact person’s name.`, `Enter a 10-digit phone number.`, `Enter a valid email address.`

## Suppliers (decided; no canvas screen, U4b wording)

- Title `Suppliers`; search placeholder `Name or business`; row: business name, `98480 11111 · Narsimha Rao` (phone first).
- Button `Add supplier`; sheet `New supplier` / `Edit supplier` with the customer form's fields; `Save supplier`; toast `Supplier saved.`
- Tapping a supplier opens `Edit supplier`, which has `Delete supplier`; dialog over the sheet `Delete supplier?`, `This supplier leaves the Suppliers list. You cannot undo this.`, `Cancel` (back to the sheet), `Delete` (`confirm-delete-supplier`); toast `Supplier deleted.`
- A failed delete: one card `Deccan Drill Spares was not deleted. Could not reach the server. Check your connection and try again.` with `Retry`, which sends the delete again.
- No match `No suppliers match your search.`; empty `No suppliers yet.` (no button; the floating `Add supplier` adds). Row detail: phone first, then the contact name.
