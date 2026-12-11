import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import type { AnalyticsOverview } from '../types';
import { ErrorState, LoadingState } from '../components/LoadingState';

export function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedModelKey, setSelectedModelKey] = useState<string>('');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAnalyticsOverview();
      setData(res);
      setSelectedModelKey(res.champion?.key || res.models[0]?.key || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <LoadingState label="Loading evaluation analytics and curves..." />;
  if (error || !data) return <ErrorState message={error || 'Analytics unavailable'} onRetry={load} />;

  const { eda, models, global_shap_importance } = data;
  const activeModel = models.find((m) => m.key === selectedModelKey) || models[0];

  // Combine ROC curves onto a normalized grid or render active model + diagonal baseline
  const rocSeries = (activeModel?.roc_curve || []).map((pt) => ({
    fpr: pt.x,
    tpr: pt.y,
    baseline: pt.x,
  }));

  const prSeries = (activeModel?.pr_curve || []).map((pt) => ({
    recall: pt.x,
    precision: pt.y,
  }));

  const modelComparisonData = models.map((m) => ({
    name: m.name,
    Precision: Number((m.precision * 100).toFixed(2)),
    Recall: Number((m.recall * 100).toFixed(2)),
    F1: Number((m.f1_score * 100).toFixed(2)),
    'PR-AUC': Number((m.pr_auc * 100).toFixed(2)),
  }));

  return (
    <div className="space-y-6">
      {/* Dataset Class Imbalance & Amount Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-md border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Clean Audited Dataset
          </div>
          <div className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">
            {eda.clean_row_count.toLocaleString()}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {eda.duplicate_rows_removed.toLocaleString()} exact duplicates removed pre-split
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Class Imbalance Ratio
          </div>
          <div className="mt-1 text-xl font-semibold text-red-700 tabular-nums">
            {eda.class_distribution.fraud_percentage.toFixed(4)}%
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {eda.class_distribution.fraud} fraud vs {eda.class_distribution.legitimate.toLocaleString()} legit
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Fraud Median / Mean Amount
          </div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            ${eda.amount_stats.fraud.median.toFixed(2)} / ${eda.amount_stats.fraud.mean.toFixed(2)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            P95: ${eda.amount_stats.fraud.p95.toFixed(2)} | Max: ${eda.amount_stats.fraud.max.toFixed(2)}
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Legitimate Median / Mean
          </div>
          <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            ${eda.amount_stats.legitimate.median.toFixed(2)} / ${eda.amount_stats.legitimate.mean.toFixed(2)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            P95: ${eda.amount_stats.legitimate.p95.toFixed(2)} | Max: ${eda.amount_stats.legitimate.max.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Hourly Transaction Volume & Fraud Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-md border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">48-Hour Dataset Volume Trend</h2>
          <p className="text-[11px] text-slate-500 mb-3">
            Hourly transaction counts across the 48-hour ULB capture window (H00–H47)
          </p>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={eda.hourly_trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748B' }} minTickGap={16} />
                <YAxis tick={{ fontSize: 10, fill: '#64748B' }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#fff', border: '1px solid #E2E8F0', fontSize: '12px' }}
                />
                <Area
                  type="monotone"
                  dataKey="total_transactions"
                  name="Total Transactions"
                  stroke="#1D4ED8"
                  fill="#DBEAFE"
                  fillOpacity={0.6}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-md border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">Hourly Fraud Incidence &amp; Rate (%)</h2>
          <p className="text-[11px] text-slate-500 mb-3">
            Actual fraud rate spikes noticeably during low-volume off-peak hours
          </p>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={eda.hourly_trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748B' }} minTickGap={16} />
                <YAxis tick={{ fontSize: 10, fill: '#64748B' }} tickFormatter={(v: number) => `${v}%`} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#fff', border: '1px solid #E2E8F0', fontSize: '12px' }}
                />
                <Line
                  type="monotone"
                  dataKey="fraud_rate_pct"
                  name="Fraud Rate (%)"
                  stroke="#DC2626"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Amount Distribution & Class Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-md border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Transaction Amount Distribution (% Share by Class)
          </h2>
          <p className="text-[11px] text-slate-500 mb-3">
            Normalized share within each class across ticket-size buckets
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={eda.amount_distribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 10, fill: '#64748B' }} tickFormatter={(v: number) => `${v}%`} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#fff', border: '1px solid #E2E8F0', fontSize: '12px' }}
                  formatter={(v: number) => [`${v}%`, 'Class Share']}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="legitimate_pct" name="Legitimate (%)" fill="#059669" radius={[2, 2, 0, 0]} />
                <Bar dataKey="fraud_pct" name="Fraud (%)" fill="#DC2626" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-md border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">Model Benchmark Comparison (%)</h2>
          <p className="text-[11px] text-slate-500 mb-3">
            Held-out test set metrics across candidate classifiers
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={modelComparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#475569' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#64748B' }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#fff', border: '1px solid #E2E8F0', fontSize: '12px' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="PR-AUC" fill="#0B1220" radius={[2, 2, 0, 0]} />
                <Bar dataKey="Precision" fill="#2563EB" radius={[2, 2, 0, 0]} />
                <Bar dataKey="Recall" fill="#059669" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Model Curves & Confusion Matrix Selector */}
      {activeModel && (
        <div className="rounded-md border border-slate-200 bg-white p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Held-Out Evaluation Curves &amp; Confusion Matrix
              </h2>
              <p className="text-[11px] text-slate-500">
                Inspect ROC, Precision-Recall, and classification matrix per trained model
              </p>
            </div>
            <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {models.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setSelectedModelKey(m.key)}
                  className={`rounded px-3 py-1 font-medium transition-colors ${
                    selectedModelKey === m.key
                      ? 'bg-[#0B1220] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.name} {m.is_champion ? '★' : ''}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4">
              <h3 className="text-xs font-semibold text-slate-800 mb-2">
                ROC Curve (AUC = {activeModel.roc_auc.toFixed(4)})
              </h3>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={rocSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis
                      dataKey="fpr"
                      type="number"
                      domain={[0, 1]}
                      tick={{ fontSize: 10, fill: '#64748B' }}
                      label={{ value: 'False Positive Rate', position: 'insideBottom', offset: -2, fontSize: 10 }}
                    />
                    <YAxis domain={[0, 1]} tick={{ fontSize: 10, fill: '#64748B' }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#fff', border: '1px solid #E2E8F0', fontSize: '11px' }}
                    />
                    <Line type="monotone" dataKey="tpr" name="TPR" stroke="#2563EB" strokeWidth={2} dot={false} />
                    <Line
                      type="monotone"
                      dataKey="baseline"
                      name="Random"
                      stroke="#94A3B8"
                      strokeDasharray="4 4"
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-4">
              <h3 className="text-xs font-semibold text-slate-800 mb-2">
                Precision-Recall Curve (PR-AUC = {activeModel.pr_auc.toFixed(4)})
              </h3>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={prSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis
                      dataKey="recall"
                      type="number"
                      domain={[0, 1]}
                      tick={{ fontSize: 10, fill: '#64748B' }}
                      label={{ value: 'Recall', position: 'insideBottom', offset: -2, fontSize: 10 }}
                    />
                    <YAxis domain={[0, 1]} tick={{ fontSize: 10, fill: '#64748B' }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#fff', border: '1px solid #E2E8F0', fontSize: '11px' }}
                    />
                    <Line
                      type="monotone"
                      dataKey="precision"
                      name="Precision"
                      stroke="#059669"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-4">
              <h3 className="text-xs font-semibold text-slate-800 mb-2">
                Confusion Matrix (@ 0.50 Threshold)
              </h3>
              <div className="grid grid-cols-2 gap-2.5 mt-3">
                <div className="rounded border border-emerald-200 bg-emerald-50/70 p-3">
                  <div className="text-[10px] font-semibold uppercase text-emerald-700">True Negatives</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-emerald-900 tabular-nums">
                    {activeModel.confusion_matrix.tn.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-emerald-700">Correct Legit</div>
                </div>
                <div className="rounded border border-amber-200 bg-amber-50/70 p-3">
                  <div className="text-[10px] font-semibold uppercase text-amber-700">False Positives</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-amber-900 tabular-nums">
                    {activeModel.confusion_matrix.fp.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-amber-700">False Alarms</div>
                </div>
                <div className="rounded border border-red-200 bg-red-50/70 p-3">
                  <div className="text-[10px] font-semibold uppercase text-red-700">False Negatives</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-red-900 tabular-nums">
                    {activeModel.confusion_matrix.fn.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-red-700">Missed Fraud</div>
                </div>
                <div className="rounded border border-blue-200 bg-blue-50/70 p-3">
                  <div className="text-[10px] font-semibold uppercase text-blue-700">True Positives</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-blue-900 tabular-nums">
                    {activeModel.confusion_matrix.tp.toLocaleString()}
                  </div>
                  <div className="text-[10px] text-blue-700">Fraud Caught</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Global Feature Importance */}
      <div className="rounded-md border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Top Global SHAP Feature Importance</h2>
        <p className="text-[11px] text-slate-500 mb-3">
          Mean absolute SHAP contribution across stratified held-out test transactions
        </p>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={global_shap_importance} layout="vertical" margin={{ left: 10, right: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 10, fill: '#64748B' }} />
              <YAxis
                type="category"
                dataKey="feature"
                width={56}
                tick={{ fontSize: 11, fill: '#0F172A', fontFamily: 'JetBrains Mono, monospace' }}
              />
              <Tooltip
                contentStyle={{ backgroundColor: '#fff', border: '1px solid #E2E8F0', fontSize: '12px' }}
              />
              <Bar dataKey="mean_abs_shap" name="Mean |SHAP|" fill="#0B1220" radius={[0, 2, 2, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
