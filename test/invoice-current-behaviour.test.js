const test = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');
const reports = require('../lib/reports');

function makeOrder(items, coupon) {
  const totals = pricing.computeTotals(items, coupon || '');
  return {
    id: 42,
    date: '29/11/2026',
    customer: 'In-memory customer',
    status: 'completed',
    paymentMode: 'cash',
    coupon: coupon || '',
    items,
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total
  };
}

test('Invoice reuses billed HSN tax and total calculations', () => {
  const order = makeOrder([
    { id: 6, sku: 'RICE-3', name: 'Rice', hsn: '1006', price: 100, qty: 1 }
  ]);

  const invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.equal(invoiceFigures.rows[0].gstPercent, 5);
  assert.equal(invoiceFigures.rows[0].lineTax, 5);
  assert.equal(invoiceFigures.tax, order.tax);
  assert.equal(invoiceFigures.total, order.total);
});

test('Invoice matches the billed GST breakdown and total for SAVE10', () => {
  const order = makeOrder([
    { id: 2, sku: 'TEA-1', name: 'Tea', hsn: '0902', price: 1000, qty: 1 }
  ], 'SAVE10');

  const invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.equal(order.discount, 100);
  assert.equal(order.tax, 162);
  assert.equal(order.total, 1062);
  assert.equal(invoiceFigures.discount, order.discount);
  assert.equal(invoiceFigures.tax, order.tax);
  assert.equal(invoiceFigures.cgst, 81);
  assert.equal(invoiceFigures.sgst, 81);
  assert.equal(invoiceFigures.total, 1062);
});

test('Invoice matches the billed GST breakdown and total for FLAT50', () => {
  const order = makeOrder([
    { id: 3, sku: 'TEA-2', name: 'Tea', hsn: '0902', price: 500, qty: 1 }
  ], 'FLAT50');

  const invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.equal(order.discount, 50);
  assert.equal(order.tax, 81);
  assert.equal(order.total, 531);
  assert.equal(invoiceFigures.discount, order.discount);
  assert.equal(invoiceFigures.tax, order.tax);
  assert.equal(invoiceFigures.total, order.total);
});

test('GST reconciliation matches a SAVE10 invoice when its billed breakdown matches', () => {
  const order = makeOrder([
    { id: 4, sku: 'TEA-3', name: 'Tea', hsn: '0902', price: 1000, qty: 1 }
  ], 'SAVE10');
  const db = { orders: [order] };

  const reconciliation = reports.getGstReconciliation(db);

  assert.equal(reconciliation.totalChecked, 1);
  assert.equal(reconciliation.mismatchCount, 0);
  assert.equal(reconciliation.totalDelta, 0);
  assert.equal(reconciliation.rows[0].matched, true);
  assert.equal(reconciliation.rows[0].delta, 0);
});

test('CURRENT BEHAVIOUR: GST reconciliation ignores cancelled in-memory orders', () => {
  const order = makeOrder([
    { id: 5, sku: 'RICE-2', name: 'Rice', hsn: '1006', price: 100, qty: 1 }
  ]);
  order.status = 'cancelled';

  const reconciliation = reports.getGstReconciliation({ orders: [order] });

  assert.equal(reconciliation.totalChecked, 0);
  assert.equal(reconciliation.mismatchCount, 0);
  assert.deepEqual(reconciliation.rows, []);
});
