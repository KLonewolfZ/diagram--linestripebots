require('dotenv').config();
const express = require('express');
const Stripe = require('stripe');
const store = require('./store');
const { handlers } = require('./handlers');

// แพ็กเกจของคลับ -> Price ID ใน Stripe (Price แบบ recurring)
//   1 เดือน  interval=month, interval_count=1
//   3 เดือน  interval=month, interval_count=3
//   6 เดือน  interval=month, interval_count=6
//   1 ปี    interval=year,  interval_count=1
const PLANS = {
  '1m': process.env.PRICE_1M,
  '3m': process.env.PRICE_3M,
  '6m': process.env.PRICE_6M,
  '12m': process.env.PRICE_12M,
};

function createApp({ stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_placeholder'),
                     webhookSecret = process.env.STRIPE_WEBHOOK_SECRET } = {}) {
  const app = express();

  // ① Stripe -> Club Server: webhook
  // ต้องรับ body แบบ raw (Buffer) เพื่อให้ตรวจลายเซ็นได้ จึงประกาศก่อน express.json()
  app.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
    let event;
    try {
      event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], webhookSecret);
    } catch (err) {
      console.warn(`[webhook] ลายเซ็นไม่ถูกต้อง: ${err.message}`);
      return res.status(400).send('invalid signature');
    }

    if (store.isProcessed(event.id)) return res.json({ received: true, duplicate: true });

    const handler = handlers[event.type];
    if (!handler) return res.json({ received: true, ignored: event.type });

    try {
      await handler(event.data.object);
      store.markProcessed(event.id);
      res.json({ received: true });
    } catch (err) {
      // ตอบ 500 เพื่อให้ Stripe ส่ง event นี้ซ้ำภายหลัง
      console.error(`[webhook] ${event.type} ${event.id} ล้มเหลว: ${err.message}`);
      res.status(500).send('handler error');
    }
  });

  app.use(express.json());

  // ② สมาชิก -> Club Server: เลือกแพ็กเกจ แล้วสร้างหน้า Checkout ของ Stripe
  app.post('/create-checkout-session', async (req, res) => {
    const { memberId, plan, email } = req.body || {};
    const price = PLANS[plan];
    if (!memberId || !price) return res.status(400).json({ error: 'ต้องระบุ memberId และ plan เป็น 1m, 3m, 6m หรือ 12m' });
    try {
      const existing = store.getMember(memberId);
      const session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        line_items: [{ price, quantity: 1 }],
        client_reference_id: memberId,
        ...(existing?.stripeCustomerId ? { customer: existing.stripeCustomerId } : { customer_email: email }),
        metadata: { memberId, plan },
        // ใส่ memberId ไว้ใน subscription ด้วย invoice ทุกรอบจะพกค่านี้มา
        subscription_data: { metadata: { memberId, plan } },
        success_url: `${process.env.APP_URL}/member?checkout=success`,
        cancel_url: `${process.env.APP_URL}/pricing?checkout=cancel`,
      });
      res.json({ url: session.url });
    } catch (err) {
      console.error(`[checkout] ${err.message}`);
      res.status(500).json({ error: 'สร้าง checkout ไม่สำเร็จ' });
    }
  });

  // ให้สมาชิกเข้าไปอัปเดตบัตรหรือยกเลิกเองผ่าน Stripe Customer Portal
  app.post('/billing-portal', async (req, res) => {
    const member = store.getMember(req.body?.memberId);
    if (!member?.stripeCustomerId) return res.status(404).json({ error: 'ไม่พบสมาชิก' });
    try {
      const portal = await stripe.billingPortal.sessions.create({
        customer: member.stripeCustomerId,
        return_url: `${process.env.APP_URL}/member`,
      });
      res.json({ url: portal.url });
    } catch (err) {
      console.error(`[portal] ${err.message}`);
      res.status(500).json({ error: 'เปิด billing portal ไม่สำเร็จ' });
    }
  });

  // เช็คว่าสมาชิกยังมีสิทธิ์อยู่ไหม (ใช้ก่อนให้เข้ากลุ่ม / ดูสัญญาณ)
  app.get('/members/:id/access', (req, res) => {
    const m = store.getMember(req.params.id);
    const active = Boolean(m && m.status === 'active' && m.accessUntil && new Date(m.accessUntil) > new Date());
    res.json({ memberId: req.params.id, active, status: m?.status || 'none', accessUntil: m?.accessUntil || null });
  });

  return app;
}

if (require.main === module) {
  if (!process.env.STRIPE_WEBHOOK_SECRET) {
    console.error('ยังไม่ได้ตั้ง STRIPE_WEBHOOK_SECRET ใน .env');
    process.exit(1);
  }
  const port = Number(process.env.PORT) || 3000;
  createApp().listen(port, () => console.log(`Club server พร้อมที่ http://localhost:${port}`));
}

module.exports = { createApp };
