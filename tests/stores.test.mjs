import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { get } from 'svelte/store';

// The theme and auth stores only touch browser storage when `window` exists, so these
// tests stand in a tiny fake browser and load a fresh copy of the store per case.

const THEME_KEY = 'shangyun.theme.v1';
const AUTH_KEY = 'shangyun.auth.user.v1';
const ROLE_KEY = 'shangyun.current_user.v1';

function fakeStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

let storage;

async function loadStore({ seed = {}, prefersLight = false } = {}) {
  storage = fakeStorage(seed);
  const attributes = {};
  globalThis.localStorage = storage;
  globalThis.sessionStorage = fakeStorage();
  globalThis.window = {
    localStorage: storage,
    sessionStorage: globalThis.sessionStorage,
    matchMedia: () => ({ matches: prefersLight, addEventListener() {} })
  };
  globalThis.document = {
    documentElement: {
      attributes,
      style: {},
      setAttribute(name, value) {
        attributes[name] = value;
      }
    }
  };
  // A unique query keeps each case on its own module instance.
  const url = new URL('../src/stores/store.js', import.meta.url);
  url.search = `?case=${Math.random().toString(36).slice(2)}`;
  return import(url.href);
}

beforeEach(() => {
  delete globalThis.window;
  delete globalThis.document;
  delete globalThis.localStorage;
  delete globalThis.sessionStorage;
});

test('theme defaults to dark and writes the attribute on the document', async () => {
  const { theme } = await loadStore();
  assert.equal(get(theme), 'dark');
  assert.equal(globalThis.document.documentElement.attributes['data-theme'], 'dark');
});

test('theme follows a light system preference when nothing was saved', async () => {
  const { theme } = await loadStore({ prefersLight: true });
  assert.equal(get(theme), 'light');
});

test('a saved theme wins over the system preference', async () => {
  const { theme } = await loadStore({ seed: { [THEME_KEY]: 'dark' }, prefersLight: true });
  assert.equal(get(theme), 'dark');
});

test('an unrecognised saved theme is ignored', async () => {
  const { theme } = await loadStore({ seed: { [THEME_KEY]: 'sepia' } });
  assert.equal(get(theme), 'dark');
});

test('setting and toggling the theme persists it', async () => {
  const { theme } = await loadStore();
  theme.set('light');
  assert.equal(storage.getItem(THEME_KEY), 'light');
  assert.equal(globalThis.document.documentElement.attributes['data-theme'], 'light');

  theme.toggle();
  assert.equal(get(theme), 'dark');
  assert.equal(storage.getItem(THEME_KEY), 'dark');
});

test('auth starts signed out and restores a saved user', async () => {
  const signedOut = await loadStore();
  assert.equal(get(signedOut.authUser), null);

  const saved = { id: 'u1', role: 'seller', seller_id: 's2' };
  const signedIn = await loadStore({ seed: { [AUTH_KEY]: JSON.stringify(saved) } });
  assert.deepEqual(get(signedIn.authUser), saved);
  assert.equal(get(signedIn.currentRole), 'seller');
  assert.equal(get(signedIn.activeSellerId), 's2');
});

test('login persists the user and logout clears the saved copy', async () => {
  const { authUser } = await loadStore();
  const user = { id: 'u2', role: 'admin' };

  authUser.login(user);
  assert.deepEqual(get(authUser), user);
  assert.equal(storage.getItem(AUTH_KEY), JSON.stringify(user));

  authUser.logout();
  assert.equal(get(authUser), null);
  assert.equal(storage.getItem(AUTH_KEY), null);
});

test('a corrupt saved user does not break the store', async () => {
  const { authUser } = await loadStore({ seed: { [AUTH_KEY]: '{not json' } });
  assert.equal(get(authUser), null);
});

test('the demo role falls back to buyer when the saved value is unknown', async () => {
  const unknown = await loadStore({ seed: { [ROLE_KEY]: 'superadmin' } });
  assert.equal(get(unknown.currentRole), 'pembeli');

  const known = await loadStore({ seed: { [ROLE_KEY]: 'seller' } });
  assert.equal(get(known.currentRole), 'seller');
});
