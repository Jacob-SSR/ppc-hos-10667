import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { INDICATORS, DRUG_GROUPS, parseIndicatorFilters, drugGroupQuery, indicatorCases, indicatorMetric } from "../lib/rdu-indicators.ts";
import { herbalExportSheets } from "../lib/herbal-export.ts";
import { canAccessPath } from "../lib/permissions.ts";

const filters = { start: "2026-10-01", end: "2026-10-31", depcode: "" };
const groups = Object.fromEntries(Object.keys(DRUG_GROUPS).map(g => [g, [g]]));
function fixture() {
  const db = new DatabaseSync(":memory:");
  db.function("REGEXP", (pattern, text) => new RegExp(pattern).test(text ?? "") ? 1 : 0);
  db.function("DATE_FORMAT", { varargs: true }, value => String(value).slice(0,10));
  db.function("AGE_YEARS", (birth, visit) => {
    if (!birth) return null;
    return Number(visit.slice(0,4))-Number(birth.slice(0,4))-(visit.slice(5)<birth.slice(5) ? 1 : 0);
  });
  db.function("SUBSTRING_INDEX", { varargs: true }, (s, sep) => String(s).split(sep)[0]);
  db.function("IFNULL", (a,b) => a ?? b);
  db.function("LEFT_TEXT", (s,n) => String(s).slice(0,n));
  db.exec(`CREATE TABLE ovst(vn,hn,vstdate,an,doctor,main_dep);
    CREATE TABLE ovstdiag(vn,icd10,diagtype,doctor);
    CREATE TABLE patient(hn,birthday);
    CREATE TABLE opitemrece(vn,an,hn,icode,rxdate,doctor);
    CREATE TABLE drugitems(icode,name,drugaccount);
    CREATE TABLE ipt(an,hn,dchdate,admdoctor);
    CREATE TABLE iptdiag(an,icd10,diagtype,doctor);`);
  for (const group of Object.keys(groups)) db.prepare("INSERT INTO drugitems VALUES (?,?,?)").run(group, group, "ก");
  return db;
}
function addVisit(db, vn, hn, dx, { age=40, date="2026-10-10", doctor="A", dep="002", rx=[] }={}) {
  db.prepare("INSERT INTO patient VALUES (?,?)").run(hn, `${2026-age}-01-01`);
  db.prepare("INSERT INTO ovst VALUES (?,?,?,NULL,?,?)").run(vn,hn,date,doctor,dep);
  for (const [i,code] of dx.entries()) db.prepare("INSERT INTO ovstdiag VALUES (?,?,?,?)").run(vn,code,i===0 ? "1" : "2",doctor);
  for (const code of rx) db.prepare("INSERT INTO opitemrece VALUES (?,NULL,?,?,?,?)").run(vn,hn,code,date,doctor);
}
// Execute generated queries against deterministic relational fixtures. Only the
// MySQL function spellings / ordered aggregate syntax are adapted for SQLite.
function cases(db,key,f=filters) {
  const q = indicatorCases(INDICATORS.find(d => d.key===key),f,groups);
  const sql = q.sql.replaceAll("TIMESTAMPDIFF(YEAR,", "AGE_YEARS(")
    .replaceAll("LEFT(TRIM", "LEFT_TEXT(TRIM")
    .replace(/GROUP_CONCAT\((COALESCE\(c\.\w+,''\)) ORDER BY (.*?) SEPARATOR ','\)/g,"GROUP_CONCAT($1,',' ORDER BY $2)");
  assert.equal((sql.match(/\?/g)??[]).length,q.params.length,key);
  return db.prepare(sql).all(...q.params);
}
test("date validation rejects impossible dates, reversed ranges and malformed departments", () => {
  assert.deepEqual(parseIndicatorFilters(new URLSearchParams(filters)),filters);
  for (const bad of [{start:"2026-02-30"},{end:"2025-01-01"},{start:"2026-1-01"},{depcode:"' OR 1=1"}]) {
    assert.throws(()=>parseIndicatorFilters(new URLSearchParams({...filters,...bad})));
  }
});
test("all 14 definitions bind every value; optional drug exclusions and explicit codes are parameterized", () => {
  assert.equal(INDICATORS.length,14);
  for (const d of INDICATORS) {
    const q=indicatorCases(d,{...filters,depcode:"002"},groups);
    assert.equal((q.sql.match(/\?/g)??[]).length,q.params.length,d.key);
    assert.equal(q.sql.includes(filters.start),false);
    assert.equal(q.params.includes("002"),!["ed","ipd"].includes(d.kind));
    assert.doesNotMatch(q.sql,/patient_name|p\.fname|p\.lname/);
  }
  assert.deepEqual(drugGroupQuery("MET",{MET:["0001"]}).params,["0001"]);
  assert.match(drugGroupQuery("NSAID").sql,/NOT REGEXP \?/);
  assert.throws(()=>drugGroupQuery("bad"));
  assert.throws(()=>drugGroupQuery("MET",{MET:["' OR 1=1"]}));
});
test("ASU primary diagnosis, exclusions, duplicate diagnoses, department and date boundaries", () => {
  const db=fixture();
  try {
    addVisit(db,"uri","H1",["J06.9","J06.9"],{rx:["ATB","ATB"]});
    addVisit(db,"excluded","H2",["J069","J180"],{rx:["ATB"]});
    addVisit(db,"otherdep","H3",["J069"],{dep:"009"});
    addVisit(db,"old","H4",["J069"],{date:"2026-09-30"});
    addVisit(db,"ad","H5",["A09"],{rx:["ATB"]});
    addVisit(db,"wound","H6",["S610"],{rx:["ATB"]});
    addVisit(db,"bite","H7",["S610","W540"],{rx:["ATB"]});
    assert.deepEqual(cases(db,"URI").map(r=>[r.id,r.num]),[["uri",1],["otherdep",0]]);
    assert.equal(cases(db,"URI",{...filters,depcode:"002"}).length,1);
    assert.equal(cases(db,"AD").length,1);
    assert.equal(cases(db,"FTW").length,1);
  } finally {db.close();}
});
test("patient indicators count HN once, keep any numerator and attribute the latest qualifying visit deterministically", () => {
  const db=fixture();
  try {
    addVisit(db,"v1","H1",["N183"],{date:"2026-10-01",rx:["NSAID"]});
    // patient joins intentionally duplicate; dedup must still preserve one HN.
    addVisit(db,"v2","H1",["N18.3"],{date:"2026-10-20",doctor:"B"});
    addVisit(db,"v3","H1",["N183"],{date:"2026-10-20",doctor:"C"});
    const rows=cases(db,"CKDNSAID");
    assert.equal(rows.length,1);
    assert.deepEqual([rows[0].id,rows[0].doctor,rows[0].num],["v3","C",1]);
    addVisit(db,"asthma","H2",["J459"],{rx:["ICS"]});
    addVisit(db,"dm","H3",["E119"],{rx:["DMRX","MET"]});
    addVisit(db,"contra","H4",["E119","N184"],{rx:["DMRX","MET"]});
    addVisit(db,"glib","H5",["E119"],{age:66,rx:["DMRX","GLIB"]});
    addVisit(db,"glibckd","H6",["E119","N183"],{age:30,rx:["DMRX","GLIB"]});
    assert.equal(cases(db,"ASTHICS")[0].num,1);
    assert.equal(cases(db,"DMMET").some(r=>r.id==="contra"),false);
    assert.equal(cases(db,"DMGLIB").length,3); // N184 also qualifies for this denominator.
    assert.equal(cases(db,"DMGLIB").reduce((n,r)=>n+r.num,0),2);
  } finally {db.close();}
});
test("duplicate-drug indicators count distinct icodes, special populations use age at visit and pregnancy ignores earlier prescriptions", () => {
  const db=fixture();
  try {
    addVisit(db,"nsaid","N",["M790"],{rx:["NSAID","NSAID"]});
    assert.equal(cases(db,"NSAID2")[0].num,0);
    addVisit(db,"ras","R",["I10"],{rx:["RAS","RAS"]});
    assert.equal(cases(db,"RAS2")[0].num,0);
    addVisit(db,"child","C",["J069"],{age:11,rx:["NSAH"]});
    addVisit(db,"adult","D",["J069"],{age:12,rx:["NSAH"]});
    assert.deepEqual(cases(db,"PEDNSAH").map(r=>r.id),["child"]);
    addVisit(db,"elder","E",["Z000"],{age:65,rx:["LABZD"]});
    assert.equal(cases(db,"GERBZD")[0].num,1);
    addVisit(db,"before","P",["Z000"],{date:"2026-10-01",rx:["PREGX"]});
    addVisit(db,"preg","P",["Z340"],{date:"2026-10-10"});
    assert.equal(cases(db,"PREG")[0].num,0);
    db.prepare("INSERT INTO opitemrece VALUES ('preg',NULL,'P','PREGX','2026-10-11','A')").run();
    assert.equal(cases(db,"PREG")[0].num,1);
  } finally {db.close();}
});
test("APL uses discharged normal delivery admissions; ED counts drug lines across OPD/IPD", () => {
  const db=fixture();
  try {
    db.exec(`INSERT INTO ipt VALUES ('a1','H1','2026-10-10','A'),('a2','H2','2026-10-10','A'),('old','H3','2026-09-30','A');
      INSERT INTO iptdiag VALUES ('a1','O80','1','A'),('a2','O80','1','A'),('a2','O702','2','A'),('old','O80','1','A');
      INSERT INTO opitemrece VALUES (NULL,'a1','H1','ATB','2026-10-09','A');
      INSERT INTO drugitems VALUES ('NED','Non ED','');
      INSERT INTO opitemrece VALUES ('v1',NULL,'H4','NED','2026-10-10','B');`);
    assert.deepEqual(cases(db,"APL",{...filters,depcode:"999"}).map(r=>[r.id,r.num]),[["a1",1]]);
    const ed=cases(db,"ED",{...filters,depcode:"999"});
    assert.equal(ed.length,2); assert.equal(ed.reduce((n,r)=>n+r.num,0),1);
  } finally {db.close();}
});
test("empty denominators have no pass/fail, >= and zero-count targets work, rounding cannot turn failure into pass", () => {
  const ed=INDICATORS[0], uri=INDICATORS[1], preg=INDICATORS.at(-1);
  assert.deepEqual(indicatorMetric(uri,0,0),{n:0,num:0,pct:null,pass:null});
  assert.equal(indicatorMetric(ed,10,9).pass,true);
  assert.equal(indicatorMetric(uri,10000,2001).pct,20);
  assert.equal(indicatorMetric(uri,10000,2001).pass,false);
  assert.equal(indicatorMetric(preg,10,1).pass,false);
  assert.equal(indicatorMetric(preg,10,0).pass,true);
});
test("herbal three-sheet export preserves IDs, zero quantities, filtered input and distinct HN", () => {
  const row={vstdate:"2026-10-10",vsttime:"08:00",hn:"0001",patient_name:"",prescriber_id:"001",prescriber_name:"Same name",department:"OPD",drug_code:"0001",drug_name:"Same drug",qty:2,revenue:20};
  const result=herbalExportSheets([row,{...row,department:"ER",qty:0,revenue:0},{...row,prescriber_id:"002",drug_code:"0002",hn:"",qty:3}]);
  assert.deepEqual(result.map(s=>s.name),["สรุปรายแพทย์","สรุปรายยา","ข้อมูลดิบ"]);
  assert.equal(result[0].rows.length,2); assert.equal(result[1].rows.length,2);
  assert.equal(result[0].rows[0].ผู้ป่วยไม่ซ้ำ,1);
  assert.equal(result[0].rows[0].จำนวนรายการ,2);
  assert.equal(result[0].rows[0].จำนวนรวม,2);
  assert.equal(result[2].rows[0].HN,"0001");
  assert.equal(result[2].rows[1].จำนวน,0);
  assert.equal(herbalExportSheets([row])[0].rows[0].สัดส่วน,100);
  assert.equal(herbalExportSheets([])[2].rows.length,0);
});
test("new API remains under the existing RDU feature permission boundary", () => {
  const path="/api/rdu-dashboard/indicators";
  assert.equal(canAccessPath("ADMIN",path),true);
  assert.equal(canAccessPath("USER",path,[]),false);
  assert.equal(canAccessPath("USER",path,["RDU"]),true);
});
