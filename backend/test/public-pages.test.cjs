const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
test('all five public website pages have complete default content', () => {
  const src = read('src/content/public-pages.ts');
  for (const slug of ['about','contact','terms','privacy','risk-disclosure']) {
    assert.match(src, new RegExp(`"${slug}"`));
  }
  assert.match(src, /Data Protection Act, 2019/);
  assert.match(src, /Risk Guard/);
});
test('public pages are readable without the subscriber authentication guard', () => {
  const src = read('src/content/public-pages.controller.ts');
  assert.match(src, /@Controller\('public\/pages'\)/);
  assert.match(src, /@Get\(':slug'\)/);
  assert.doesNotMatch(src, /@UseGuards/);
});
test('admin page editing is permission protected, validated and audited', () => {
  const src = read('src/admin/admin.controller.ts');
  assert.match(src, /@Get\('public-pages'\) @RequirePermissions\('admin\.settings\.manage'\)/);
  assert.match(src, /@Patch\('public-pages\/:slug'\) @RequirePermissions\('admin\.settings\.manage'\)/);
  assert.match(src, /PUBLIC_PAGE_UPDATED/);
  assert.match(src, /body\.length>30000/);
});
test('public footer and admin console expose all five editable pages', () => {
  const src = read('../TradeVanta_Release_0.3.0_Preview.html');
  for (const slug of ['about','contact','terms','privacy','risk-disclosure']) assert.ok(src.includes(`tvLoadPublicPage('${slug}')`));
  assert.match(src, /Public Website Pages/);
  assert.match(src, /tvPublicSaveAdminPage/);
});
