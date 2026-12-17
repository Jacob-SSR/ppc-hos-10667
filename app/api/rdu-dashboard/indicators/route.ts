import { NextResponse } from "next/server";
import { DRUG_GROUPS, INDICATORS, parseIndicatorFilters } from "@/lib/rdu-indicators";
import { getIndicatorSummary, getIndicatorDetail, getIndicatorDrugs } from "@/lib/rdu-indicators.service";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const action = params.get("action") ?? "summary";
  let filters;
  try {
    if (!["summary", "detail", "drugs"].includes(action)) throw new Error("Invalid action");
    if (action === "drugs") {
      if (!Object.hasOwn(DRUG_GROUPS, params.get("group") ?? "")) throw new Error("Invalid drug group");
    } else filters = parseIndicatorFilters(params);
    if (action === "detail" && (!INDICATORS.some(d => d.key === params.get("indicator")) || !/^[1-9]\d{0,5}$/.test(params.get("page") ?? "1") || (params.get("doctor") ?? "").length > 50)) throw new Error("Invalid detail filters");
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
  try {
    const result = action === "drugs" ? { rows: await getIndicatorDrugs(params.get("group")!) }
      : action === "detail" ? await getIndicatorDetail(filters!, params.get("indicator")!, params.get("doctor") ?? "", Number(params.get("page") ?? "1"))
      : await getIndicatorSummary(filters!);
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("RDU indicators failed", error);
    return NextResponse.json({ error: "โหลดข้อมูล RDU ไม่สำเร็จ กรุณาลองใหม่" }, { status: 500 });
  }
}
