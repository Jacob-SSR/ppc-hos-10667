// Definitions ported from the supplied rdu-hosxp/config.php. These are report
// definitions, separate from the existing ASU dashboard's local definitions.
export interface Indicator {
  key: string; group: string; label: string;
  kind: "ed" | "visit" | "patient" | "ipd";
  op: "<=" | ">=" | "count0"; target: number;
  drug?: string; pdx?: string; dx?: string; exclude?: string;
  minAge?: number; maxAge?: number; ageOrDx?: string;
  denominatorDrug?: string; distinct2?: boolean; afterDx?: boolean;
}
export const INDICATORS: Indicator[] = [
  { key: "ED", group: "ภาพรวม", label: "ยาในบัญชียาหลักแห่งชาติ", kind: "ed", op: ">=", target: 90 },
  { key: "URI", group: "ASU", label: "ATB ใน URI / หลอดลมอักเสบเฉียบพลัน", kind: "visit", pdx: "^(J0[0-6]|J09|J1[01]|J2[01]|H65[019]|H66[049]|H72|H730)", exclude: "^(J1[2-8]|J85|J86|J440|N3[09]|L0[0-8])", drug: "ATB", op: "<=", target: 20 },
  { key: "AD", group: "ASU", label: "ATB ในอุจจาระร่วงเฉียบพลัน", kind: "visit", pdx: "^(A00|A020|A03|A04|A05|A06[01239]|A07|A08|A09|K52[89])", exclude: "^(J1[2-8]|N3[09])", drug: "ATB", op: "<=", target: 20 },
  { key: "FTW", group: "ASU", label: "ATB ในบาดแผลสดจากอุบัติเหตุ", kind: "visit", pdx: "^(S[0-9]1|T01|T14[01])", exclude: "^(W5[3-9]|X2[0-9]|W64)", drug: "ATB", op: "<=", target: 40 },
  { key: "APL", group: "ASU", label: "ATB ในหญิงคลอดปกติทางช่องคลอด (ตามวันจำหน่าย)", kind: "ipd", pdx: "^O80", exclude: "^(O70[23]|O411|O75[23]|O85|O86)", drug: "ATB", op: "<=", target: 10 },
  { key: "NSAID2", group: "NCD", label: "NSAIDs ซ้ำซ้อน ≥2 รายการต่างรหัสใน visit เดียว", kind: "visit", denominatorDrug: "NSAID", drug: "NSAID", distinct2: true, op: "<=", target: 5 },
  { key: "CKDNSAID", group: "NCD", label: "CKD ระยะ 3+ ได้รับ NSAIDs", kind: "patient", dx: "^N18[345]", drug: "NSAID", op: "<=", target: 10 },
  { key: "ASTHICS", group: "NCD", label: "โรคหืดได้รับ ICS", kind: "patient", dx: "^J45", drug: "ICS", op: ">=", target: 80 },
  { key: "DMMET", group: "NCD", label: "เบาหวานใช้ metformin (ตามข้อยกเว้นในนิยาม)", kind: "patient", dx: "^E1[1-4]", exclude: "^(N18[45]|N19|K72|R57)", denominatorDrug: "DMRX", drug: "MET", op: ">=", target: 80 },
  { key: "DMGLIB", group: "NCD", label: "Glibenclamide ในเบาหวานอายุ >65 / CKD 3+", kind: "patient", dx: "^E1[1-4]", minAge: 66, ageOrDx: "^N18[345]", denominatorDrug: "DMRX", drug: "GLIB", op: "<=", target: 5 },
  { key: "RAS2", group: "NCD", label: "ความดันสูงใช้ RAS ≥2 รายการต่างรหัส", kind: "visit", dx: "^I1[0-5]", denominatorDrug: "RAS", drug: "RAS", distinct2: true, op: "<=", target: 0 },
  { key: "PEDNSAH", group: "ประชากรพิเศษ", label: "เด็ก <12 ปี URI ได้ non-sedating antihistamine", kind: "visit", pdx: "^(J0[0-6]|J09|J1[01]|J2[01]|H65[019]|H66[049]|H72|H730)", maxAge: 12, drug: "NSAH", op: "<=", target: 20 },
  { key: "GERBZD", group: "ประชากรพิเศษ", label: "อายุ ≥65 ปี ใช้ long-acting BZD", kind: "patient", minAge: 65, drug: "LABZD", op: "<=", target: 5 },
  { key: "PREG", group: "ประชากรพิเศษ", label: "ตั้งครรภ์ได้รับ warfarin / statins / ergots", kind: "patient", dx: "^(O0[0-9]|O[1-7][0-9]|O9[0-9]|Z3[3-6]|Z321)", exclude: "^O0[0-8]", drug: "PREGX", afterDx: true, op: "count0", target: 0 },
];

export const DRUG_GROUPS: Record<string, { regex: string; exclude?: string }> = {
  ATB: { regex: "amoxi|augmentin|clav|dicloxa|cloxacil|penicillin|ampicil|cephalexin|cefalexin|cefadroxil|cefazolin|cefuroxim|cefixim|cefdinir|cefditoren|cefpodox|ceftriax|cefotax|ceftazid|azithro|roxithro|erythro|clarithro|norflox|ciproflox|ofloxa|levoflox|moxiflox|doxycyc|tetracyc|co-trimox|cotrimox|sulfameth|bactrim|metronid|clindamy|gentami|amikac|nitrofur|fosfomy", exclude: "cream|oint|gel|eye|ear|otic|ophth|drop|lotion|topical|vagin|ovule|supp|ครีม|หยอด|ขี้ผึ้ง|เหน็บ" },
  NSAID: { regex: "ibuprofen|diclofenac|naproxen|piroxicam|meloxicam|indomet|mefenamic|etoricoxib|celecoxib|parecoxib|ketorolac|nabumetone|sulindac|etodolac|aceclofenac|nimesulide", exclude: "gel|cream|oint|patch|plaster|spray|eye|drop|ครีม|เจล" },
  RAS: { regex: "enalapril|captopril|lisinopril|ramipril|perindopril|quinapril|losartan|valsartan|candesartan|irbesartan|telmisartan|olmesartan|aliskiren|sacubitril" },
  GLIB: { regex: "glibenclamide|glyburide" }, MET: { regex: "metformin" },
  DMRX: { regex: "metformin|glibenclamide|glipizide|gliclazide|glimepiride|pioglitazone|gliptin|gliflozin|insulin|acarbose|mixtard|actrapid|humulin|novorapid|lantus" },
  ICS: { regex: "budesonide|fluticasone|beclomet|ciclesonide|mometasone|seretide|symbicort|flixotide|pulmicort|budecort", exclude: "nasal|จมูก|nebul.*nasal|cream|oint|lotion" },
  LABZD: { regex: "diazepam|chlordiazepoxide|clorazepate", exclude: "inj|amp|rectal|supp" },
  PREGX: { regex: "warfarin|orfarin|simvastatin|atorvastatin|rosuvastatin|pravastatin|pitavastatin|lovastatin|fluvastatin|ergotamine|cafergot" },
  NSAH: { regex: "cetirizine|loratadine|fexofenadine|desloratadine|levocetirizine|bilastine|rupatadine", exclude: "eye|drop|nasal" },
};
export interface ReportFilters { start: string; end: string; depcode: string; }
export function parseIndicatorFilters(params: URLSearchParams): ReportFilters {
  const start = params.get("start") ?? "", end = params.get("end") ?? "";
  const valid = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
  if (!valid(start) || !valid(end) || start > end) throw new Error("กรุณาระบุช่วงวันที่ให้ถูกต้อง");
  const depcode = params.get("depcode") ?? "";
  if (depcode && !/^[\w-]{1,20}$/.test(depcode)) throw new Error("รหัสแผนกไม่ถูกต้อง");
  return { start, end, depcode };
}
export interface SqlQuery { sql: string; params: (string | number)[]; }
export function drugGroupQuery(group: string, overrides: Record<string, string[]> = {}): SqlQuery {
  const definition = DRUG_GROUPS[group];
  if (!definition) throw new Error("Unknown drug group");
  const codes = overrides[group];
  if (codes?.length) {
    if (codes.length > 1000 || codes.some(c => !/^[\w-]{1,30}$/.test(c))) throw new Error("Invalid drug icodes");
    return { sql: `SELECT icode, name, strength, units FROM drugitems WHERE icode IN (${codes.map(() => "?").join(",")}) ORDER BY name`, params: codes };
  }
  return { sql: `SELECT icode, name, strength, units FROM drugitems WHERE LOWER(name) REGEXP ?${definition.exclude ? " AND LOWER(name) NOT REGEXP ?" : ""} ORDER BY name`, params: [definition.regex, ...(definition.exclude ? [definition.exclude] : [])] };
}

// Produces one denominator row per visit/admit/patient. Patient attribution uses
// the latest qualifying visit (VN breaks same-day ties), numerator = any qualifying
// drug in the period, as in the supplied reference. No patient names are selected.
export function indicatorCases(def: Indicator, f: ReportFilters, groups: Record<string, string[]>): SqlQuery {
  const params: (string | number)[] = [];
  const bind = (v: string | number) => { params.push(v); return "?"; };
  const drugs = (group: string) => (groups[group] ?? []).map(bind).join(",") || "NULL";
  if (def.kind === "ed") return { sql: `SELECT r.hn, COALESCE(NULLIF(r.doctor,''),'-') AS doctor,
    DATE_FORMAT(r.rxdate,'%Y-%m-%d') AS d, COALESCE(r.vn,r.an,'') AS id,
    d.name AS drug, CASE WHEN LEFT(TRIM(IFNULL(d.drugaccount,'')),1) IN ('ก','ข','ค','ง','จ') THEN 1 ELSE 0 END AS num
    FROM opitemrece r JOIN drugitems d ON d.icode=r.icode WHERE r.rxdate BETWEEN ? AND ?`, params: [f.start, f.end] };
  const group = def.drug!;
  if (def.kind === "ipd") {
    const num = `EXISTS(SELECT 1 FROM opitemrece r WHERE r.an=i.an AND r.icode IN (${drugs(group)}))`;
    const sql = `SELECT DISTINCT i.an AS id, i.hn, DATE_FORMAT(i.dchdate,'%Y-%m-%d') AS d,
      pd.icd10 AS pdx, COALESCE(NULLIF(pd.doctor,''),i.admdoctor,'-') AS doctor, ${num} AS num
      FROM ipt i JOIN iptdiag pd ON pd.an=i.an AND pd.diagtype='1'
      WHERE i.dchdate BETWEEN ${bind(f.start)} AND ${bind(f.end)} AND REPLACE(pd.icd10,'.','') REGEXP ${bind(def.pdx!)}
      AND NOT EXISTS(SELECT 1 FROM iptdiag x WHERE x.an=i.an AND REPLACE(x.icd10,'.','') REGEXP ${bind(def.exclude!)})`;
    return { sql, params };
  }
  let rxWhere = def.kind === "patient"
    ? `r.hn=o.hn AND r.rxdate BETWEEN ${def.afterDx ? "o.vstdate" : bind(f.start)} AND ${bind(f.end)}`
    : "r.vn=o.vn";
  rxWhere += ` AND r.icode IN (${drugs(group)})`;
  const num = def.distinct2 ? `(SELECT COUNT(DISTINCT r.icode) FROM opitemrece r WHERE ${rxWhere}) >= 2`
    : `EXISTS(SELECT 1 FROM opitemrece r WHERE ${rxWhere})`;
  const conditions = [`o.vstdate BETWEEN ${bind(f.start)} AND ${bind(f.end)}`, "(o.an IS NULL OR o.an='')"];
  if (def.pdx) conditions.push(`REPLACE(pd.icd10,'.','') REGEXP ${bind(def.pdx)}`);
  const dx = (pattern: string) => `EXISTS(SELECT 1 FROM ovstdiag x WHERE x.vn=o.vn AND REPLACE(x.icd10,'.','') REGEXP ${bind(pattern)})`;
  if (def.dx) conditions.push(dx(def.dx));
  if (def.exclude) conditions.push(`NOT ${dx(def.exclude)}`);
  if (def.minAge !== undefined) conditions.push(`(TIMESTAMPDIFF(YEAR,p.birthday,o.vstdate) >= ${bind(def.minAge)}${def.ageOrDx ? ` OR ${dx(def.ageOrDx)}` : ""})`);
  if (def.maxAge !== undefined) conditions.push(`TIMESTAMPDIFF(YEAR,p.birthday,o.vstdate) < ${bind(def.maxAge)}`);
  if (def.denominatorDrug) conditions.push(`EXISTS(SELECT 1 FROM opitemrece r WHERE r.vn=o.vn AND r.icode IN (${drugs(def.denominatorDrug)}))`);
  if (f.depcode) conditions.push(`o.main_dep=${bind(f.depcode)}`);
  const base = `SELECT DISTINCT o.vn AS id, o.hn, DATE_FORMAT(o.vstdate,'%Y-%m-%d') AS d,
    pd.icd10 AS pdx, COALESCE(NULLIF(pd.doctor,''),o.doctor,'-') AS doctor, (${num}) AS num
    FROM ovst o LEFT JOIN ovstdiag pd ON pd.vn=o.vn AND pd.diagtype='1'
    LEFT JOIN patient p ON p.hn=o.hn WHERE ${conditions.join(" AND ")}`;
  if (def.kind !== "patient") return { sql: base, params };
  // GROUP_CONCAT's first value also works on older HOSxP MySQL/MariaDB.
  const latest = (column: string) => `SUBSTRING_INDEX(GROUP_CONCAT(COALESCE(c.${column},'') ORDER BY c.d DESC,c.id DESC,c.doctor DESC,c.pdx DESC SEPARATOR ','),',',1)`;
  return { sql: `SELECT ${latest("id")} AS id,c.hn,MAX(c.d) AS d,
    ${latest("pdx")} AS pdx,${latest("doctor")} AS doctor,MAX(c.num) AS num
    FROM (${base}) c GROUP BY c.hn`, params };
}
export interface IndicatorMetric { n: number; num: number; pct: number | null; pass: boolean | null; }
export function indicatorMetric(def: Indicator, n: number, num: number): IndicatorMetric {
  const raw = n ? num * 100 / n : null;
  return { n, num, pct: raw === null ? null : Math.round(raw * 10) / 10,
    pass: raw === null ? null : def.op === "count0" ? num === 0 : def.op === ">=" ? raw >= def.target : raw <= def.target };
}
