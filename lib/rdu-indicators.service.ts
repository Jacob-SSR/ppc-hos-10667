import { db, withHeavyQuerySlot } from "@/lib/db";
import type { RowDataPacket } from "mysql2";
import { cachedQuery } from "@/lib/cache";
import { DRUG_GROUPS, INDICATORS, drugGroupQuery, indicatorCases, indicatorMetric } from "./rdu-indicators";
import type { ReportFilters, SqlQuery } from "./rdu-indicators";

export const INDICATOR_TTL = 120;
async function query(q: SqlQuery) {
  return (await db.query<RowDataPacket[]>(q.sql, q.params))[0];
}
export async function getIndicatorDrugs(group: string) {
  // Only explicit codes override name matching. No SQL is accepted from env/request.
  const overrides = JSON.parse(process.env.RDU_DRUG_ICODES ?? "{}") as Record<string, string[]>;
  return cachedQuery(["rdu-drugs-v1", group, JSON.stringify(overrides)], () => query(drugGroupQuery(group, overrides)), INDICATOR_TTL);
}
async function groups() {
  const result: Record<string, string[]> = {};
  for (const key of Object.keys(DRUG_GROUPS)) result[key] = (await getIndicatorDrugs(key)).map(r => String(r.icode));
  return result;
}
export async function getIndicatorSummary(f: ReportFilters) {
  // Resolve cached groups before acquiring the report cache's heavy-query slot.
  // Nested semaphore acquisition could deadlock concurrent cache misses.
  const drugGroups = await groups();
  return cachedQuery(["rdu-indicators-v1", f.start, f.end, f.depcode, process.env.RDU_DRUG_ICODES ?? "{}"], async () => {
    const [names] = await db.query<RowDataPacket[]>("SELECT code,name FROM doctor");
    const doctorNames = new Map(names.map(r => [String(r.code), String(r.name)]));
    const indicators = [];
    for (const definition of INDICATORS) {
      try {
        const cases = indicatorCases(definition, f, drugGroups);
        const rows = await query({ sql: `SELECT doctor,SUBSTRING(d,1,7) AS month,COUNT(*) AS n,SUM(num) AS num FROM (${cases.sql}) c GROUP BY doctor,SUBSTRING(d,1,7)`, params: cases.params });
        const doctors = new Map<string, { code: string; name: string; n: number; num: number }>();
        const trend = new Map<string, { month: string; n: number; num: number }>();
        let n = 0, num = 0;
        for (const row of rows) {
          const count = Number(row.n), hit = Number(row.num), code = String(row.doctor), month = String(row.month);
          n += count; num += hit;
          const doctor = doctors.get(code) ?? { code, name: doctorNames.get(code) ?? code, n: 0, num: 0 };
          doctor.n += count; doctor.num += hit; doctors.set(code, doctor);
          const m = trend.get(month) ?? { month, n: 0, num: 0 };
          m.n += count; m.num += hit; trend.set(month, m);
        }
        indicators.push({ ...definition, ...indicatorMetric(definition, n, num),
          doctors: [...doctors.values()].map(d => ({ ...d, ...indicatorMetric(definition, d.n, d.num) })).sort((a,b) => b.n-a.n),
          trend: [...trend.values()].sort((a,b) => a.month.localeCompare(b.month)).map(m => ({ ...m, ...indicatorMetric(definition, m.n, m.num) })), error: null });
      } catch (error) {
        console.error(`RDU indicator ${definition.key} failed`, error);
        indicators.push({ ...definition, ...indicatorMetric(definition, 0, 0), doctors: [], trend: [], error: "คำนวณไม่ได้ กรุณาตรวจโครงสร้าง HOSxP และนิยามตัวชี้วัด" });
      }
    }
    return { ...f, updatedAt: new Date().toISOString(), indicators };
  }, INDICATOR_TTL);
}
export async function getIndicatorDetail(f: ReportFilters, key: string, doctor: string, page: number) {
  const definition = INDICATORS.find(d => d.key === key);
  if (!definition) throw new Error("Unknown indicator");
  const cases = indicatorCases(definition, f, await groups());
  return withHeavyQuerySlot(async () => {
  const where = doctor ? " WHERE doctor=?" : "";
  const params = [...cases.params, ...(doctor ? [doctor] : [])];
  const [total] = await query({ sql: `SELECT COUNT(*) AS n FROM (${cases.sql}) c${where}`, params });
  const rows = await query({ sql: `SELECT * FROM (${cases.sql}) c${where} ORDER BY num DESC,d DESC,id DESC LIMIT 100 OFFSET ?`, params: [...params, (page-1)*100] });
  return { kind: definition.kind, rows, total: Number(total.n), page, pageSize: 100 };
  });
}
