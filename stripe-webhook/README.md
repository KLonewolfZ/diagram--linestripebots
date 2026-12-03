# Stripe Webhook: ตัดเงินสมาชิกอัตโนมัติ

เซิร์ฟเวอร์ Node.js (Express) สำหรับรับ webhook ของ Stripe Billing ตาม Sequence diagram ของ Quant Trading Club
รองรับแพ็กเกจ 1, 3, 6 และ 12 เดือน

## ไฟล์

| ไฟล์ | หน้าที่ |
|---|---|
| `server.js` | Express app: `/webhook`, `/create-checkout-session`, `/billing-portal`, `/members/:id/access` |
| `handlers.js` | จัดการ event 4 ตัวตามผัง |
| `store.js` | เก็บข้อมูลสมาชิกในไฟล์ JSON (เปลี่ยนเป็นฐานข้อมูลจริงก่อนใช้งาน) |
| `notify.js` | จุดส่งอีเมล / LINE แจ้งสมาชิก (ตอนนี้พิมพ์ log) |
| `test.js` | ทดสอบ webhook แบบเซ็น event เอง ไม่ต้องต่อ Stripe |

## Event ที่จัดการ

| Event | สิ่งที่ทำ |
|---|---|
| `checkout.session.completed` | ผูกสมาชิกกับ customer / subscription แล้วเปิดสิทธิ์ |
| `invoice.paid` | ตั้งวันหมดอายุเป็นวันสิ้นรอบบิล (ทุกรอบต่ออายุ) |
| `invoice.payment_failed` | ตั้งสถานะ `past_due` และแจ้งให้อัปเดตบัตร (Stripe retry เอง) |
| `customer.subscription.deleted` | ปิดสิทธิ์ |

## เริ่มใช้งาน

1. สร้าง Product ใน Stripe และ Price แบบ recurring 4 ตัว:
   - 1 เดือน: `month` × 1
   - 3 เดือน: `month` × 3
   - 6 เดือน: `month` × 6
   - 1 ปี: `year` × 1
2. คัดลอก `.env.example` เป็น `.env` แล้วใส่คีย์และ Price ID
3. ติดตั้งและรัน:

```bash
npm install
```

```bash
npm start
```

4. ทดสอบกับ Stripe จริงในเครื่องด้วย Stripe CLI แล้วนำค่า `whsec_...` ที่ได้ไปใส่ใน `.env`:

```bash
stripe listen --forward-to localhost:3000/webhook
```

## ทดสอบ

```bash
npm test
```

## ก่อนขึ้นระบบจริง

- เปลี่ยน `store.js` เป็นฐานข้อมูลจริง และตั้ง event id เป็น unique key
- เปลี่ยน `notify.js` ให้ส่งอีเมลหรือข้อความจริง
- เปิด Smart Retries และ Customer Portal ใน Stripe Dashboard
- เพิ่ม webhook endpoint ใน Dashboard และเลือกเฉพาะ 4 event ข้างบน
