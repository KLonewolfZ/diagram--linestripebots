// ทดสอบ webhook แบบไม่ต้องต่อ Stripe จริง: เซ็น event ด้วย secret ทดสอบแล้วยิงเข้าเซิร์ฟเวอร์
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

process.env.STORE_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'club-')), 'data.json');
const Stripe = require('stripe');
const { createApp } = require('./server');
const store = require('./store');

const SECRET = 'whsec_test_secret';
const stripe = new Stripe('sk_test_placeholder');
const day = 86400;
const now = Math.floor(Date.now() / 1000);

function event(id, type, object) {
  return { id, object: 'event', type, data: { object } };
}
function invoice(id, { reason = 'subscription_cycle', end = now + 30 * day, legacy = false } = {}) {
  const base = { id, object: 'invoice', customer: 'cus_1', billing_reason: reason, hosted_invoice_url: 'https://pay.example/inv',
                 lines: { data: [{ period: { start: end - 30 * day, end } }] } };
  // legacy = รูปแบบ API เวอร์ชันเก่า ที่ subscription อยู่บน invoice โดยตรง
  return legacy
    ? { ...base, subscription: 'sub_1', subscription_details: { metadata: { memberId: 'm42' } } }
    : { ...base, parent: { type: 'subscription_details', subscription_details: { subscription: 'sub_1', metadata: { memberId: 'm42' } } } };
}

async function main() {
  const server = createApp({ stripe, webhookSecret: SECRET }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = async (evt, secret = SECRET) => {
    const payload = JSON.stringify(evt);
    const header = await stripe.webhooks.generateTestHeaderStringAsync({ payload, secret });
    const r = await fetch(`${base}/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': header }, body: payload });
    return { status: r.status, body: await r.text() };
  };
  const access = async () => (await fetch(`${base}/members/m42/access`)).json();
  let passed = 0;
  const step = async (name, fn) => { await fn(); passed++; console.log(`  ✓ ${name}`); };

  try {
    await step('ลายเซ็นผิดถูกปฏิเสธ 400', async () => {
      const r = await send(event('evt_bad', 'invoice.paid', invoice('in_x')), 'whsec_wrong');
      assert.equal(r.status, 400);
    });

    await step('checkout.session.completed เปิดสิทธิ์ครั้งแรก', async () => {
      const r = await send(event('evt_1', 'checkout.session.completed', {
        id: 'cs_1', object: 'checkout.session', mode: 'subscription', client_reference_id: 'm42',
        customer: 'cus_1', subscription: 'sub_1', metadata: { memberId: 'm42', plan: '1m' } }));
      assert.equal(r.status, 200);
      assert.equal(store.getMember('m42').status, 'active');
    });

    await step('invoice.paid รอบแรกตั้งวันหมดอายุ', async () => {
      await send(event('evt_2', 'invoice.paid', invoice('in_1', { reason: 'subscription_create' })));
      assert.equal((await access()).active, true);
    });

    await step('invoice.paid รอบต่ออายุขยายวันหมดอายุ (รูปแบบ API ใหม่)', async () => {
      const end = now + 60 * day;
      await send(event('evt_3', 'invoice.paid', invoice('in_2', { end })));
      assert.equal(store.getMember('m42').accessUntil, new Date(end * 1000).toISOString());
    });

    await step('อ่าน invoice รูปแบบ API เก่าได้', async () => {
      const end = now + 90 * day;
      await send(event('evt_4', 'invoice.paid', invoice('in_3', { end, legacy: true })));
      assert.equal(store.getMember('m42').accessUntil, new Date(end * 1000).toISOString());
    });

    await step('event ซ้ำไม่ประมวลผลซ้ำ', async () => {
      const r = await send(event('evt_4', 'invoice.paid', invoice('in_3', { legacy: true })));
      assert.match(r.body, /duplicate/);
    });

    await step('invoice.payment_failed ตั้งสถานะ past_due', async () => {
      await send(event('evt_5', 'invoice.payment_failed', invoice('in_4')));
      assert.equal(store.getMember('m42').status, 'past_due');
      assert.equal((await access()).active, false);
    });

    await step('customer.subscription.deleted ปิดสิทธิ์', async () => {
      await send(event('evt_6', 'customer.subscription.deleted', {
        id: 'sub_1', object: 'subscription', customer: 'cus_1', metadata: { memberId: 'm42' } }));
      assert.equal(store.getMember('m42').status, 'canceled');
    });

    await step('หาสมาชิกไม่พบตอบ 500 ให้ Stripe ส่งซ้ำ', async () => {
      const r = await send(event('evt_7', 'customer.subscription.deleted', { id: 'sub_9', customer: 'cus_unknown', metadata: {} }));
      assert.equal(r.status, 500);
      assert.equal(store.isProcessed('evt_7'), false);
    });

    await step('event ที่ไม่รู้จักตอบ 200 และข้ามไป', async () => {
      const r = await send(event('evt_8', 'customer.created', { id: 'cus_2' }));
      assert.equal(r.status, 200);
      assert.match(r.body, /ignored/);
    });

    console.log(`\nผ่าน ${passed} ข้อ`);
  } finally {
    server.close();
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
