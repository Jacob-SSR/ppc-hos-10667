"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { visibleInterval } from "@/lib/visibleInterval";
import { DRUG_GROUPS } from "@/lib/rdu-indicators";
import type { Indicator, IndicatorMetric, ReportFilters } from "@/lib/rdu-indicators";

type Metric = IndicatorMetric;
interface Result extends Indicator, Metric {
  error: string | null;
  doctors: (Metric & { code: string; name: string })[];
  trend: (Metric & { month: string })[];
}
interface Summary { updatedAt: string; indicators: Result[]; }
interface Detail { kind: string; total: number; page: number; pageSize: number; rows: { id: string; hn: string; d: string; pdx?: string; doctor: string; num: number; drug?: string }[]; }
const status = (m: Metric) => m.pass === null ? "ไม่มีข้อมูล" : m.pass ? "ผ่าน" : "ไม่ผ่าน";
const value = (m: Metric) => m.pct === null ? "—" : `${m.pct}%`;
const button = "inline-flex items-center gap-1.5 text-xs border border-gray-200 rounded-lg px-3 py-2 text-gray-600 hover:bg-gray-50 disabled:opacity-40";

export function AdditionalIndicators({ start, end, depcode }: ReportFilters) {
  const [open, setOpen] = useState(false);
  const [auto, setAuto] = useState(true);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [key, setKey] = useState("ED");
  const [doctor, setDoctor] = useState("");
  const [page, setPage] = useState(1);
  const [showDetail, setShowDetail] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [detailError, setDetailError] = useState("");
  const [drugGroup, setDrugGroup] = useState("NSAID");
  const [drugs, setDrugs] = useState<{ icode: string; name: string; strength: string; units: string }[] | null>(null);
  const params = useCallback(() => new URLSearchParams({ start, end, depcode }), [start, end, depcode]);
  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/rdu-dashboard/indicators?${params()}`, { signal, cache: "no-store" });
      if (!response.ok) throw new Error("โหลดตัวชี้วัดไม่สำเร็จ");
      const json: Summary = await response.json();
      if (!signal?.aborted) setSummary(json);
    } catch (e) { if (!signal?.aborted) setError((e as Error).message); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [params]);
  useEffect(() => {
    setSummary(null); setDetail(null); setShowDetail(false); setDoctor(""); setPage(1);
    if (!open) return;
    const controller = new AbortController();
    void load(controller.signal);
    const stop = auto ? visibleInterval(() => { void load(controller.signal); }, 300_000) : () => {};
    return () => { controller.abort(); stop(); };
  }, [load, open, auto]);
  useEffect(() => {
    setDetail(null); setDetailError("");
    if (!open || !showDetail) return;
    const controller = new AbortController();
    const p = params(); p.set("action", "detail"); p.set("indicator", key); p.set("doctor", doctor); p.set("page", String(page));
    void fetch(`/api/rdu-dashboard/indicators?${p}`, { signal: controller.signal, cache: "no-store" })
      .then(async r => { if (!r.ok) throw new Error("โหลดรายละเอียดไม่สำเร็จ"); return r.json(); })
      .then(json => { if (!controller.signal.aborted) setDetail(json); })
      .catch(e => { if (!controller.signal.aborted) setDetailError(e.message); });
    return () => controller.abort();
  }, [open, showDetail, params, key, doctor, page]);
  const selected = summary?.indicators.find(i => i.key === key);
  const exportSummary = async () => {
    if (!summary) return;
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary.indicators.map(i => ({
      รหัส: i.key, กลุ่ม: i.group, ตัวชี้วัด: i.label, หน่วย: i.kind, ตัวหาร: i.error ? null : i.n, ตัวตั้ง: i.error ? null : i.num,
      ร้อยละ: i.pct, เกณฑ์: `${i.op} ${i.target}`, สถานะ: i.error ?? status(i),
    }))), "ตัวชี้วัด");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary.indicators.flatMap(i => i.doctors.map(d => ({ รหัส: i.key, แพทย์: d.name, ตัวหาร: d.n, ตัวตั้ง: d.num, ร้อยละ: d.pct, สถานะ: status(d) })))), "รายแพทย์");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary.indicators.flatMap(i => i.trend.map(m => ({ รหัส: i.key, เดือน: m.month, ตัวหาร: m.n, ตัวตั้ง: m.num, ร้อยละ: m.pct })))), "แนวโน้มรายเดือน");
    XLSX.writeFile(wb, `rdu_indicators_${start}_${end}.xlsx`);
  };
  const inspectDrugs = async () => {
    setDrugs(null); setError("");
    try {
      const r = await fetch(`/api/rdu-dashboard/indicators?action=drugs&group=${drugGroup}`, { cache: "no-store" });
      if (!r.ok) throw new Error("โหลดรายการยาไม่สำเร็จ");
      setDrugs((await r.json()).rows);
    } catch (e) { setError((e as Error).message); }
  };
  return <section className="bg-white border border-gray-200 rounded-2xl shadow-sm p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="text-sm font-bold text-gray-800">ตัวชี้วัด RDU เพิ่มเติม (14 ตัวชี้วัดตามไฟล์คุณหมอ)</h3>
        <p className="text-xs text-gray-400 mt-1">ED · ASU · NCD · ประชากรพิเศษ · {start} ถึง {end}</p></div>
      <button className={button} onClick={() => setOpen(v => !v)} aria-expanded={open}>{open ? "ซ่อนตัวชี้วัด" : "ดูตัวชี้วัดเพิ่มเติม"}</button>
    </div>
    {open && <div className="space-y-4 mt-4">
      <p className="text-xs text-gray-500">นิยามตามไฟล์อ้างอิงแยกจาก ASU เดิม · ED/APL ไม่กรองแผนก · รายคนใช้ visit ที่เข้าเกณฑ์ล่าสุดสำหรับเดือนและแพทย์ · CKD ใช้ ICD-10 แทน eGFR · ยาซ้ำใช้รหัสยาต่างกัน ควรตรวจกลุ่มยาก่อนใช้งาน</p>
      <div className="flex flex-wrap gap-2 items-center">
        <button className={button} disabled={loading} onClick={() => void load()}><RefreshCw size={13} />{loading ? "กำลังโหลด…" : "รีเฟรช"}</button>
        <button className={button} disabled={!summary} onClick={() => void exportSummary()}><Download size={13} />ดาวน์โหลด Excel</button>
        <label className="text-xs text-gray-500 flex gap-2"><input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)} />อัปเดตทุก 5 นาที</label>
        {summary && <span className="text-xs text-gray-400">อัปเดต {new Date(summary.updatedAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}</span>}
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {summary && <>
        <div className="overflow-auto"><table className="w-full text-xs text-left">
          <thead className="bg-gray-50 text-gray-500"><tr>{["ตัวชี้วัด", "หน่วย", "ตัวตั้ง / ตัวหาร", "ผล", "เกณฑ์", "สถานะ"].map(h => <th className="p-3" key={h}>{h}</th>)}</tr></thead>
          <tbody>{summary.indicators.map(i => <tr key={i.key} className={`border-b border-gray-100 ${i.key === key ? "bg-blue-50" : ""}`}>
            <td className="p-3"><button className="text-left text-blue-600 font-semibold" onClick={() => { setKey(i.key); setDoctor(""); setPage(1); setShowDetail(false); }}>{i.key} · {i.label}</button></td>
            <td className="p-3">{({ ed: "รายการยา", visit: "visit", patient: "คน", ipd: "admit" })[i.kind]}</td>
            <td className="p-3">{i.error ? "—" : `${i.num.toLocaleString()} / ${i.n.toLocaleString()}`}</td><td className="p-3">{value(i)}</td>
            <td className="p-3 whitespace-nowrap">{i.op === "count0" ? "0 คน" : `${i.op} ${i.target}%`}</td>
            <td className={`p-3 ${i.pass === false || i.error ? "text-red-600" : "text-gray-600"}`}>{i.error ?? status(i)}</td>
          </tr>)}</tbody>
        </table></div>
        {selected && !selected.error && <>
          <h4 className="text-sm font-semibold text-gray-800">{selected.key} · {selected.label}</h4>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="overflow-auto max-h-64"><table className="w-full text-xs text-left"><thead><tr>{["เดือน", "ตัวตั้ง / ตัวหาร", "ร้อยละ"].map(h => <th className="p-2" key={h}>{h}</th>)}</tr></thead>
              <tbody>{selected.trend.map(m => <tr key={m.month} className="border-t border-gray-100"><td className="p-2">{m.month}</td><td className="p-2">{m.num} / {m.n}</td><td className="p-2">{value(m)}</td></tr>)}</tbody></table></div>
            <div className="overflow-auto max-h-64"><table className="w-full text-xs text-left"><thead><tr>{["แพทย์ (กดเพื่อดูรายละเอียด)", "ตัวตั้ง / ตัวหาร", "ร้อยละ"].map(h => <th className="p-2" key={h}>{h}</th>)}</tr></thead>
              <tbody>{selected.doctors.map(d => <tr key={d.code} className="border-t border-gray-100"><td className="p-2"><button className="text-blue-600" onClick={() => { setDoctor(d.code); setPage(1); setShowDetail(true); }}>{d.name}</button></td><td className="p-2">{d.num} / {d.n}</td><td className="p-2">{value(d)}</td></tr>)}</tbody></table></div>
          </div>
          <button className={button} onClick={() => { setDoctor(""); setPage(1); setShowDetail(true); }}>ดูรายละเอียดทั้งหมดของ {selected.key}</button>
          {showDetail && <div className="space-y-2">
            {detailError && <p role="alert" className="text-red-600 text-sm">{detailError}</p>}
            {!detail && !detailError && <p className="text-xs text-gray-500">กำลังโหลดรายละเอียด…</p>}
            {detail && <>
              <p className="text-xs text-gray-500">รายละเอียด {selected.key} · {doctor ? selected.doctors.find(d => d.code === doctor)?.name : "ทุกแพทย์"} · {detail.total.toLocaleString()} {selected.kind === "patient" ? "คน" : "รายการ"}</p>
              <div className="overflow-auto"><table className="w-full text-xs text-left"><thead><tr>{["วันที่", "HN", "VN / AN", "วินิจฉัย / ยา", "เข้าเงื่อนไขตัวตั้ง"].map(h => <th key={h} className="p-2">{h}</th>)}</tr></thead><tbody>
                {detail.rows.map((r,i) => <tr key={i} className="border-t border-gray-100"><td className="p-2">{r.d}</td><td className="p-2 font-mono">{r.hn}</td><td className="p-2 font-mono">{r.id}</td><td className="p-2">{r.drug ?? r.pdx}</td><td className="p-2">{Number(r.num) ? "ใช่" : "ไม่ใช่"}</td></tr>)}
                {!detail.rows.length && <tr><td colSpan={5} className="p-3 text-gray-400">ไม่มีข้อมูล</td></tr>}
              </tbody></table></div>
              <div className="flex gap-2 items-center"><button className={button} disabled={page <= 1} onClick={() => setPage(p => p-1)}>ก่อนหน้า</button><span className="text-xs text-gray-500">หน้า {page}</span><button className={button} disabled={page*detail.pageSize >= detail.total} onClick={() => setPage(p => p+1)}>ถัดไป</button></div>
            </>}
          </div>}
        </>}
      </>}
      <div className="flex flex-wrap gap-2 items-center"><select aria-label="กลุ่มยา" className="border border-gray-200 rounded-lg text-xs p-2" value={drugGroup} onChange={e => { setDrugGroup(e.target.value); setDrugs(null); }}>{Object.keys(DRUG_GROUPS).map(g => <option key={g}>{g}</option>)}</select><button className={button} onClick={() => void inspectDrugs()}>ตรวจสอบรายการยาในกลุ่ม</button></div>
      {drugs && <div className="max-h-60 overflow-auto text-xs text-gray-600">{drugs.length} รายการ{drugs.map(d => <div className="py-1 border-b border-gray-100" key={d.icode}>{d.icode} · {d.name} {d.strength} {d.units}</div>)}</div>}
    </div>}
  </section>;
}
