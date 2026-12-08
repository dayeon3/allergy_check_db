export type Judgment = '섭취 가능' | '섭취 불가' | '판단 불가';
export type AllergyStatus = '표시' | '없음' | '알수없음';

export interface SampleAccountHint {
  user_id: number;
  user_name: string;
  email: string;
}

export interface SampleUser {
  user_id: number;
  user_name: string;
  email: string;
  allergen_count: number;
}

export interface Allergen {
  allergen_id: number;
  allergen_name: string;
}

export interface FoodCategory {
  category_id: number;
  category_name: string;
}

export interface FoodSearchItem {
  food_id: number;
  report_no: string;
  food_name: string;
  prdkind: string | null;
  category_id: number;
  category_name: string;
  manufacturer: string | null;
  allergy_raw: string | null;
  allergy_status: AllergyStatus;
  judgment: Judgment;
  matched_allergens: string | null;
  food_allergens: string | null;
}

export interface FoodDetail {
  food_id: number;
  report_no: string;
  food_name: string;
  prdkind: string | null;
  category_id: number;
  category_name: string;
  manufacturer: string | null;
  allergy_raw: string | null;
  allergy_status: AllergyStatus;
  fetched_at: string | null;
  judgment: Judgment;
}

export interface FoodAllergenItem {
  allergen_id: number;
  allergen_name: string;
  is_matched: number;
}

export interface AlternativeFood {
  food_id: number;
  report_no: string;
  food_name: string;
  prdkind: string | null;
  category_id: number;
  category_name: string;
  manufacturer: string | null;
  allergy_status: AllergyStatus;
  judgment: Judgment;
  allergen_count: number;
}

export interface CheckHistoryItem {
  history_id: number;
  user_id: number;
  food_id: number;
  food_name: string;
  category_name: string;
  manufacturer: string | null;
  result: Judgment;
  checked_at: string;
}

export interface SymptomItem {
  symptom_id: number;
  symptom_name: string;
  severity_id: number;
  level_no: number;
  level_name: string;
  description: string | null;
}

export interface ActionGuideItem {
  guide_id: number;
  severity_id: number;
  level_no: number;
  level_name: string;
  step_no: number;
  action_text: string;
}

export interface NearbyHospital {
  hospital_id: number;
  hpid: string;
  hospital_name: string;
  sido: string | null;
  sigungu: string | null;
  address: string | null;
  er_phone: string | null;
  er_level: string | null;
  latitude: number;
  longitude: number;
  distance_km: number;
}

export interface SyncJobProgress {
  running: boolean;
  currentPage: number;
  totalPages: number;
  totalCount: number;
  processedCount: number;
  upsertedCount: number;
  skippedCount: number;
  errors: Array<{ page: number; message: string }>;
  apiError: string | null;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface SyncStatusResponse {
  foods: SyncJobProgress;
  hospitals: SyncJobProgress;
}

export interface AdminStatsResponse {
  tableCounts: Array<{ table_name: string; row_count: number }>;
  byStatus: Array<{ allergy_status: AllergyStatus; food_count: number }>;
  byCategory: Array<{ category_id: number; category_name: string; food_count: number }>;
  byAllergen: Array<{ allergen_id: number; allergen_name: string; food_count: number }>;
  hospitalsBySido: Array<{ sido: string; hospital_count: number }>;
}

export interface SqlQueryRecord {
  title: string;
  sql: string;
}

export interface CategoryJudgmentStat {
  category_id: number;
  category_name: string;
  total_count: number;
  safe_count: number;
  avoid_count: number;
  unknown_count: number;
  safe_pct: number | null;
  avoid_pct: number | null;
  unknown_pct: number | null;
}

export interface TopAllergenStat {
  allergen_id: number;
  allergen_name: string;
  food_count: number;
}

export interface ManufacturerAllergyStatusStat {
  manufacturer_name: string;
  total_count: number;
  labeled_count: number;
  none_count: number;
  unknown_count: number;
  labeled_pct: number;
  none_pct: number;
  unknown_pct: number;
}

export interface AllergyStatusStat {
  allergy_status: AllergyStatus;
  food_count: number;
  ratio_pct: number;
}

export interface PublicStatsResponse {
  userId: number;
  categoryJudgments: CategoryJudgmentStat[];
  topAllergens: TopAllergenStat[];
  manufacturerStatuses: ManufacturerAllergyStatusStat[];
  byAllergyStatus: AllergyStatusStat[];
  sqlQueries?: SqlQueryRecord[];
}

export interface AdminUserSqlQuery {
  title: string;
  constantName: string;
  sql: string;
}

export interface AdminUserSqlScreen {
  screenKey: string;
  title: string;
  route: string;
  description: string;
  queries: AdminUserSqlQuery[];
}

export interface AdminUserSqlResponse {
  screens: AdminUserSqlScreen[];
}

export interface AdminDashboardResponse {
  tableCounts: Array<{ table_name: string; row_count: number }>;
  statusSummary: {
    total_count: number;
    labeled_count: number;
    none_count: number;
    unknown_count: number;
    labeled_pct: number | null;
    none_pct: number | null;
    unknown_pct: number | null;
  };
  etcSummary: {
    total_count: number;
    etc_count: number;
    etc_pct: number | null;
  };
  recent7dSummary: {
    total_count: number;
    safe_count: number;
    avoid_count: number;
    unknown_count: number;
  };
  recent7dDaily: Array<{ check_date: string; check_count: number }>;
  sqlQueries: SqlQueryRecord[];
}

export interface AdminUsersResponse {
  users: SampleUser[];
  allAllergens: Allergen[];
  sqlQueries: SqlQueryRecord[];
}

export interface AdminFoodRow {
  food_id: number;
  report_no: string;
  food_name: string;
  prdkind: string | null;
  category_id: number;
  category_name: string;
  manufacturer: string | null;
  allergy_raw: string | null;
  allergy_status: AllergyStatus;
  fetched_at: string | null;
  allergen_count: number;
}

export interface AdminFoodsResponse {
  items: AdminFoodRow[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  categories: FoodCategory[];
  sqlQueries: SqlQueryRecord[];
}

export interface AdminFoodRawDetailResponse {
  food: FoodDetail;
  foodAllergens: FoodAllergenItem[];
  sqlQueries: SqlQueryRecord[];
}

export interface AdminPreviewFoodsResponse {
  users: SampleUser[];
  selectedUser: SampleUser | null;
  userAllergens: Allergen[];
  categories: FoodCategory[];
  items: FoodSearchItem[];
  sqlQueries: SqlQueryRecord[];
}

export interface AdminPreviewFoodDetailResponse {
  food: FoodDetail;
  foodAllergens: FoodAllergenItem[];
  allAllergens: Allergen[];
  alternatives: AlternativeFood[];
  sqlQueries: SqlQueryRecord[];
}

export interface AdminAnalyticsResponse {
  users: SampleUser[];
  selectedUserId: number;
  selectedUserAllergenIds?: number[];
  summary?: {
    totalFoods: number;
    identifiablePct: number;
    totalHospitals: number;
    totalUsers: number;
  };
  categoryJudgments: CategoryJudgmentStat[];
  topAllergens: TopAllergenStat[];
  manufacturerStatuses: ManufacturerAllergyStatusStat[];
  byAllergyStatus?: AllergyStatusStat[];
  sqlQueries: SqlQueryRecord[];
}

export interface AdminCheckLogItem {
  history_id: number;
  user_id: number;
  user_name: string;
  email: string;
  food_id: number;
  food_name: string;
  manufacturer: string | null;
  category_name: string;
  result: Judgment;
  checked_at: string;
}

export interface AdminLogsResponse {
  logs: AdminCheckLogItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  users: SampleUser[];
  sqlQueries: SqlQueryRecord[];
}

export interface AdminHospitalRow {
  hospital_id: number;
  hpid: string;
  hospital_name: string;
  sido: string | null;
  sigungu: string | null;
  address: string | null;
  er_phone: string | null;
  er_level: string | null;
  latitude: number;
  longitude: number;
}

export interface AdminHospitalsResponse {
  hospitals: AdminHospitalRow[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  bySido: Array<{ sido: string; hospital_count: number }>;
  byErLevel: Array<{ er_level: string; hospital_count: number }>;
  sqlQueries: SqlQueryRecord[];
}

export interface AdminSyncStatusWithSql extends SyncStatusResponse {
  sqlQueries?: SqlQueryRecord[];
}

export interface CategoryMappingRule {
  categoryName: string;
  description: string;
  prdkinds: string[];
  isDefault?: boolean;
}

export interface CategoryDistributionItem {
  category_id: number;
  category_name: string;
  food_count: number;
}

export interface AdminCategoryRemapResponse {
  changedRows?: number;
  beforeEtcSummary?: {
    total_count: number;
    etc_count: number;
    etc_pct: number | null;
  };
  beforeCategoryDistribution?: CategoryDistributionItem[];
  etcSummary: {
    total_count: number;
    etc_count: number;
    etc_pct: number | null;
  };
  topEtcPrdkind: Array<{ prdkind: string; food_count: number }>;
  categoryDistribution: CategoryDistributionItem[];
  mappingTable?: CategoryMappingRule[];
  sqlQueries: SqlQueryRecord[];
}
