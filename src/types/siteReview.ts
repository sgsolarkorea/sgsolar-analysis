import type { SetbackReview } from "@/types/regulatoryReview";
import type { LandInfoDetail, LayerARegulatoryAnalysis, RegionDistrictAnalysis } from "@/types/landInfo";
import type { GridConnectionInfo } from "@/types/gridConnection";
import type { RecommendedCaseStudy } from "@/data/caseStudies";

export type SuitabilityStatus = "pass" | "caution" | "fail";
export type FieldStatus = "상담 시 확인" | "추가 확인 필요" | "확인 필요";
export type OrdinanceStatus = "확인 필요" | "상담 필요" | "조건부 가능";

export interface CompanyInfo {
  brandName: string;
  companyName: string;
  ceo: string;
  phone: string;
  fax: string;
  email: string;
  website: string;
  address: string;
  businessNumber: string;
  mailOrderNumber: string;
}

export interface InfoField {
  label: string;
  value: string;
  status?: FieldStatus;
}

export interface GridInfo extends GridConnectionInfo {}

export interface OrdinanceItem {
  label: string;
  status: OrdinanceStatus;
  description: string;
}

export interface Profitability {
  estimatedCapacity?: string;
  estimatedInstallCost: string;
  annualGeneration: string;
  smpRevenue: string;
  recRevenue: string;
  totalRevenue: string;
  paybackPeriod: string;
  annualNetProfit?: string;
  smpPrice?: string;
  recPrice?: string;
  recWeight?: string;
  recWeightReason?: string;
  smpDate?: string;
  recDate?: string;
  marketSource?: string;
  marketFallback?: boolean;
  cumulative20YearRevenue?: string;
  cumulative20YearNetProfit?: string;
  roi?: string;
  irr?: string;
  constructionCostPerKw?: string;
  separateWorkNote?: string;
}

export interface SolarMetrics {
  installType: string;
  installCategory: string;
  capacityBasis?: "land" | "buildingRoof";
  baseAreaSqm: number;
  baseAreaLabel: string;
  /** 대장 토지면적 (㎡) */
  landAreaSqm?: number | null;
  /** 건물/지붕 footprint Polygon 면적 (㎡) */
  buildingFootprintAreaSqm?: number | null;
  buildingPolygonCount?: number;
  buildingFootprintAreaSumSqm?: number | null;
  /** 지붕 setback 후 유효면적 (㎡) — 건물형 */
  roofUsableAreaSqm?: number | null;
  detectedBuildingCount?: number;
  usedBuildingCount?: number;
  excludedBuildingCount?: number;
  registryBuildingAreaSqm?: number | null;
  /** setback 후 usableArea (㎡) — 토지형 */
  usableAreaSqm?: number | null;
  areaPerKw: number;
  capacityKw: number;
  modulePowerW: number;
  moduleCount: number;
  formula: string;
  capacityDisclaimer: string;
  recWeight: number;
  recWeightReason: string;
  market: {
    smpPrice: number;
    recPrice: number;
    smpDate: string;
    recDate: string;
    source: string;
    isFallback: boolean;
    smpRegion?: "mainland" | "jeju" | "unified";
    smpChange?: number | null;
    recChange?: number | null;
    landSmp?: number | null;
    jejuSmp?: number | null;
    landChange?: number | null;
    jejuChange?: number | null;
    liveQuote?: boolean;
    isStale?: boolean;
    collectedAt?: string | null;
  };
  marketDisclaimer: string;
  annualGenerationKwh: number;
  smpRevenueWon: number;
  recRevenueWon: number;
  totalRevenueWon: number;
  revenue20YearWon: number;
  constructionCostPerKw: number;
  constructionCostWon: number;
  constructionDisclaimer: string;
  separateWorkNote: string;
  paybackYears: number;
  recUnitNote: string;
  annualNetProfitWon: number;
  cumulative20YearNetWon: number;
  roiPercent: number;
  irrPercent: number;
}

export interface MonthlyGeneration {
  month: string;
  kwh: number;
}

export interface SuitabilityItem {
  label: string;
  status: SuitabilityStatus;
  description: string;
}

export interface BusinessTypeOption {
  id: string;
  title: string;
  description: string;
}

/** 시공사례 — sampleData.cases (레거시) / recommendConstructionCases */
export interface ConstructionCase {
  title: string;
  region: string;
  type: string;
  capacity: string;
  completedAt: string;
  description: string;
  imageUrl: string;
  blogUrl: string;
  youtubeUrl: string;
  /** 추천 알고리즘용 — 시·도 (예: 전북, 경기) */
  province: string;
  /** 추천 알고리즘용 — 시·군·구 (예: 전주시) */
  city?: string;
  /** 추천 알고리즘용 — 용량(kW) */
  capacityKw: number;
  /** 추천 알고리즘용 — 지목·건물 유형 (예: 대, 건축물) */
  landCategory: string;
  /** 추천 알고리즘용 — 설치 유형 분류 */
  installCategory: string;
}

export interface RecommendedConstructionCase extends ConstructionCase {
  recommendReason: string;
}

/**
 * 입지검토 결과 — API 연동 시 이 구조로 응답 매핑
 * sampleData.result 를 실제 API 응답으로 교체
 */
export interface SiteReviewResult {
  address: string;
  jibunAddress: string;
  pnu: string;
  lat: number;
  lng: number;
  buildingName?: string;
  zoneNo?: string;
  analyzedAt: string;
  recommendation: string;
  capacity: string;
  annualGeneration: string;
  annualRevenue: string;
  constructionCost: string;
  landInfo: InfoField[];
  landInfoDetail: LandInfoDetail;
  regionDistrictAnalysis: RegionDistrictAnalysis;
  layerARegulatoryAnalysis: LayerARegulatoryAnalysis;
  setbackReview: SetbackReview;
  buildingInfo: InfoField[];
  gridInfo: GridInfo;
  ordinanceInfo: OrdinanceItem[];
  profitability: Profitability;
  solarMetrics: SolarMetrics;
  monthlyGeneration: MonthlyGeneration[];
  recommendedCases: RecommendedCaseStudy[];
  recommendedBusinessTypes: string;
  businessTypeOptions: BusinessTypeOption[];
  suitability: SuitabilityItem[];
}

export type ResolvedSiteReview = SiteReviewResult & {
  consultationDefaultAddress: string;
  siteGeometryBundle?: import("@/types/siteGeometry").SiteGeometryBundle;
};

export const CONSULTATION_INSTALL_TYPE_OPTIONS = [
  { value: "", label: "선택" },
  { value: "토지형", label: "토지형" },
  { value: "지붕형", label: "지붕형" },
  { value: "상계거래(가정용)", label: "상계거래(가정용)" },
] as const;

/** @deprecated 상담폼은 CONSULTATION_INSTALL_TYPE_OPTIONS 사용 */
export const INSTALL_TYPE_OPTIONS = CONSULTATION_INSTALL_TYPE_OPTIONS;
