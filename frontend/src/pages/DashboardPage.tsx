import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, CheckCircle2, ShieldAlert } from 'lucide-react';
import { api } from '../services/api';
import type { DashboardSummary } from '../types';
import { ErrorState, LoadingState } from '../components/LoadingState';
import { RiskBadge, StatusBadge } from '../components/RiskBadge';

export function DashboardPage() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [hours, setHours] = useState<number>(48);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const loadData = async (windowHours: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getDashboardSummary(windowHours);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard telemetry');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(hours);
  }, [hours]);

  if (loading && !data) return <LoadingState label="Loading executive risk dashboard..." />;
  if (error && !data) return <ErrorState message={error} onRetry={() => loadData(hours)} />;
  if (!data) return null;

  const { kpis, risk_distribution, volume_series, recent_suspicious, model_status } = data;

  const tierColors: Record<string, string> = {
    Low: 'bg-emerald-600',
    Medium: 'bg-amber-500',
    High: 'bg-red-500',
    Critical: 'bg-red-700',
  };

  return (
    <div className="space-y-6">
      {/* Top Header Strip with Window Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500">
            Real-time surveillance feed backed by{' '}
            <span className="font-medium text-slate-700">{model_status.model_name}</span> (
            <span className="font-mono">{model_status.model_version}</span>) across{' '}
            <span className="font-medium text-slate-700 tabular-nums">
              {kpis.dataset_baseline_transactions.toLocaleString()}
            </span>{' '}
            audited baseline records.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-xs">
            {[12, 24, 48].map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHours(h)}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  hours === h
                    ? 'bg-[#0B1220] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {h}h Window
              </button>
            ))}
          </div>
          <Link
            to="/simulator"
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 transition-colors"
          >
            Score Transaction
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Institutional Metric Strip (Single Unified Ledger Row, No Oversized Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 rounded-md border border-slate-200 bg-white">
        <div className="p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Transactions Monitored
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {kpis.total_transactions.toLocaleString()}
            </span>
            <span className="text-[11px] text-slate-500 tabular-nums">
              ${kpis.total_monitored_volume.toLocaleString(undefined, { maximumFractionDigits: 0 })} vol
            </span>
          </div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Fraudulent Identified
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-semibold tracking-tight text-red-600 tabular-nums">
              {kpis.fraudulent_identified.toLocaleString()}
            </span>
            <span className="text-[11px] font-medium text-amber-700 tabular-nums">
              {kpis.open_high_alerts} open high alerts
            </span>
          </div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Flagged Rate
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {kpis.fraud_detection_rate_pct.toFixed(2)}%
            </span>
            <span className="text-[11px] text-slate-500">of monitored feed</span>
          </div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Flagged Transaction Value
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              ${kpis.flagged_transaction_value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span className="text-[11px] text-slate-500">exposure protected</span>
          </div>
        </div>
      </div>

      {/* Primary Charts Grid: 7/5 Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-md border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Transaction Volume Over Time</h2>
              <p className="text-[11px] text-slate-500">
                2-hour bucketed dollar volume and transaction counts across monitored stream
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={volume_series} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: '#64748B' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `$${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                  formatter={(value: number, name: string) => [
                    name === 'volume' ? `$${value.toLocaleString()}` : value,
                    name === 'volume' ? 'Total Volume' : 'Transactions',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="volume"
                  stroke="#1D4ED8"
                  strokeWidth={2}
                  fill="#DBEAFE"
                  fillOpacity={0.55}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-md border border-slate-200 bg-white p-4">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900">Fraud Anomaly Trends</h2>
            <p className="text-[11px] text-slate-500">
              Flagged anomalous transactions per 2-hour interval
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={volume_series} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: '#64748B' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="flagged_transactions"
                  name="Flagged Anomalies"
                  fill="#DC2626"
                  radius={[2, 2, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Risk Distribution + Champion Model Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-md border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Risk Tier Distribution</h2>
              <p className="text-[11px] text-slate-500">
                Breakdown of monitored transactions across probability severity tiers
              </p>
            </div>
            <Link
              to="/transactions"
              className="text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              Inspect Queue &rarr;
            </Link>
          </div>

          {/* Segmented Horizontal Distribution Bar */}
          <div className="mt-4 flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
            {risk_distribution.map((item) =>
              item.percentage > 0 ? (
                <div
                  key={item.tier}
                  style={{ width: `${Math.max(item.percentage, 1)}%` }}
                  className={`${tierColors[item.tier] || 'bg-slate-400'} border-r border-white last:border-r-0`}
                  title={`${item.tier}: ${item.count} (${item.percentage}%)`}
                />
              ) : null
            )}
          </div>

          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {risk_distribution.map((item) => (
              <div key={item.tier} className="rounded border border-slate-100 bg-slate-50/70 p-2.5">
                <div className="flex items-center justify-between">
                  <RiskBadge risk={item.tier} />
                  <span className="font-mono text-xs font-semibold text-slate-800 tabular-nums">
                    {item.percentage.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-2 flex items-baseline justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>{item.count.toLocaleString()} txns</span>
                  <span>${item.volume.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-md border border-slate-200 bg-white p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Active Scoring Model</h2>
              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                <CheckCircle2 className="h-3 w-3" />
                {model_status.loaded ? 'Online' : 'Offline'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Held-out validation metrics (stratified 20% test split, zero SMOTE leakage)
            </p>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3 border-y border-slate-100 py-3">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500">PR-AUC</div>
              <div className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
                {model_status.pr_auc !== null ? model_status.pr_auc.toFixed(4) : '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500">ROC-AUC</div>
              <div className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
                {model_status.roc_auc !== null ? model_status.roc_auc.toFixed(4) : '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500">F1-Score</div>
              <div className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
                {model_status.f1_score !== null ? model_status.f1_score.toFixed(4) : '—'}
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between text-xs">
            <Link to="/models" className="font-medium text-blue-600 hover:text-blue-700">
              View Model Benchmarks &rarr;
            </Link>
            <Link to="/explainability" className="font-medium text-slate-600 hover:text-slate-900">
              SHAP Attribution &rarr;
            </Link>
          </div>
        </div>
      </div>

      {/* Recent Suspicious Transactions Table */}
      <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-red-600" />
            <h2 className="text-sm font-semibold text-slate-900">Recent Suspicious Transactions</h2>
          </div>
          <Link
            to="/transactions?risk_category=High"
            className="text-xs font-medium text-blue-600 hover:text-blue-700"
          >
            View All Flagged &rarr;
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Transaction ID</th>
                <th className="px-4 py-2.5">Timestamp (UTC)</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
                <th className="px-4 py-2.5 text-right">Fraud Prob</th>
                <th className="px-4 py-2.5">Risk Tier</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recent_suspicious.map((t) => (
                <tr
                  key={t.id}
                  onClick={() => navigate(`/transactions/${t.id}`)}
                  className="cursor-pointer hover:bg-slate-50 transition-colors"
                >
                  <td className="px-4 py-2.5 font-mono font-medium text-blue-700">
                    {t.transaction_code}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-600 tabular-nums">
                    {new Date(t.timestamp).toISOString().replace('T', ' ').slice(0, 19)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                    ${t.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold text-red-700 tabular-nums">
                    {(t.predicted_probability * 100).toFixed(2)}%
                  </td>
                  <td className="px-4 py-2.5">
                    <RiskBadge risk={t.risk_category} />
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={t.prediction_status} />
                  </td>
                  <td className="px-4 py-2.5 text-slate-500">{t.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
