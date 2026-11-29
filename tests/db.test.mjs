import test from 'node:test';
import assert from 'node:assert/strict';
import { db, DEFAULT_SELLERS, INITIAL_PRODUCTS } from '../src/lib/db.js';
import { SEED } from '../src/data/seed.js';

// In Node there is no window, so db runs in its non-persistent default mode:
// reads return the seeded defaults and saves are intentionally no-ops.

test('DEFAULT_SELLERS carry no real contact details', () => {
  assert.equal(DEFAULT_SELLERS.length, 3);
  for (const s of DEFAULT_SELLERS) {
    assert.match(s.email, /@example\.invalid$/);
    assert.equal(s.no_wa, '000000000000');
  }
});

test('INITIAL_PRODUCTS covers every seed product and round-robins sellers', () => {
  assert.equal(INITIAL_PRODUCTS.length, SEED.length);
  INITIAL_PRODUCTS.forEach((p, idx) => {
    const expected = idx % 3 === 0 ? 's1' : idx % 3 === 1 ? 's2' : 's3';
    assert.equal(p.seller_id, SEED[idx].seller_id || expected);
  });
});

test('getSellers returns the defaults as a copy, not the shared array', () => {
  const list = db.getSellers();
  assert.deepEqual(list, DEFAULT_SELLERS);
  list.push({ id: 'mutant' });
  assert.equal(DEFAULT_SELLERS.length, 3);
  assert.equal(db.getSellers().length, 3);
});

test('addSeller trims fields and applies documented fallbacks', () => {
  const seller = db.addSeller({ nama: '  Bu Sari  ', nama_toko: ' Sari Batik ', no_wa: '0812 3456 7890' });
  assert.equal(seller.nama, 'Bu Sari');
  assert.equal(seller.nama_toko, 'Sari Batik');
  assert.equal(seller.no_wa, '6281234567890');
  assert.equal(seller.spesialisasi, 'Handicrafts');
  assert.match(seller.email, /@shangyun\.id$/);
  assert.match(seller.id, /^s\d+_[0-9a-z]+$/);
});

test('addSeller falls back to the placeholder number for unusable WhatsApp input', () => {
  const seller = db.addSeller({ nama: 'A', nama_toko: 'B', no_wa: '123' });
  assert.equal(seller.no_wa, '000000000000');
});

test('addProduct coerces numbers and defaults to the first seller', () => {
  const product = db.addProduct({ nama: ' Kipas ', kategori: ' Kain ', harga: '250000', stok: '4' });
  assert.equal(product.nama, 'Kipas');
  assert.equal(product.kategori, 'Kain');
  assert.equal(product.harga, 250000);
  assert.equal(product.stok, 4);
  assert.equal(product.seller_id, 's1');
  assert.equal(product.unggulan, false);
  assert.equal(product.deskripsi, '');
  assert.equal(product.imageUrl, '');
});

test('addProduct maps non-numeric price and stock to zero', () => {
  const product = db.addProduct({ nama: 'X', kategori: 'Y', harga: 'mahal', stok: 'banyak' });
  assert.equal(product.harga, 0);
  assert.equal(product.stok, 0);
});

test('updateProduct returns null for an unknown id', () => {
  assert.equal(db.updateProduct('no-such-id', { nama: 'X' }), null);
});
