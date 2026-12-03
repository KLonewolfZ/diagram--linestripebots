// ที่เก็บข้อมูลสมาชิกแบบไฟล์ JSON สำหรับทดลอง
// ใช้งานจริงให้เปลี่ยนเป็นฐานข้อมูล (PostgreSQL, MySQL, MongoDB ฯลฯ) โดยคงฟังก์ชันชุดเดิมไว้
const fs = require('node:fs');
const path = require('node:path');

const FILE = process.env.STORE_FILE || path.join(__dirname, 'data.json');

function load() {
  try {
    return JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch {
    return { members: {}, processedEvents: {} };
  }
}

function save(db) {
  fs.writeFileSync(FILE, JSON.stringify(db, null, 2));
}

module.exports = {
  // กันประมวลผล event ซ้ำ: Stripe อาจส่ง event เดิมมากกว่าหนึ่งครั้ง
  isProcessed(eventId) {
    return Boolean(load().processedEvents[eventId]);
  },
  markProcessed(eventId) {
    const db = load();
    db.processedEvents[eventId] = new Date().toISOString();
    save(db);
  },

  getMember(memberId) {
    return load().members[memberId] || null;
  },
  findMemberByCustomer(customerId) {
    const members = load().members;
    return Object.values(members).find((m) => m.stripeCustomerId === customerId) || null;
  },
  upsertMember(memberId, fields) {
    const db = load();
    db.members[memberId] = { ...(db.members[memberId] || { memberId }), ...fields, updatedAt: new Date().toISOString() };
    save(db);
    return db.members[memberId];
  },
};
