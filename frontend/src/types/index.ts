export interface User {
  id: number;
  email: string;
  full_name: string;
  role: string;
  organization: string;
  is_active: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export type RiskCategory = 'Low' | 'Medium' | 'High' | 'Critical';
export type PredictionStatus = 'Cleared' | 'Flagged' | 'Under Review' | 'Confirmed Fraud' | 'False Positive';

export interface ShapContribution {
  feature: string;
  feature_value: number;
  shap_value: number;
  direction: 'increases_risk' | 'reduces_risk';
  magnitude_pct: number;
  analyst_note: string;
}

export interface ShapExplanation {
  base_value: number;
  prediction_probability: number;
  risk_category: RiskCategory;
  model_name: string;
  model_version: string;
  summary_text: string;
  top_positive_drivers: ShapContribution[];
  top_negative_drivers: ShapContribution[];
  all_contributions: ShapContribution[];
}

export interface Transaction {
  id: number;
  transaction_code: string;
  timestamp: string;
  time_seconds: number;
  amount: number;
  actual_class: number | null;
  predicted_probability: number;
  predicted_class: number;
  risk_category: RiskCategory;
  prediction_status: PredictionStatus;
  source: string;
  model_version: string;
  reviewer_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
}

export interface TransactionDetail extends Transaction {
  features: Record<string, number>;
  explanation: ShapExplanation | null;
}

export interface TransactionListResponse {
  items: Transaction[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface TransactionFeatures {
  Time: number;
  Amount: number;
  V1: number; V2: number; V3: number; V4: number; V5: number; V6: number; V7: number;
  V8: number; V9: number; V10: number; V11: number; V12: number; V13: number; V14: number;
  V15: number; V16: number; V17: number; V18: number; V19: number; V20: number; V21: number;
  V22: number; V23: number; V24: number; V25: number; V26: number; V27: number; V28: number;
  [key: string]: number;
}

export interface SimulatorSamplePreset {
  id: string;
  label: string;
  description: string;
  dataset_actual_class: number;
  expected_risk_tier: RiskCategory;
  features: TransactionFeatures;
}

export interface SimulatePredictionResponse {
  transaction: Transaction | null;
  predicted_probability: number;
  predicted_class: number;
  risk_category: RiskCategory;
  classification_label: string;
  prediction_disclaimer: string;
  decision_threshold: number;
  alert_created: boolean;
  explanation: ShapExplanation;
}

export interface DashboardSummary {
  kpis: {
    total_transactions: number;
    dataset_baseline_transactions: number;
    fraudulent_identified: number;
    fraud_detection_rate_pct: number;
    flagged_transaction_value: number;
    total_monitored_volume: number;
    unread_alerts: number;
    open_high_alerts: number;
  };
  risk_distribution: Array<{
    tier: RiskCategory;
    count: number;
    percentage: number;
    volume: number;
  }>;
  volume_series: Array<{
    timestamp: string;
    label: string;
    total_transactions: number;
    flagged_transactions: number;
    fraud_rate_pct: number;
    volume: number;
    flagged_volume: number;
  }>;
  recent_suspicious: Array<{
    id: number;
    transaction_code: string;
    timestamp: string;
    amount: number;
    predicted_probability: number;
    risk_category: RiskCategory;
    prediction_status: PredictionStatus;
    actual_class: number | null;
    source: string;
  }>;
  model_status: {
    loaded: boolean;
    model_name: string;
    model_version: string;
    pr_auc: number | null;
    roc_auc: number | null;
    f1_score: number | null;
  };
}

export interface CurvePoint {
  x: number;
  y: number;
}

export interface ModelMetricReport {
  name: string;
  key: string;
  is_champion?: boolean;
  precision: number;
  recall: number;
  f1_score: number;
  roc_auc: number;
  pr_auc: number;
  cv_pr_auc: number;
  train_seconds: number;
  best_params: Record<string, number | string>;
  confusion_matrix: {
    tn: number;
    fp: number;
    fn: number;
    tp: number;
  };
  roc_curve: CurvePoint[];
  pr_curve: CurvePoint[];
  threshold_sweep: Array<{
    threshold: number;
    precision: number;
    recall: number;
    f1: number;
    tp: number;
    fp: number;
    fn: number;
    tn: number;
  }>;
}

export interface GlobalShapFeature {
  feature: string;
  mean_abs_shap: number;
  relative_pct: number;
  mean_fraud_impact: number;
  mean_legit_impact: number;
  analyst_description?: string;
}

export interface AnalyticsOverview {
  eda: {
    raw_row_count: number;
    duplicate_rows_removed: number;
    clean_row_count: number;
    feature_count: number;
    total_missing_values: number;
    class_distribution: {
      legitimate: number;
      fraud: number;
      fraud_percentage: number;
    };
    amount_stats: {
      legitimate: { mean: number; median: number; p95: number; max: number };
      fraud: { mean: number; median: number; p95: number; max: number };
    };
    amount_distribution: Array<{
      bucket: string;
      legitimate_count: number;
      fraud_count: number;
      legitimate_pct: number;
      fraud_pct: number;
    }>;
    hourly_trends: Array<{
      hour: number;
      label: string;
      total_transactions: number;
      fraud_transactions: number;
      fraud_rate_pct: number;
      total_volume: number;
    }>;
  };
  champion: ModelMetricReport | null;
  models: ModelMetricReport[];
  global_shap_importance: GlobalShapFeature[];
  live_monitoring: {
    total_records: number;
    status_breakdown: Array<{ status: string; count: number }>;
    risk_breakdown: Array<{ tier: string; count: number }>;
  };
}

export interface ModelPerformanceResponse {
  model_version: string;
  trained_at: string;
  champion_key: string;
  champion_name: string;
  feature_columns: string[];
  split_summary: {
    train_rows_before_smote: number;
    train_fraud_before_smote: number;
    train_rows_after_smote: number;
    train_fraud_after_smote: number;
    smote_sampling_strategy: number;
    test_rows: number;
    test_fraud: number;
    test_legitimate: number;
    leakage_prevention: string;
  };
  eda_summary: {
    raw_row_count: number;
    duplicate_rows_removed: number;
    clean_row_count: number;
    total_missing_values: number;
    class_distribution: {
      legitimate: number;
      fraud: number;
      fraud_percentage: number;
    };
  };
  models: ModelMetricReport[];
}

export interface AlertItem {
  id: number;
  alert_code: string;
  transaction_id: number;
  transaction_code: string;
  transaction_amount: number;
  transaction_timestamp: string;
  prediction_status: PredictionStatus;
  severity: 'High' | 'Medium';
  title: string;
  description: string;
  probability: number;
  is_read: boolean;
  status: 'Open' | 'Acknowledged' | 'Resolved';
  created_at: string;
}

export interface AlertListResponse {
  items: AlertItem[];
  total: number;
  unread_count: number;
  high_count: number;
  medium_count: number;
}

export interface RiskThresholds {
  medium_risk_threshold: number;
  high_risk_threshold: number;
  critical_risk_threshold: number;
  database_dialect: string;
  model_version: string;
  model_name: string;
  model_loaded: boolean;
}
