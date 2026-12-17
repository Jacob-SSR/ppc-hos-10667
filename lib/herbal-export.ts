export interface HerbalExportRow {
  vstdate: string; vsttime: string; hn: string; patient_name: string;
  prescriber_id: string; prescriber_name: string; department: string;
  drug_code: string; drug_name: string; qty: number; revenue: number;
}
// Both summaries use IDs, so different doctors/drugs sharing a name stay separate.
// Quantities are summed independently of prescription-line counts.
export function herbalExportSheets(rows: HerbalExportRow[]) {
  const doctors = new Map<string, { code: string; name: string; departments: Set<string>; patients: Set<string>; items: number; qty: number; revenue: number }>();
  const drugs = new Map<string, { code: string; name: string; items: number; qty: number; revenue: number }>();
  for (const r of rows) {
    const doctorKey = r.prescriber_id || r.prescriber_name;
    const d = doctors.get(doctorKey) ?? { code: r.prescriber_id, name: r.prescriber_name, departments: new Set<string>(), patients: new Set<string>(), items: 0, qty: 0, revenue: 0 };
    if (r.department) d.departments.add(r.department);
    if (r.hn) d.patients.add(r.hn);
    d.items++; d.qty += r.qty; d.revenue += r.revenue; doctors.set(doctorKey, d);
    const drugKey = r.drug_code || r.drug_name;
    const drug = drugs.get(drugKey) ?? { code: r.drug_code, name: r.drug_name, items: 0, qty: 0, revenue: 0 };
    drug.items++; drug.qty += r.qty; drug.revenue += r.revenue; drugs.set(drugKey, drug);
  }
  return [
    { name: "สรุปรายแพทย์", rows: [...doctors.values()].sort((a,b) => b.items-a.items).map((d,i) => ({
      อันดับ: i+1, รหัสผู้สั่งจ่าย: d.code, ผู้สั่งจ่าย: d.name, แผนก: [...d.departments].sort().join(", "),
      จำนวนรายการ: d.items, ผู้ป่วยไม่ซ้ำ: d.patients.size, จำนวนรวม: d.qty, มูลค่า: d.revenue, สัดส่วน: rows.length ? Math.round(d.items*1000/rows.length)/10 : 0,
    })) },
    { name: "สรุปรายยา", rows: [...drugs.values()].sort((a,b) => b.qty-a.qty).map((d,i) => ({ อันดับ: i+1, รหัสยา: d.code, ยาสมุนไพร: d.name, จำนวนรายการ: d.items, จำนวนรวม: d.qty, มูลค่า: d.revenue })) },
    { name: "ข้อมูลดิบ", rows: rows.map(r => ({ วันที่: r.vstdate, เวลา: r.vsttime, HN: r.hn, ชื่อผู้ป่วย: r.patient_name, รหัสผู้สั่งจ่าย: r.prescriber_id, ผู้สั่งจ่าย: r.prescriber_name, แผนก: r.department, รหัสยา: r.drug_code, ยาสมุนไพร: r.drug_name, จำนวน: r.qty, มูลค่า: r.revenue })) },
  ];
}
