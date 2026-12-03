// จุดเชื่อมระบบส่งอีเมล / LINE / Discord ของคลับ
// ตอนนี้แค่พิมพ์ log ไว้ ให้เปลี่ยนเป็นบริการส่งข้อความจริง
module.exports = {
  async membershipActivated(member) {
    console.log(`[notify] เปิดสิทธิ์สมาชิก ${member.memberId} ถึง ${member.accessUntil}`);
  },
  async membershipRenewed(member) {
    console.log(`[notify] ต่ออายุสมาชิก ${member.memberId} ถึง ${member.accessUntil}`);
  },
  async paymentFailed(member, payUrl) {
    console.log(`[notify] ตัดเงินไม่ผ่าน ${member.memberId}: กรุณาอัปเดตบัตร ${payUrl || ''}`);
  },
  async membershipEnded(member) {
    console.log(`[notify] สมาชิก ${member.memberId} หมดอายุ / ยกเลิกแล้ว`);
  },
};
