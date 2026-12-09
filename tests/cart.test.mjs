import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { get } from 'svelte/store';
import {
  cart,
  cartCount,
  cartTotal,
  orders,
  INITIAL_ORDERS
} from '../src/stores/store.js';
import { DEFAULT_SELLERS } from '../src/lib/db.js';

// In Node there is no localStorage, so the stores run without persistence and
// every test starts from an empty basket and the seeded demo orders.

const piece = (over = {}) => ({
  id: 'p1',
  nama: 'Golden Silk Lantern',
  kategori: 'Decor',
  harga: 450000,
  stok: 3,
  seller_id: 's1',
  ...over
});

beforeEach(() => {
  cart.clearCart();
  orders.reset();
});

test('basket starts empty outside the browser', () => {
  assert.deepEqual(get(cart), []);
  assert.equal(get(cartCount), 0);
  assert.equal(get(cartTotal), 0);
});

test('addItem stores a piece with its seller shop and WhatsApp number', () => {
  assert.notEqual(cart.addItem(piece(), 1), false);
  const [item] = get(cart);
  assert.equal(item.id, 'p1');
  assert.equal(item.qty, 1);
  assert.equal(item.maxStock, 3);
  assert.equal(item.harga, 450000);
  assert.equal(item.seller_toko, DEFAULT_SELLERS[0].nama_toko);
  assert.equal(item.seller_wa, DEFAULT_SELLERS[0].no_wa);
});

test('addItem keeps an unknown seller on the first seeded shop', () => {
  cart.addItem(piece({ seller_id: 'not-a-seller' }));
  const [item] = get(cart);
  assert.equal(item.seller_id, 'not-a-seller');
  assert.equal(item.seller_toko, DEFAULT_SELLERS[0].nama_toko);
});

test('addItem refuses a sold-out piece and leaves the basket untouched', () => {
  assert.equal(cart.addItem(piece({ stok: 0 })), false);
  assert.equal(cart.addItem(piece({ stok: 'none' })), false);
  assert.equal(cart.addItem(piece({ stok: undefined })), false);
  assert.deepEqual(get(cart), []);
});

test('addItem clamps the quantity to the stock on hand', () => {
  cart.addItem(piece({ stok: 2 }), 7);
  assert.equal(get(cart)[0].qty, 2);
  assert.equal(get(cartCount), 2);
});

test('adding the same piece again raises quantity but never above stock', () => {
  cart.addItem(piece({ stok: 4 }), 2);
  cart.addItem(piece({ stok: 4 }), 1);
  assert.equal(get(cart).length, 1);
  assert.equal(get(cart)[0].qty, 3);
  cart.addItem(piece({ stok: 4 }), 5);
  assert.equal(get(cart)[0].qty, 4);
  assert.equal(get(cartCount), 4);
});

test('re-adding a piece refreshes its price and name', () => {
  cart.addItem(piece({ stok: 5, harga: 100000, nama: 'Old name' }));
  cart.addItem(piece({ stok: 5, harga: 125000, nama: 'New name' }));
  const [item] = get(cart);
  assert.equal(item.harga, 125000);
  assert.equal(item.nama, 'New name');
});

test('a non-numeric price is stored as zero instead of NaN', () => {
  cart.addItem(piece({ harga: 'not-a-price' }));
  assert.equal(get(cart)[0].harga, 0);
  assert.equal(get(cartTotal), 0);
});

test('updateQty clamps to stock and never drops below one', () => {
  cart.addItem(piece({ stok: 3 }), 1);
  cart.updateQty('p1', 99);
  assert.equal(get(cart)[0].qty, 3);
  cart.updateQty('p1', 0);
  assert.equal(get(cart)[0].qty, 1);
  assert.equal(get(cart).length, 1);
});

test('updateQty ignores a piece that is not in the basket', () => {
  cart.addItem(piece(), 1);
  cart.updateQty('p9', 5);
  assert.deepEqual(get(cart).map((i) => i.id), ['p1']);
});

test('cartTotal sums price times quantity across pieces', () => {
  cart.addItem(piece({ id: 'p1', harga: 450000, stok: 5 }), 2);
  cart.addItem(piece({ id: 'p2', harga: 95000, stok: 5 }), 3);
  assert.equal(get(cartCount), 5);
  assert.equal(get(cartTotal), 450000 * 2 + 95000 * 3);
});

test('removeItem drops one piece and clearCart empties the basket', () => {
  cart.addItem(piece({ id: 'p1' }), 1);
  cart.addItem(piece({ id: 'p2' }), 1);
  cart.removeItem('p1');
  assert.deepEqual(get(cart).map((i) => i.id), ['p2']);
  cart.clearCart();
  assert.deepEqual(get(cart), []);
});

test('the seeded demo orders stay sample data with no real contacts', () => {
  const list = get(orders);
  assert.equal(list.length, INITIAL_ORDERS.length);
  for (const order of list) {
    assert.match(order.buyer_email, /@example\.invalid$/);
    assert.equal(order.buyer_wa, '000000000000');
  }
});

test('addOrder prepends a demo order with documented fallbacks', () => {
  const order = orders.addOrder({ items: [], total: '450000' });
  assert.match(order.id, /^ORD-2026-\d{3}$/);
  assert.equal(order.seller_id, 's1');
  assert.equal(order.seller_toko, 'Zhao Atelier Suzhou');
  assert.equal(order.buyer_name, 'Shang Yun visitor');
  assert.equal(order.total, 450000);
  assert.equal(order.status, 'Awaiting review');
  assert.match(order.created_at, /WIB$/);
  assert.equal(get(orders)[0].id, order.id);
  assert.equal(get(orders).length, INITIAL_ORDERS.length + 1);
});

test('updateStatus and removeOrder work on the demo order list', () => {
  const order = orders.addOrder({ seller_id: 's2', total: 1000 });
  orders.updateStatus(order.id, 'In progress');
  assert.equal(get(orders).find((o) => o.id === order.id).status, 'In progress');
  orders.removeOrder(order.id);
  assert.equal(get(orders).some((o) => o.id === order.id), false);
});

test('orders.reset restores exactly the seeded demo orders', () => {
  orders.addOrder({ total: 1 });
  orders.reset();
  assert.equal(get(orders).length, INITIAL_ORDERS.length);
  assert.deepEqual(get(orders).map((o) => o.id), INITIAL_ORDERS.map((o) => o.id));
});
