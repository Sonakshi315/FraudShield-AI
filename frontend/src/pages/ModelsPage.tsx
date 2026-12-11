import { useEffect, useState } from 'react';
import { Award, CheckCircle2, ShieldCheck } from 'lucide-react';
import {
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
import type { ModelPerformanceResponse } from '../types';
import { ErrorState, LoadingState } from '../components/LoadingState';

export function ModelsPage() {
  const [data, setData] = useState<ModelPerformanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getModelPerformance();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load model benchmarks');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <LoadingState label="Loading model evaluation report..." />;
  if (error || !data) return <ErrorState message={error || 'Model data unavailable'} onRetry={load} />;

  const champion = data.models.find((m) => m.is_champion) || data.models[0];

  return (
    <div className="space-y-6">
      {/* Champion & Pipeline Integrity Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-md border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded bg-blue-50 border border-blue-200 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
              <Award className="h-3.5 w-3.5" />
              Selected Champion Model
            </span>
            <span className="font-mono text-xs text-slate-500">{data.model_version}</span>
          </div>
          <h2 className="mt-3 text-xl font-semibold text-slate-900">{data.champion_name}</h2>
          <p className="mt-1 text-xs text-slate-500">
            Selected objectively by highest held-out Precision-Recall AUC (PR-AUC) on untouched test data.
          </p>

          {champion && (
            <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4">
              <div>
                <div className="text-[10px] uppercase text-slate-500">PR-AUC</div>
                <div className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {champion.pr_auc.toFixed(4)}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-500">ROC-AUC</div>
                <div className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {champion.roc_auc.toFixed(4)}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-slate-500">F1-Score</div>
                <div className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {champion.f1_score.toFixed(4)}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 rounded-md border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Data Hygiene &amp; Leakage Prevention Audit
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate-600">{data.split_summary.leakage_prevention}</p>

          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded border border-slate-100 bg-slate-50 p-2.5">
              <div className="text-[10px] text-slate-500">Raw Dataset</div>
              <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                {data.eda_summary.raw_row_count.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500">
                Missing: {data.eda_summary.total_missing_values}
              </div>
            </div>
            <div className="rounded border border-slate-100 bg-slate-50 p-2.5">
              <div className="text-[10px] text-slate-500">Deduplicated</div>
              <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                {data.eda_summary.clean_row_count.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500">
                -{data.eda_summary.duplicate_rows_removed.toLocaleString()} dupes
              </div>
            </div>
            <div className="rounded border border-slate-100 bg-slate-50 p-2.5">
              <div className="text-[10px] text-slate-500">Train Split (SMOTE)</div>
              <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                {data.split_summary.train_rows_after_smote.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500">
                From {data.split_summary.train_rows_before_smote.toLocaleString()} raw
              </div>
            </div>
            <div className="rounded border border-slate-100 bg-slate-50 p-2.5">
              <div className="text-[10px] text-slate-500">Held-Out Test</div>
              <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                {data.split_summary.test_rows.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500">
                {data.split_summary.test_fraud} fraud (untouched)
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Model Comparison Table */}
      <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Held-Out Validation Comparison (Logistic Regression vs. Random Forest vs. XGBoost)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Model</th>
                <th className="px-4 py-2.5 text-right">PR-AUC</th>
                <th className="px-4 py-2.5 text-right">ROC-AUC</th>
                <th className="px-4 py-2.5 text-right">Precision</th>
                <th className="px-4 py-2.5 text-right">Recall</th>
                <th className="px-4 py-2.5 text-right">F1-Score</th>
                <th className="px-4 py-2.5 text-right">CV PR-AUC</th>
                <th className="px-4 py-2.5 text-right">Fit Time</th>
                <th className="px-4 py-2.5">Tuned Parameters</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.models.map((m) => (
                <tr key={m.key} className={m.is_champion ? 'bg-blue-50/35' : ''}>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    <div className="flex items-center gap-2">
                      <span>{m.name}</span>
                      {m.is_champion && (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" /> Champion
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    {m.pr_auc.toFixed(4)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                    {m.roc_auc.toFixed(4)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                    {(m.precision * 100).toFixed(2)}%
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                    {(m.recall * 100).toFixed(2)}%
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                    {m.f1_score.toFixed(4)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-slate-500 tabular-nums">
                    {m.cv_pr_auc.toFixed(4)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-slate-500 tabular-nums">
                    {m.train_seconds.toFixed(2)}s
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                    {Object.entries(m.best_params)
                      .map(([k, v]) => `${k}=${v}`)
                      .join(', ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Threshold Sensitivity Sweep for Champion */}
      {champion && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-md border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Threshold Sensitivity Curve ({champion.name})
            </h3>
            <p className="text-[11px] text-slate-500 mb-3">
              Precision vs. Recall tradeoff across probability cutoffs (0.10 to 0.90) on held-out test split
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={champion.threshold_sweep}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="threshold" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis domain={[0, 1]} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#fff', border: '1px solid #E2E8F0', fontSize: '12px' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line type="monotone" dataKey="precision" name="Precision" stroke="#2563EB" strokeWidth={2} />
                  <Line type="monotone" dataKey="recall" name="Recall" stroke="#059669" strokeWidth={2} />
                  <Line type="monotone" dataKey="f1" name="F1-Score" stroke="#0B1220" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-md border border-slate-200 bg-white p-4 overflow-hidden">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              Threshold Decision Matrix ({champion.name})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-2.5 py-2">Cutoff</th>
                    <th className="px-2.5 py-2 text-right">Prec</th>
                    <th className="px-2.5 py-2 text-right">Rec</th>
                    <th className="px-2.5 py-2 text-right">TP</th>
                    <th className="px-2.5 py-2 text-right">FP</th>
                    <th className="px-2.5 py-2 text-right">FN</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {champion.threshold_sweep.map((row) => (
                    <tr key={row.threshold} className={row.threshold === 0.5 ? 'bg-blue-50/40 font-semibold' : ''}>
                      <td className="px-2.5 py-1.5">{row.threshold.toFixed(1)}</td>
                      <td className="px-2.5 py-1.5 text-right">{(row.precision * 100).toFixed(1)}%</td>
                      <td className="px-2.5 py-1.5 text-right">{(row.recall * 100).toFixed(1)}%</td>
                      <td className="px-2.5 py-1.5 text-right text-emerald-700">{row.tp}</td>
                      <td className="px-2.5 py-1.5 text-right text-amber-700">{row.fp}</td>
                      <td className="px-2.5 py-1.5 text-right text-red-700">{row.fn}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
