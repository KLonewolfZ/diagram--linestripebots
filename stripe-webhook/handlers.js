// ตัวจัดการ webhook แต่ละ event ตาม Sequence diagram
const store = require('./store');
const notify = require('./notify');

const toIso = (unix) => new Date(unix * 1000).toISOString();

// API เวอร์ชันใหม่ของ Stripe ย้าย invoice.subscription ไปไว้ที่ invoice.parent.subscription_details
// จึงอ่านทั้งสองตำแหน่ง เพื่อให้ใช้ได้กับบัญชีที่ตั้ง API version เก่าด้วย
function invoiceSubscription(invoice) {
  const details = invoice.parent?.subscription_details;
  const sub = details?.subscription ?? invoice.subscription;
  return {
    subscriptionId: typeof sub === 'string' ? sub : sub?.id,
    metadata: details?.metadata ?? invoice.subscription_details?.metadata ?? {},
  };
}

// วันสิ้นสุดรอบบิลที่เพิ่งจ่าย อ่านจากบรรทัดของ invoice (ใช้ได้ทุกแพ็กเกจ 1/3/6/12 เดือน)
function invoicePeriodEnd(invoice) {
  const ends = (invoice.lines?.data || []).map((line) => line.period?.end).filter(Boolean);
  return ends.length ? Math.max(...ends) : null;
}

// หา memberId: จาก metadata ที่ใส่ตอนสร้าง Checkout ก่อน ถ้าไม่มีค่อยหาจาก customer id
function resolveMemberId(metadata, customerId) {
  if (metadata?.memberId) return metadata.memberId;
  return store.findMemberByCustomer(customerId)?.memberId || null;
}

const handlers = {
  // สมัครครั้งแรกสำเร็จ: ผูกสมาชิกกับ customer / subscription ของ Stripe
  async 'checkout.session.completed'(session) {
    if (session.mode !== 'subscription') return;
    const memberId = session.client_reference_id || session.metadata?.memberId;
    if (!memberId) throw new Error(`checkout ${session.id} ไม่มี memberId`);
    const member = store.upsertMember(memberId, {
      stripeCustomerId: session.customer,
      stripeSubscriptionId: session.subscription,
      plan: session.metadata?.plan || null,
      status: 'active',
    });
    await notify.membershipActivated(member);
  },

  // ตัดเงินสำเร็จ (ทั้งรอบแรกและทุกรอบต่ออายุ): ขยายสิทธิ์ถึงสิ้นรอบบิล
  async 'invoice.paid'(invoice) {
    const { subscriptionId, metadata } = invoiceSubscription(invoice);
    if (!subscriptionId) return; // invoice ที่ไม่ได้มาจาก subscription
    const memberId = resolveMemberId(metadata, invoice.customer);
    if (!memberId) throw new Error(`invoice ${invoice.id} หาสมาชิกไม่พบ`);
    const periodEnd = invoicePeriodEnd(invoice);
    const before = store.getMember(memberId);
    // event อาจมาไม่เรียงลำดับ จึงเก็บวันหมดอายุที่ไกลที่สุดไว้เสมอ ไม่ให้ invoice เก่าย่นสิทธิ์
    const candidates = [before?.accessUntil, periodEnd && toIso(periodEnd)].filter(Boolean);
    const member = store.upsertMember(memberId, {
      stripeCustomerId: invoice.customer,
      stripeSubscriptionId: subscriptionId,
      status: 'active',
      accessUntil: candidates.length ? candidates.sort().at(-1) : null,
      lastInvoiceId: invoice.id,
    });
    if (invoice.billing_reason === 'subscription_cycle') await notify.membershipRenewed(member);
  },

  // ตัดเงินไม่ผ่าน: Stripe จะ retry เอง เราแค่ติดสถานะและขอให้สมาชิกอัปเดตบัตร
  async 'invoice.payment_failed'(invoice) {
    const { subscriptionId, metadata } = invoiceSubscription(invoice);
    if (!subscriptionId) return;
    const memberId = resolveMemberId(metadata, invoice.customer);
    if (!memberId) throw new Error(`invoice ${invoice.id} หาสมาชิกไม่พบ`);
    const member = store.upsertMember(memberId, { status: 'past_due', lastFailedInvoiceId: invoice.id });
    await notify.paymentFailed(member, invoice.hosted_invoice_url);
  },

  // subscription สิ้นสุด (retry ครบแล้วไม่ผ่าน หรือสมาชิกยกเลิก): ปิดสิทธิ์
  async 'customer.subscription.deleted'(subscription) {
    const memberId = resolveMemberId(subscription.metadata, subscription.customer);
    if (!memberId) throw new Error(`subscription ${subscription.id} หาสมาชิกไม่พบ`);
    const member = store.upsertMember(memberId, { status: 'canceled', accessUntil: new Date().toISOString() });
    await notify.membershipEnded(member);
  },
};

module.exports = { handlers, invoiceSubscription, invoicePeriodEnd };
