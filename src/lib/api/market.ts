import { recPrice as fallbackRecPrice, smpPrice as fallbackSmpPrice } from "@/data/solarConfig";
import { averagePositive } from "@/lib/market/calculateMarketRevenue";
import { isJejuAddress, type SmpRegion } from "@/lib/market/smpRegion";

export interface MarketHistoryPoint {
  date: string;
  smp: number;
  rec: number;
}

export interface MarketPriceData {
  smpPrice: number;
  recPrice: number;
  smpDate: string;
  recDate: string;
  source: string;
  isFallback: boolean;
  /** False when fixed fallback prices must not be shown as live quotes. */
  liveQuote: boolean;
  smpRegion: SmpRegion;
  smpChange: number | null;
  recChange: number | null;
  landSmp: number | null;
  jejuSmp: number | null;
  landChange: number | null;
  jejuChange: number | null;
  isStale: boolean;
  collectedAt: string | null;
  history: MarketHistoryPoint[];
  avg30: { smp: number; rec: number; sampleCount: number } | null;
}

interface RawSmpSide {
  today?: number | null;
  yesterday?: number | null;
  diff?: number | null;
  date?: string | null;
}

interface RawMarketJson {
  collectedAt?: string;
  smp?: {
    price?: number;
    date?: string | null;
    unit?: string;
    change?: number | null;
    land?: RawSmpSide;
    jeju?: RawSmpSide;
    source?: { land?: string; jeju?: string };
  };
  rec?: {
    price?: number | null;
    latest?: number | null;
    prev?: number | null;
    diff?: number | null;
    change?: number | null;
    date?: string | null;
    unit?: string;
    perKwh?: number | null;
    changePerKwh?: number | null;
    changeKnown?: boolean;
  };
  smpPrice?: number;
  recPrice?: number;
  smpDate?: string;
  recDate?: string;
  mainlandSmp?: number;
  jejuSmp?: number;
  smpMainland?: number;
  smpJeju?: number;
  smpChange?: number | null;
  recChange?: number | null;
  updatedAt?: string;
  source?: string | { land?: string; jeju?: string };
  date?: string;
  history?: Array<{
    date?: string;
    smp?: number;
    rec?: number;
    mainlandSmp?: number;
    jejuSmp?: number;
  }>;
}

function parseNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const n = Number(value.replace(/,/g, "").trim());
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function readOptional(value: unknown): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return parseNumber(value);
}

/** Use one field, or both only when they are the same number. Null means unknown, not flat. */
export function agreedNumber(primary: unknown, secondary: unknown): number | null | "conflict" {
  const a = readOptional(primary);
  const b = readOptional(secondary);
  if (a === undefined && b === undefined) return null;
  if (a === undefined) return b ?? null;
  if (b === undefined) return a ?? null;
  if (a === null && b === null) return null;
  if (a === null || b === null || a !== b) return "conflict";
  return a;
}

function todayKst(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
}

export function formatMarketDate(value: string | null | undefined): string {
  if (!value) return "확인 불가";
  const digits = value.replace(/\D/g, "");
  if (digits.length === 8) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  }
  return value;
}

function parseYmd(value: string | null | undefined): string | null {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 8) return null;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
}

function daysBehindKst(value: string | null | undefined): number | null {
  const ymd = parseYmd(value);
  if (!ymd) return null;
  const target = new Date(`${ymd}T00:00:00+09:00`).getTime();
  const today = new Date(`${todayKst()}T00:00:00+09:00`).getTime();
  if (!Number.isFinite(target) || !Number.isFinite(today)) return null;
  return Math.round((today - target) / 86_400_000);
}

function sourceLabel(json: RawMarketJson): string {
  if (typeof json.source === "string" && json.source.trim()) return json.source.trim();
  return "MARKET_DATA";
}

function parseHistory(json: RawMarketJson, preferJeju: boolean): MarketHistoryPoint[] {
  if (!Array.isArray(json.history)) return [];
  const points: MarketHistoryPoint[] = [];
  for (const row of json.history) {
    if (!row?.date) continue;
    const smp =
      parseNumber(
        preferJeju
          ? (row.jejuSmp ?? row.smp)
          : (row.mainlandSmp ?? row.smp),
      ) ?? parseNumber(row.smp);
    const rec = parseNumber(row.rec);
    if (smp === null || rec === null || smp <= 0 || rec <= 0) continue;
    points.push({ date: row.date, smp, rec });
  }
  return points.sort((a, b) => a.date.localeCompare(b.date));
}

function buildAvg30(history: MarketHistoryPoint[]): MarketPriceData["avg30"] {
  if (history.length < 5) return null;
  const recent = history.slice(-30);
  const smpAvg = averagePositive(recent.map((p) => p.smp));
  const recAvg = averagePositive(recent.map((p) => p.rec));
  if (!smpAvg || !recAvg) return null;
  if (smpAvg.sampleCount < 5 || recAvg.sampleCount < 5) return null;
  return {
    smp: smpAvg.avg,
    rec: recAvg.avg,
    sampleCount: Math.min(smpAvg.sampleCount, recAvg.sampleCount),
  };
}

export function parseMarketPayload(
  json: RawMarketJson,
  options?: { address?: string; jibunAddress?: string },
): Omit<MarketPriceData, "isFallback" | "liveQuote"> | null {
  const preferJeju = isJejuAddress(options?.address ?? "", options?.jibunAddress);

  const land = agreedNumber(json.smp?.land?.today, json.mainlandSmp ?? json.smpMainland);
  const jeju = agreedNumber(json.smp?.jeju?.today, json.jejuSmp ?? json.smpJeju);
  const unified = parseNumber(json.smp?.price ?? json.smpPrice);
  if (land === "conflict" || jeju === "conflict") return null;

  const landSmp = land !== null && land > 0 ? land : null;
  const jejuSmp = jeju !== null && jeju > 0 ? jeju : null;

  let smp: number | null = null;
  let smpRegion: SmpRegion = "unified";
  if (preferJeju && jejuSmp !== null) {
    smp = jejuSmp;
    smpRegion = "jeju";
  } else if (!preferJeju && landSmp !== null) {
    smp = landSmp;
    smpRegion = "mainland";
  } else if (unified !== null && unified > 0) {
    smp = unified;
    smpRegion = preferJeju ? "jeju" : "mainland";
  } else if (landSmp !== null) {
    smp = landSmp;
    smpRegion = "mainland";
  } else if (jejuSmp !== null) {
    smp = jejuSmp;
    smpRegion = "jeju";
  }

  const recAgreed = agreedNumber(json.rec?.latest, json.rec?.price ?? json.recPrice);
  if (recAgreed === "conflict") return null;
  const rec = recAgreed !== null && recAgreed > 0 ? recAgreed : null;
  if (smp === null || rec === null) return null;

  const changeAgreed = agreedNumber(json.rec?.diff, json.rec?.change ?? json.recChange);
  if (changeAgreed === "conflict") return null;
  const recChange = json.rec?.changeKnown === false ? null : changeAgreed;

  const landChange = readOptional(json.smp?.land?.diff) ?? null;
  const jejuChange = readOptional(json.smp?.jeju?.diff) ?? null;
  const legacySmpChange = readOptional(json.smp?.change ?? json.smpChange);
  const smpChange = smpRegion === "jeju"
    ? (jejuChange ?? legacySmpChange ?? null)
    : (landChange ?? legacySmpChange ?? null);

  const history = parseHistory(json, preferJeju);
  const smpDate = json.smp?.date ?? json.smp?.land?.date ?? json.smpDate ?? "";
  const recDate = json.rec?.date ?? json.recDate ?? "";
  const collectedAt = json.collectedAt ?? json.updatedAt ?? null;
  const smpAge = daysBehindKst(smpDate);
  const collectedAge = daysBehindKst(collectedAt);
  const isStale = (smpAge !== null && smpAge > 3) || (collectedAge !== null && collectedAge > 3);

  return {
    smpPrice: smp,
    recPrice: rec,
    smpDate,
    recDate,
    source: sourceLabel(json),
    smpRegion,
    smpChange,
    recChange,
    landSmp,
    jejuSmp,
    landChange: landChange ?? null,
    jejuChange: jejuChange ?? null,
    isStale,
    collectedAt,
    history,
    avg30: buildAvg30(history),
  };
}

function unavailableMarket(options?: { address?: string; jibunAddress?: string }): MarketPriceData {
  const preferJeju = isJejuAddress(options?.address ?? "", options?.jibunAddress);
  return {
    smpPrice: fallbackSmpPrice,
    recPrice: fallbackRecPrice,
    smpDate: "",
    recDate: "",
    source: "시장가격 미확인",
    isFallback: true,
    liveQuote: false,
    smpRegion: preferJeju ? "jeju" : "mainland",
    smpChange: null,
    recChange: null,
    landSmp: null,
    jejuSmp: null,
    landChange: null,
    jejuChange: null,
    isStale: false,
    collectedAt: null,
    history: [],
    avg30: null,
  };
}

export interface GetMarketPriceOptions {
  address?: string;
  jibunAddress?: string;
}

async function readMarketJson(): Promise<RawMarketJson | null> {
  const filePath = process.env.MARKET_DATA_FILE?.trim();
  const url = process.env.MARKET_DATA_URL?.trim();
  if (filePath && url) {
    console.warn("[Market] MARKET_DATA_FILE and MARKET_DATA_URL are both set. Refusing to mix local and production data.");
    return null;
  }
  if (filePath) {
    const { readFile } = await import("node:fs/promises");
    const text = await readFile(filePath, "utf8");
    return JSON.parse(text) as RawMarketJson;
  }
  if (!url) return null;
  const res = await fetch(url, {
    next: { revalidate: 3600 },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    console.warn(`[Market] HTTP ${res.status}`);
    return null;
  }
  return (await res.json()) as RawMarketJson;
}

/**
 * SMP/REC 시장단가 조회.
 * 로컬 검증은 MARKET_DATA_FILE, 운영은 MARKET_DATA_URL. 둘을 동시에 쓰지 않는다.
 * 실패 시 고정 단가는 수익 계산 보조용이며 liveQuote 는 false 다.
 */
export async function getMarketPrice(options?: GetMarketPriceOptions): Promise<MarketPriceData> {
  try {
    const json = await readMarketJson();
    if (!json) return unavailableMarket(options);
    const parsed = parseMarketPayload(json, options);
    if (!parsed) {
      console.warn("[Market] Invalid market_data.json structure");
      return unavailableMarket(options);
    }
    return { ...parsed, isFallback: false, liveQuote: true };
  } catch (error) {
    console.warn("[Market] Read failed:", error);
    return unavailableMarket(options);
  }
}
