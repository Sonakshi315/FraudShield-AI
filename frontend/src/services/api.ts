import type {
  AlertItem,
  AlertListResponse,
  AnalyticsOverview,
  AuthResponse,
  DashboardSummary,
  GlobalShapFeature,
  ModelPerformanceResponse,
  RiskThresholds,
  ShapExplanation,
  SimulatePredictionResponse,
  SimulatorSamplePreset,
  Transaction,
  TransactionDetail,
  TransactionFeatures,
  TransactionListResponse,
  User,
} from '../types';

const API_BASE = import.meta.env.VITE_API_URL || '';
const TOKEN_KEY = 'fraudshield_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body?.detail === 'string') {
        detail = body.detail;
      } else if (Array.isArray(body?.detail)) {
        detail = body.detail.map((d: { msg?: string }) => d.msg).filter(Boolean).join('; ');
      }
    } catch {
      // ignore json parse error
    }
    if (res.status === 401) {
      setStoredToken(null);
    }
    throw new ApiError(detail, res.status);
  }

  return res.json() as Promise<T>;
}

export const api = {
  // Auth
  login: (email: string, password: string) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (payload: {
    email: string;
    full_name: string;
    password: string;
    role: string;
    organization: string;
  }) =>
    request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  me: () => request<User>('/api/auth/me'),
  updateProfile: (payload: { full_name: string; role: string; organization: string }) =>
    request<User>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  changePassword: (payload: { current_password: string; new_password: string }) =>
    request<{ message: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Dashboard
  getDashboardSummary: (hours = 48) =>
    request<DashboardSummary>(`/api/dashboard/summary?hours=${hours}`),

  // Transactions
  listTransactions: (params: Record<string, string | number | undefined>) => {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== 'All') {
        searchParams.set(k, String(v));
      }
    });
    return request<TransactionListResponse>(`/api/transactions?${searchParams.toString()}`);
  },
  getTransaction: (id: number | string) =>
    request<TransactionDetail>(`/api/transactions/${id}`),
  reviewTransaction: (
    id: number | string,
    payload: { prediction_status: string; reviewer_notes?: string | null }
  ) =>
    request<Transaction>(`/api/transactions/${id}/review`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Simulator & Predictions
  getSimulatorSamples: () => request<SimulatorSamplePreset[]>('/api/predictions/samples'),
  simulatePrediction: (payload: {
    features: TransactionFeatures;
    persist: boolean;
    notes?: string;
  }) =>
    request<SimulatePredictionResponse>('/api/predictions/simulate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Explainability
  getGlobalExplainability: () =>
    request<{
      model_name: string;
      model_version: string;
      sample_scope: string;
      features: GlobalShapFeature[];
    }>('/api/explainability/global'),
  getExplainabilityCandidates: () =>
    request<
      Array<{
        id: number;
        transaction_code: string;
        amount: number;
        predicted_probability: number;
        risk_category: string;
        actual_class: number | null;
        prediction_status: string;
        source: string;
      }>
    >('/api/explainability/candidates'),
  explainTransaction: (id: number) =>
    request<{
      transaction_id: number;
      transaction_code: string;
      amount: number;
      timestamp: string;
      actual_class: number | null;
      prediction_status: string;
      explanation: ShapExplanation;
    }>(`/api/explainability/transactions/${id}`),

  // Analytics & Models
  getAnalyticsOverview: () => request<AnalyticsOverview>('/api/analytics/overview'),
  getModelPerformance: () => request<ModelPerformanceResponse>('/api/models/performance'),

  // Alerts
  listAlerts: (params: { severity?: string; read_filter?: string; status_filter?: string }) => {
    const sp = new URLSearchParams();
    if (params.severity && params.severity !== 'All') sp.set('severity', params.severity);
    if (params.read_filter && params.read_filter !== 'all') sp.set('read_filter', params.read_filter);
    if (params.status_filter && params.status_filter !== 'All') sp.set('status_filter', params.status_filter);
    return request<AlertListResponse>(`/api/alerts?${sp.toString()}`);
  },
  updateAlert: (id: number, payload: { is_read?: boolean; status?: string }) =>
    request<AlertItem>(`/api/alerts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  markAllAlertsRead: () =>
    request<{ updated_count: number }>('/api/alerts/mark-all-read', { method: 'POST' }),

  // Settings
  getThresholds: () => request<RiskThresholds>('/api/settings/thresholds'),
  updateThresholds: (payload: {
    medium_risk_threshold: number;
    high_risk_threshold: number;
    critical_risk_threshold: number;
  }) =>
    request<RiskThresholds>('/api/settings/thresholds', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};
