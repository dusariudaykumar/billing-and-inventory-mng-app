# SRD Android app: requirement list and status

The owner (2026-12-20): "Every functionality should be implemented. Nothing should be left out."
So the app covers every user feature of the web app plus every element of the approved canvas screens, with the brief's overrides (no Home tiles, Material 3 bar, one FAB per tab).
Out of scope, with reason: admin-only routes (`pages/api/migrate/*`, `pages/api/stores/seed`, `pages/api/cron/*`, `pages/api/ping`); purchases (no web screen; the web sidebar entry is commented out); editing shop name, address and phone (the web has no screen for it either; More says "Change them on the web app").

Each row: ID, requirement with its source and owner unit, and status. Status names the merged pull requests that built the row. Test results are not in this file.

## Sign-in and account
| ID | Requirement | Status |
| --- | --- | --- |
| A1 | Sign in with email and password; token in secure storage. Web `components/auth/login-form`, spec SignIn. U2 | Built (#3) |
| A2 | Create account (approved emails only, as on the web; the server message is shown as is). Web `components/auth/sigup-form`, `PUT /api/auth`. U2 | Built (#3) |
| A3 | Stay signed in across launches; an expired or invalid token returns to sign-in. Brief. U2 | Built (#3) |
| A4 | Sign out with the spec's warning line. Spec More. U2 | Built (#3) |
| A5 | Choose a store at first sign-in; switch store from More; data reloads for the new store. Web `store-selector`, spec PickStore, More. U2 | Built (#3) |

## Home (no tiles)
| ID | Requirement | Status |
| --- | --- | --- |
| H1 | Store name and today's date. Spec Main. U2 | Built (#3) |
| H2 | To collect card: total due (U2), customers-with-dues count (U4b adds `customersWithDuesCount` to `GET /api/dashboard`, read-only, and shows it on the card), "See who owes" (opens `/customers?filter=due`, U4b). No "Take payment" button on the card, as in Spec Main (decided in UI3; payments start from a bill or a customer). Spec Main, brief. | Built (#3, #7, #9) |
| H3 | Sales this month: bill count, total, difference from last month, monthly chart (dashboard `monthlySalesData`). Spec Main, web `components/dashboard`. U2 | Built (#3, #11) |
| H4 | Running low rows (items under 10) with Add stock on each row and "All stock". Spec Main, brief. U2 rows; U4a Add stock | Built (#3, #8) |
| H5 | Collect from: customers with dues (top 5) and "All dues" (links to `/customers?filter=due`); a row opens customer detail. Spec Main. U2 rows and link; U4b makes the Customers tab honour `filter=due` and the detail route | Built (#3, #9) |
| H6 | Recent bills with status; a row opens bill detail; "All bills" opens Bills. Spec Main. U2 rows; U3b detail link | Built (#3, #4, #11) |
| H7 | Web dashboard totals that the spec has no place for (total revenue, total customers, total items, revenue by status) shown in a compact summary row on Home. Web `components/dashboard`. U2 | Built (#3) |
| H8 | FAB "New bill". Brief. U2 | Built (#3) |

## Bills
| ID | Requirement | Status |
| --- | --- | --- |
| B1 | Bills tab grouped by day with day totals, status chips (Paid, Partly paid, Not paid), endless scroll, pull to refresh, cached first, FAB "New bill". Spec Bills, web `sales-table`. U3b | Built (#4) |
| B2 | Search bills by invoice number, customer name or phone (server search). Web `pages/sales`. U3b | Built (#4, #10) |
| B3 | New bill step 1, items: search stock, add lines, quantity, quiet low-stock note that never blocks. Spec BillItems, brief. U3a | Built (#7) |
| B4 | Line price sheet: one-time price, back to usual, "Make it the usual price" (applies when the invoice is made, only to new bills), remove line. Spec LinePrice. U3a | Built (#7) |
| B5 | Custom item (name, price, quantity, units Piece) and Service (name, price, quantity 0, amount = price) lines; no stock. Web `custom-service-modal` and create-invoice; spec BillDetail ("Bit grinding, Service"). U3a, UI4 D3 | Built (#7, UI4) |
| B6 | New item mid-bill (shared item form), returns with it added. Spec NewItem. U3a (form from U2) | Built (#7) |
| B7 | Step 2, customer: search existing, recent, or new customer mid-bill (shared customer form). Spec BillCustomer, NewCustomer. U3a (form from U2) | Built (#7) |
| B8 | Step 3, check: customer and what they already owe, lines, subtotal, discount, total, vehicle number, invoice date, note, invoice number (last + 1, editable), Generate. Spec BillReview, web `create-invoice`. U3a | Built (#7) |
| B9 | Generate is idempotent (`clientRequestId`), buttons lock, server down keeps the bill with error and Retry. Brief. U3a | Built (#2, #7) |
| B10 | Bill saved: stock changes, price changes, optional Take payment before sending, Send on WhatsApp, Print, Other apps, Start next bill. Spec BillSaved. U3a | Built (#7) |
| B11 | Payment sheet: due, Full, amount, method (Cash, UPI, Card, Bank), result status, what the customer still owes. Used after generate, from bill detail, from Home, from customer detail. Spec BillPayment, RecordPayment. U3a | Built (#7) |
| B12 | Invoice PDF in today's web layout (`components/sales/view-invoice/`); save, print, share; WhatsApp opens with the PDF attached and no text (WhatsApp or WhatsApp Business; a sentence when neither is installed). Spec InvoicePdf, brief. U3a | Built (#7) |
| B13 | Bill detail: lines, totals, paid and due, method, vehicle number, customer's other dues, Send, Take payment, Edit bill, Delete bill. Spec BillDetail, web `view-invoice`. U3b | Built (#4) |
| B14 | Edit bill: items, prices, customer, discount, vehicle number, date, note; sends `updatedAt`; 409 reloads with the note. Spec BillDetail, web `edit-invoice`. U3a | Built (#2, #7) |
| B15 | Delete bill with a confirm; stock goes back. Brief, spec BillDetail. U3b | Built (#4) |
| B16 | Saved bills never change when stock items change. Brief. U3a, U3b, U4a | Built (#4, #7, #8, #10) |

## Stock
| ID | Requirement | Status |
| --- | --- | --- |
| S1 | Stock tab: running-low banner with Show filter, rows (price, pieces, "N left"), search, endless scroll, cached first, FAB "Add item". Spec Stock, web `inventory-table`. U4a | Built (#8) |
| S2 | Item form: name, sold by (Piece or KG), selling price, buying price, profit line, pieces now. Spec ItemForm, web `inventory-modal`. U2 create, U4a edit | Built (#3, #8) |
| S3 | Item detail: stock, prices, profit per piece and percent, stock value, Add stock, Remove, edit, Delete item ("Old bills keep their lines"). Spec StockItem. U4a | Built (#8) |
| S6 | KG items take decimal quantities up to 3 places (grams) wherever a quantity is typed: bill line quantity, add stock, remove stock, item form stock. Shown without float noise (0.2, not 0.19999). Pieces stay whole numbers in the input. Backend keeps stock exact (U1 round 4). U3a lines, U4a stock, U2 item form | Built (#2, #3, #7, #8, #10) |
| S4 | Change stock sheet: Add or Remove, +5/+10/+20/+50, result before saving. Spec AddStock. U4a | Built (#8) |
| S5 | Rename or reprice: `updatedAt`, 409 note; old bills unchanged. Brief. U4a | Built (#2, #8) |

## Customers
| ID | Requirement | Status |
| --- | --- | --- |
| C1 | Customers tab: Owe money and All with counts, total to collect, rows (due, bills, last bill), search, FAB "New customer". Spec Customers, web `customer-table`. U4b | Built (#9) |
| C2 | Customer form: name, company, phone, email (the web model's fields). Web `customer-model`, spec NewCustomer. U2 create, U4b edit | Built (#3, #9) |
| C3 | Customer detail: phone, Call, WhatsApp, New bill for them, owes total, Send reminder on WhatsApp (one PDF per unpaid bill, no text), business and paid totals, bills with dues with Take payment, last paid bills. Spec CustomerDetail, web `customer-details`. U4b | Built (#9) |
| C4 | Delete customer with a confirm (as on the web). Web `customer-table`. U4b | Built (#9) |

## Suppliers (web feature with no canvas screen; reached from More)
| ID | Requirement | Status |
| --- | --- | --- |
| P1 | Suppliers list with search, reached from a "Suppliers" row in More. Web `pages/suppliers`. U4b | Built (#9) |
| P2 | Add, edit and delete a supplier with the web model's fields. Web `supplier-model`. U4b | Built (#9) |

## More
| ID | Requirement | Status |
| --- | --- | --- |
| M1 | Account (name, email). Spec More. U2 | Built (#3) |
| M2 | Store, tap to switch. Spec More. U2 | Built (#3) |
| M3 | Shop details note: "Change them on the web app." Spec More. U2 | Built (#3) |
| M4 | App version and update check: the app reads a small version file published next to the release APK and, when a newer one exists, offers "Update available" which downloads and opens the installer. Android always asks the user to tap Install for a hand-installed app, so the copy says that instead of "install by themselves". Spec More. U2 (URL is a build setting; hosting is set in U6) | Built (#3). The update offer is off until a host for the version file is chosen. |
| M5 | "How to make a bill": a short in-app guide screen. Spec More. U2 | Built (#3) |
| M6 | Sign out. Spec More. U2 | Built (#3) |

## States and speed (every screen)
| ID | Requirement | Status |
| --- | --- | --- |
| X1 | Skeleton rows while loading, error card with Retry, empty state with the main action. Spec States, brief. All | Built (#3, #4, #7, #8, #9) |
| X2 | Cached data at once, then refresh; tab switches and bill edits never wait on the network. Brief. All | Built (#3, #4, #7, #8, #9) |
| X3 | Back closes a sheet first. One-line labels. Brief. All | Built (#3, #4, #7, #8, #9) |
| X4 | Reanimated UI-thread motion at the motion-board timings, 400 ms max. Brief. All | Built (#3, #4, #7, #8, #9, #12) |
| X5 | Release build with Hermes, FlashList for lists. Brief. U2 | Built (#3) |
| X6 | 401 signs out; 503 and network errors never sign out; 409 reloads with the note. Brief. U2 | Built (#2, #3) |

## Delivery
| ID | Requirement | Status |
| --- | --- | --- |
| D1 | One APK for arm64-v8a and x86_64, signed with the key in `~/.config/srd-app/`. Brief. U2, U6 | Built (#3) |
| D2 | Install, update and keystore backup instructions for the owner. User. U6 | Built (this PR: `INSTALL.md`) |
| D3 | Evidence page with screenshots and recordings, including the install flow. User. U6 | Not built in a PR. The evidence page comes from the whole-app test. |
