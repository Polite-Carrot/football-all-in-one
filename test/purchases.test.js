const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const IOS_PRODUCT_ID = 'com.politecarrot.footballallinone.remove_ads';

/* js/purchases.js against a fake NativePurchases plugin. `owned` is what the
   store says the player owns; each test reshapes the plugin as it needs. */
function setup({ platform = 'ios', native = true, stored = null, fail = false } = {}) {
  const calls = [];
  const productId = platform === 'ios' ? IOS_PRODUCT_ID : 'remove_ads';
  const storage = new Map(stored === null ? [] : [['footballaio.removeAds.v1', stored]]);
  const store = { owned: [], pending: false, fail };
  const plugin = {
    async getPurchases(opts) {
      calls.push(['getPurchases', opts]);
      if (store.fail) throw new Error('offline');
      const list = store.owned.map(id => ({ productIdentifier: id, purchaseState: '1' }));
      if (store.pending) list.push({ productIdentifier: productId, purchaseState: '2' });
      return { purchases: list };
    },
    async restorePurchases() { calls.push(['restorePurchases']); },
    async getProducts(opts) {
      calls.push(['getProducts', opts]);
      return { products: [{ identifier: productId, priceString: '£1.99', title: 'Remove Ads' }] };
    },
    async purchaseProduct(opts) {
      calls.push(['purchaseProduct', opts]);
      if (store.reject) { const e = new Error(store.reject.message); e.code = store.reject.code; throw e; }
      store.owned.push(productId);
      return { productIdentifier: productId, transactionId: '1' };
    },
    async addListener(name, fn) { calls.push(['addListener', name]); store.listener = fn; },
  };
  const docListeners = [];
  const context = vm.createContext({
    console: { warn() {} }, Date, setTimeout, Promise,
    document: { visibilityState: 'visible', addEventListener: (t, fn) => docListeners.push(fn) },
    Capacitor: { isNativePlatform: () => native, getPlatform: () => platform, registerPlugin: () => plugin },
    Store: { read: k => (storage.has(k) ? storage.get(k) : null), write: (k, v) => { storage.set(k, v); return true; } },
  });
  context.window = context;
  vm.runInContext(fs.readFileSync('js/purchases.js', 'utf8'), context);
  const settle = () => new Promise(r => setImmediate(r));
  return { P: context.Purchases, plugin, store, calls, storage, settle, docListeners };
}

test('a fresh install that owns nothing shows ads and the store price', async () => {
  const f = setup();
  await f.settle(); await f.P.refresh();
  assert.equal(f.P.PRODUCT_ID, IOS_PRODUCT_ID);
  const lookup = f.calls.find(call => call[0] === 'getProducts')[1];
  assert.equal(JSON.stringify(lookup), JSON.stringify({ productIdentifiers: [IOS_PRODUCT_ID], productType: 'inapp' }));
  assert.equal(f.P.adsRemoved(), false);
  assert.equal(f.P.status().price, '£1.99');
});

test('buying removes ads and is remembered locally', async () => {
  const f = setup();
  await f.P.refresh();
  assert.equal(await f.P.buy(), 'owned');
  assert.equal(f.P.adsRemoved(), true);
  assert.equal(f.storage.get('footballaio.removeAds.v1'), '1');
  const buy = f.calls.find(c => c[0] === 'purchaseProduct')[1];
  assert.equal(buy.productIdentifier, IOS_PRODUCT_ID);
  assert.equal(buy.isConsumable, false);
});

test('Android keeps remove_ads for product lookup and non-consumable purchase', async () => {
  const fixture = setup({ platform: 'android' });
  await fixture.settle(); await fixture.P.refresh();
  assert.equal(fixture.P.PRODUCT_ID, 'remove_ads');
  const lookup = fixture.calls.find(call => call[0] === 'getProducts')[1];
  assert.equal(JSON.stringify(lookup), JSON.stringify({ productIdentifiers: ['remove_ads'], productType: 'inapp' }));
  assert.equal(await fixture.P.buy(), 'owned');
  const purchase = fixture.calls.find(call => call[0] === 'purchaseProduct')[1];
  assert.equal(purchase.productIdentifier, 'remove_ads');
  assert.equal(purchase.isConsumable, false);
  assert.equal(fixture.P.adsRemoved(), true);
});

test('iOS does not restore the Android product ID as its own entitlement', async () => {
  const fixture = setup();
  await fixture.settle(); await fixture.P.refresh();
  fixture.store.owned.push('remove_ads');
  assert.equal(await fixture.P.restore(), false);
  assert.equal(fixture.P.adsRemoved(), false);
});

test('iOS asks only for current entitlements, so refunds drop out', async () => {
  const f = setup({ stored: '1' });
  assert.equal(f.P.adsRemoved(), true, 'cache trusted at launch');
  await f.settle(); await f.P.refresh();
  assert.equal(JSON.stringify(f.calls.find(c => c[0] === 'getPurchases')[1]), '{"onlyCurrentEntitlements":true}');
  assert.equal(f.P.adsRemoved(), false, 'store says not owned (refunded) -> ads back');
  assert.equal(f.calls.some(c => c[0] === 'restorePurchases'), false, 'launch never triggers the Apple ID sheet');
});

test('a failed store query keeps the cached purchase', async () => {
  const f = setup({ stored: '1', fail: true });
  await f.settle(); await f.P.refresh();
  assert.equal(f.P.adsRemoved(), true);
});

test('cancelling says cancelled and changes nothing', async () => {
  const f = setup({ platform: 'android' });
  f.store.reject = { code: 'USER_CANCELED', message: 'Purchase is not purchased' };
  assert.equal(await f.P.buy(), 'cancelled');
  assert.equal(f.P.adsRemoved(), false);
  const g = setup();
  g.store.reject = { message: 'User cancelled' };
  assert.equal(await g.P.buy(), 'cancelled');
});

test('pending payments wait, then unlock on the next check', async () => {
  const f = setup({ platform: 'android' });
  f.store.reject = { message: 'Purchase is pending' };
  assert.equal(await f.P.buy(), 'pending');
  assert.equal(f.P.status().pending, true);
  assert.equal(f.P.adsRemoved(), false);
  f.store.owned.push('remove_ads');
  await f.P.refresh();
  assert.equal(f.P.adsRemoved(), true);
  assert.equal(f.P.status().pending, false);
});

test('Android pending purchase found on launch shows as pending, not owned', async () => {
  const f = setup({ platform: 'android' });
  f.store.pending = true;
  await f.settle(); await f.P.refresh();
  assert.equal(f.P.adsRemoved(), false);
  assert.equal(f.P.status().pending, true);
});

test('Android launch acknowledges outstanding purchases before reading them', async () => {
  const f = setup({ platform: 'android' });
  await f.settle(); await f.P.refresh();
  const names = f.calls.map(c => c[0]);
  assert.ok(names.indexOf('restorePurchases') > -1);
  assert.ok(names.indexOf('restorePurchases') < names.indexOf('getPurchases'));
});

test('"already owned" on Android turns into a restore', async () => {
  const f = setup({ platform: 'android' });
  f.store.owned.push('remove_ads');
  f.store.reject = { code: 'ITEM_ALREADY_OWNED', message: 'Purchase is not purchased' };
  assert.equal(await f.P.buy(), 'owned');
  assert.equal(f.P.adsRemoved(), true);
});

for (const platform of ['ios', 'android']) {
  test('Restore finds a purchase made on another ' + platform + ' device', async () => {
    const fixture = setup({ platform });
    await fixture.settle(); await fixture.P.refresh();
    fixture.store.owned.push(platform === 'ios' ? IOS_PRODUCT_ID : 'remove_ads');
    assert.equal(await fixture.P.restore(), true);
    assert.equal(fixture.P.adsRemoved(), true);
  });
}

test('a stale query that started before the purchase cannot undo it', async () => {
  const f = setup();
  await f.settle(); await f.P.refresh();
  let release;
  const real = f.plugin.getPurchases;
  f.plugin.getPurchases = () => new Promise(r => { release = () => r({ purchases: [] }); });
  const slow = f.P.refresh();
  f.plugin.getPurchases = real;
  assert.equal(await f.P.buy(), 'owned');
  release(); await slow;
  assert.equal(f.P.adsRemoved(), true);
});

test('iOS listens for Ask to Buy approvals and refunds', async () => {
  const f = setup();
  await f.settle();
  assert.ok(f.calls.some(c => c[0] === 'addListener' && c[1] === 'transactionUpdated'));
  f.store.owned.push(IOS_PRODUCT_ID);
  f.store.listener({}); await f.settle(); await f.settle();
  assert.equal(f.P.adsRemoved(), true);
});

test('the web build has no store', async () => {
  const f = setup({ native: false, platform: 'web' });
  assert.equal(f.P.available(), false);
  assert.equal(await f.P.buy(), 'failed');
  assert.equal(f.calls.length, 0);
});
