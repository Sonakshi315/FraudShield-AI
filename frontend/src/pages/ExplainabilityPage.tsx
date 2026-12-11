import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import type { GlobalShapFeature, ShapExplanation } from '../types';
import { ErrorState, LoadingState } from '../components/LoadingState';
import { ShapWaterfall } from '../components/ShapWaterfall';
import { RiskBadge } from '../components/RiskBadge';

interface CandidateTxn {
  id: number;
  transaction_code: string;
  amount: number;
  predicted_probability: number;
  risk_category: string;
  actual_class: number | null;
  prediction_status: string;
  source: string;
}

export function ExplainabilityPage() {
  const [globalFeatures, setGlobalFeatures] = useState<GlobalShapFeature[]>([]);
  const [meta, setMeta] = useState<{ model_name: string; model_version: string; sample_scope: string } | null>(null);
  const [candidates, setCandidates] = useState<CandidateTxn[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedExplanation, setSelectedExplanation] = useState<{
    transaction_code: string;
    amount: number;
    explanation: ShapExplanation;
  } | null>(null);

  const [loadingGlobal, setLoadingGlobal] = useState(true);
  const [loadingLocal, setLoadingLocal] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadInitial = async () => {
    setLoadingGlobal(true);
    setError(null);
    try {
      const [gRes, cRes] = await Promise.all([
        api.getGlobalExplainability(),
        api.getExplainabilityCandidates(),
      ]);
      setGlobalFeatures(gRes.features);
      setMeta({
        model_name: gRes.model_name,
        model_version: gRes.model_version,
        sample_scope: gRes.sample_scope,
      });
      setCandidates(cRes);
      if (cRes.length > 0) {
        setSelectedId(cRes[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load SHAP explainability data');
    } finally {
      setLoadingGlobal(false);
    }
  };

  useEffect(() => {
    loadInitial();
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    setLoadingLocal(true);
    api
      .explainTransaction(selectedId)
      .then((res) => {
        setSelectedExplanation({
          transaction_code: res.transaction_code,
          amount: res.amount,
          explanation: res.explanation,
        });
      })
      .catch(() => {})
      .finally(() => setLoadingLocal(false));
  }, [selectedId]);

  if (loadingGlobal) return <LoadingState label="Loading SHAP explainability telemetry..." />;
  if (error) return <ErrorState message={error} onRetry={loadInitial} />;

  const top15 = globalFeatures.slice(0, 15);

  return (
    <div className="space-y-6">
      {/* Global SHAP Importance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-md border border-slate-200 bg-white p-5">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900">Global SHAP Feature Importance</h2>
            <p className="text-[11px] text-slate-500">
              {meta?.model_name} ({meta?.model_version}) — {meta?.sample_scope}
            </p>
          </div>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={top15} layout="vertical" margin={{ left: 10, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10, fill: '#64748B' }} />
                <YAxis
                  type="category"
                  dataKey="feature"
                  width={54}
                  tick={{ fontSize: 11, fill: '#0F172A', fontFamily: 'JetBrains Mono, monospace' }}
                />
                <Tooltip
                  contentStyle={{ backgroundColor: '#fff', border: '1px solid #E2E8F0', fontSize: '12px' }}
                  formatter={(v: number) => [v.toFixed(5), 'Mean |SHAP|']}
                />
                <Bar dataKey="mean_abs_shap" fill="#1D4ED8" radius={[0, 2, 2, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-md border border-slate-200 bg-white p-5 overflow-hidden flex flex-col">
          <h2 className="text-sm font-semibold text-slate-900">Analyst Feature Attribution Guide</h2>
          <p className="text-[11px] text-slate-500 mb-3">
            How top behavioral features shift fraud risk across fraud vs. legitimate baseline groups
          </p>
          <div className="overflow-y-auto max-h-80 divide-y divide-slate-100 pr-1">
            {top15.map((f) => (
              <div key={f.feature} className="py-2.5 first:pt-0">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-slate-900">{f.feature}</span>
                  <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
                    <span className="text-slate-600">{f.relative_pct.toFixed(1)}% weight</span>
                    <span className="text-red-600">Fraud avg: {f.mean_fraud_impact >= 0 ? '+' : ''}{f.mean_fraud_impact.toFixed(3)}</span>
                  </div>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">{f.analyst_description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Individual Transaction SHAP Explorer */}
      <div className="rounded-md border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Individual Prediction SHAP Explanation Inspector
            </h2>
            <p className="text-[11px] text-slate-500">
              Select a scored transaction to inspect exact positive and negative feature influences
            </p>
          </div>

          <div className="w-full sm:w-96">
            <select
              aria-label="Select transaction for SHAP explanation"
              value={selectedId ?? ''}
              onChange={(e) => setSelectedId(Number(e.target.value))}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.transaction_code} — ${c.amount.toFixed(2)} — {(c.predicted_probability * 100).toFixed(1)}% ({c.risk_category})
                </option>
              ))}
            </select>
          </div>
        </div>

        {loadingLocal ? (
          <LoadingState label="Computing SHAP values for selected transaction..." />
        ) : selectedExplanation ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <span className="font-mono font-semibold text-slate-900">
                {selectedExplanation.transaction_code}
              </span>
              <span className="font-mono text-slate-700 tabular-nums">
                Amount: ${selectedExplanation.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                Score: {(selectedExplanation.explanation.prediction_probability * 100).toFixed(2)}%
              </span>
              <RiskBadge risk={selectedExplanation.explanation.risk_category} />
            </div>

            <ShapWaterfall explanation={selectedExplanation.explanation} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
