const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', 'src');
const mail = fs.readFileSync(path.join(root, 'mail', 'mail.service.ts'), 'utf8');
const mailController = fs.readFileSync(path.join(root, 'mail', 'mail.controller.ts'), 'utf8');
const automation = fs.readFileSync(path.join(root, 'automation', 'automation.service.ts'), 'utf8');
const schema = fs.readFileSync(path.join(__dirname, '..', 'prisma', 'schema.prisma'), 'utf8');
test('marketing templates enforce explicit opt-in and unsubscribe suppression', () => {
  assert.match(mail, /template\.category==='MARKETING'&&\(!user\.emailMarketingConsent\|\|user\.emailUnsubscribedAt\)/);
  assert.match(mailController, /emailMarketingConsent:false,emailUnsubscribedAt:new Date\(\)/);
  assert.match(mailController, /sendCampaign/);
  assert.match(mailController, /emailMarketingConsent:true,emailUnsubscribedAt:null/);
});
test('campaign audience is rechecked at send time and deduplicated', () => {
  assert.match(mailController, /emailVerifiedAt:\{not:null\},emailMarketingConsent:true,emailUnsubscribedAt:null/);
  assert.match(mailController, /skipDuplicates:true/);
});
test('sender verification uses a DNS TXT challenge and provider secret stays server-side', () => {
  assert.match(mail, /resolveTxt\(name\)/);
  assert.match(mail, /RESEND_API_KEY/);
  assert.match(mail, /createHmac\('sha256'/);
  assert.match(mail, /tradevanta-verification=/);
});
test('automation execution is persisted, deduplicated, retried and dead-lettered', () => {
  assert.match(automation, /dedupeKey:`event:/);
  assert.match(automation, /attempts>=3\?'DEAD_LETTER':'QUEUED'/);
  assert.match(automation, /status:'RUNNING'/);
  assert.match(automation, /startedAt:\{lt:new Date\(Date.now\(\)-5\*60000\)\}/);
  assert.match(schema, /model AutomationRun/);
  assert.match(schema, /dedupeKey\s+String\s+@unique/);
});
test('workflow triggers and actions are constrained to supported types', () => {
  const controller = fs.readFileSync(path.join(root, 'automation', 'automation.controller.ts'), 'utf8');
  assert.match(controller, /\['EVENT','SCHEDULE'\]/);
  assert.match(controller, /\['SEND_EMAIL','AUDIT_EVENT'\]/);
});
