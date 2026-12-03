# diagram--linestripebots

ไดอะแกรมและโค้ดตัวอย่างสำหรับ LINE Chatbot, ระบบเทรดเชิงปริมาณ และระบบสมาชิกที่ตัดเงินอัตโนมัติด้วย Stripe

## เว็บไซต์

เปิดดูไดอะแกรมทั้งหมดได้ที่ https://klonewolfz.github.io/diagram--linestripebots/ (GitHub Pages)

## โครงสร้าง

| โฟลเดอร์ | เนื้อหา |
|---|---|
| `stripe-webhook/` | Node.js webhook handler สำหรับ Stripe Billing (แพ็กเกจ 1 / 3 / 6 / 12 เดือน) ดูวิธีใช้ใน `stripe-webhook/README.md` |
| `diagrams/` | ไดอะแกรม HTML ไฟล์เดียว เปิดในเบราว์เซอร์ได้ทันที |

## ไดอะแกรม

| ไฟล์ | ชนิด | เรื่อง |
|---|---|---|
| `line-chatbot-flowchart.html` | Flowchart | LINE Chatbot ตอบข้อความอย่างไร |
| `line-chatbot-sequence.html` | Sequence | LINE ↔ เซิร์ฟเวอร์บอท ↔ AI |
| `options-trade-setup-flowchart.html` | Flowchart | Long Call, Long Put หรือ Hold |
| `quant-options-setup-flowchart.html` | Flowchart | Quant options setup พร้อมกฎตัวเลข |
| `quant-system-flowchart.html` | Flowchart | Quant trading system: สมมติฐานถึงเทรดจริง |
| `quant-club-subscription-flowchart.html` | Flowchart | สมาชิก Quant Trading Club |
| `stripe-renewal-sequence.html` | Sequence | ตัดเงินสมาชิกอัตโนมัติด้วย Stripe |
| `benjakitti-park.html`, `benjakitti-park-full.html` | Axonometric plan | ผังสวนเบญจกิติ (เชิงสัญลักษณ์) |

ไดอะแกรมสร้างด้วย skill [diagram-design](https://github.com/cathrynlavery/diagram-design)

> ไดอะแกรมเกี่ยวกับการเทรดใช้เพื่อการศึกษาเท่านั้น ไม่ใช่คำแนะนำการลงทุน
