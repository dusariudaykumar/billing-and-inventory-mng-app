import type { Invoice } from '@/data/types';
import { exactQuantity } from './draft';
import { logo, rockdrills } from './invoice-images';
import { formatCustomerTitle } from './customer-title';

// Mirrors components/sales/view-invoice/invoice-template.tsx, including its quirks, so phone copies match the web's.
const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});
function rupees(amount: number) {
  return currency.format(amount);
}

function escape(text: string) {
  return text.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        character
      ]!
  );
}

const style = `
  * { box-sizing: border-box; }
  body { margin: 0; font-family: sans-serif; color: #111827; background: #fff; font-size: 13px; }
  .page { padding: 28px 32px; }
  header { display: flex; flex-direction: column; align-items: center; margin-bottom: 22px; }
  h6 { margin: 0; font-size: 13px; font-weight: 700; text-decoration: underline; }
  .brand { display: flex; align-items: center; gap: 22px; margin: 8px 0; }
  .brand h2 { margin: 0; font-family: serif; font-size: 44px; font-weight: 400; }
  .details { display: flex; flex-direction: column; gap: 14px; margin-bottom: 28px; }
  .line { display: flex; align-items: center; justify-content: space-between; }
  .pair { display: flex; align-items: center; }
  .pair > span:first-child { padding-right: 8px; white-space: nowrap; }
  .grow { flex: 1; }
  .rule { border-bottom: 1px solid #d1d5db; }
  .number { font-size: 12px; font-weight: 600; color: #2563eb; }
  .bold { font-weight: 600; }
  .cell { width: 150px; }
  table { width: 100%; table-layout: fixed; border-collapse: collapse; border: 1px solid #d1d5db; font-size: 12px; }
  th, td { padding: 7px 12px; }
  thead tr { background: #f9fafb; border-bottom: 1px solid #e5e7eb; }
  .r { border-right: 1px solid #d1d5db; }
  .c { text-align: center; }
  .e { text-align: right; }
  .sum td { font-weight: 700; text-align: right; }
  .sum td:last-child { font-weight: 500; }
  .first td { border-top: 1px solid #d1d5db; }
  .tight td { padding-top: 0; }
  tr.blank { border-bottom: 1px solid #d1d5db; }
  tr { break-inside: avoid; }
  tfoot td { padding: 0; border-top: 1px solid #d1d5db; }
  footer { display: flex; justify-content: space-between; margin-top: 72px; }
  footer div { width: 180px; border-top: 1px solid #9ca3af; padding-top: 4px; font-size: 12px; }
`;

// A page after the first names its bill, so a loose page can be matched (needs WebView 131 or later).
function continuationPageStyle(invoiceNumber: string) {
  const bill = JSON.stringify(`Bill ${invoiceNumber || '---'} · Page `);
  return `
  @page { margin: 12mm 0 0; @top-center { content: ${bill} counter(page) " of " counter(pages); font: 10px sans-serif; color: #6b7280; } }
  @page :first { margin-top: 0; @top-center { content: none; } }
`;
}

export function invoiceHtml(invoice: Invoice) {
  const customer = invoice.customerId;
  const rows = invoice.items
    .map(
      (item, index) => `<tr>
        <td class="r c">${index + 1}</td>
        <td class="r">${escape(item.name)}</td>
        <td class="r c">${
          item.isCustomService && item.quantity === 0
            ? ''
            : exactQuantity(item.quantity)
        }</td>
        <td class="r e">${
          item.sellingPrice ? rupees(item.sellingPrice) : '---'
        }</td>
        <td class="e">${item.amount ? rupees(item.amount) : '---'}</td>
      </tr>`
    )
    .join('');
  const blanks = Array.from(
    { length: Math.max(0, 3 - invoice.items.length) },
    () =>
      '<tr class="blank"><td class="r">&nbsp;</td><td class="r"></td><td class="r"></td><td class="r"></td><td></td></tr>'
  ).join('');
  const subtotal =
    invoice.totalAmount && invoice.discount
      ? rupees(invoice.discount + invoice.totalAmount)
      : invoice.totalAmount
        ? rupees(invoice.totalAmount)
        : '---';
  // Rate and AMOUNT widths fit ₹9,99,99,99,99,999.99, and its discount row, in Android's 12px sans.
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=640">
<style>${style}${continuationPageStyle(invoice.invoiceNumber)}</style></head><body><div class="page">
<header>
  <h6>ESTIMATE</h6>
  <div class="brand">
    <img src="${logo}" width="84" alt="">
    <h2>SRD</h2>
    <img src="${rockdrills}" width="74" alt="">
  </div>
</header>
<section class="details">
  <div class="line">
    <div class="pair"><span>No.</span><span class="number">${escape(
      invoice.invoiceNumber || '---'
    )}</span></div>
    <div class="pair"><span>Date:</span><span class="rule">${
      invoice.invoiceDate
        ? new Date(invoice.invoiceDate).toLocaleDateString('en-GB', {
            timeZone: 'Asia/Kolkata',
          })
        : 'N/A'
    }</span></div>
  </div>
  <div class="pair"><span>M/s.</span><span class="grow rule bold">${escape(
    formatCustomerTitle(customer?.companyName, customer?.name)
  )}</span></div>
  <div class="line">
    <div class="pair grow"><span>Vehicle No.</span><span class="grow rule">${escape(
      invoice.vehicleNumber || '---'
    )}</span></div>
    <div class="pair" style="margin-left: 32px"><span>Cell No.</span><span class="cell rule">+91 ${escape(
      customer?.contactDetails?.phone || '---'
    )}</span></div>
  </div>
</section>
<table>
  <thead><tr>
    <th class="r c" style="width: 64px">Sl. No</th>
    <th class="r" style="text-align: left">PARTICULARS</th>
    <th class="r c" style="width: 70px">Qty.</th>
    <th class="r e" style="width: 136px">Rate</th>
    <th class="e" style="width: 144px">AMOUNT</th>
  </tr></thead>
  <tbody>
    ${rows}${blanks}
    <tr class="sum first"><td colspan="4" class="r">SUB TOTAL:</td><td>${subtotal}</td></tr>
    ${
      invoice.discount
        ? `<tr class="sum tight"><td colspan="4" class="r">DISCOUNT:</td><td>- ${rupees(
            invoice.discount
          )}</td></tr>`
        : ''
    }
    ${
      invoice.customerPaid
        ? `<tr class="sum tight"><td colspan="4" class="r">PAID:</td><td>- ${rupees(
            invoice.customerPaid
          )}</td></tr>
    <tr class="sum tight"><td colspan="4" class="r">BALANCE DUE:</td><td>${rupees(
      invoice.dueAmount
    )}</td></tr>`
        : `<tr class="sum tight"><td colspan="4" class="r">TOTAL:</td><td>${
            invoice.dueAmount ? rupees(invoice.dueAmount) : '---'
          }</td></tr>`
    }
  </tbody>
  <tfoot><tr><td colspan="5"></td></tr></tfoot>
</table>
<footer><div>Customer Signature</div><div>Signature</div></footer>
</div></body></html>`;
}

export function invoiceFileName(invoice: Pick<Invoice, 'invoiceNumber'>) {
  return `SRD_INVOICE_${invoice.invoiceNumber.replace(/[^\w-]/g, '_')}.pdf`;
}
