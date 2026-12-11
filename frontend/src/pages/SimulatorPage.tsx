import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Play, RotateCcw, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import type {
  SimulatePredictionResponse,
  SimulatorSamplePreset,
  TransactionFeatures,
} from '../types';
import { RiskBadge } from '../components/RiskBadge';
import { ShapWaterfall } from '../components/ShapWaterfall';
import { LoadingState } from '../components/LoadingState';
import { useToast } from '../context/ToastContext';

const DEFAULT_FEATURES: TransactionFeatures = {
  Time: 45200,
  Amount: 142.5,
  V1: -0.45, V2: 0.62, V3: 1.15, V4: -0.22, V5: 0.14, V6: -0.31, V7: 0.42,
  V8: 0.08, V9: -0.15, V10: 0.19, V11: -0.52, V12: 0.44, V13: -0.12, V14: 0.25,
  V15: 0.38, V16: 0.09, V17: -0.11, V18: 0.16, V19: -0.05, V20: 0.07, V21: -0.09,
  V22: -0.21, V23: 0.03, V24: 0.11, V25: -0.08, V26: 0.14, V27: 0.02, V28: 0.01,
};

export function SimulatorPage() {
  const { pushToast } = useToast();
  const [samples, setSamples] = useState<SimulatorSamplePreset[]>([]);
  const [selectedSampleId, setSelectedSampleId] = useState<string>('');
  const [features, setFeatures] = useState<TransactionFeatures>(DEFAULT_FEATURES);
  const [persist, setPersist] = useState(true);
  const [notes, setNotes] = useState('');
  const [loadingSamples, setLoadingSamples] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SimulatePredictionResponse | null>(null);

  useEffect(() => {
    api
      .getSimulatorSamples()
      .then((res) => {
        setSamples(res);
        if (res.length > 0) {
          setSelectedSampleId(res[0].id);
          setFeatures({ ...res[0].features });
        }
      })
      .catch(() => {})
      .finally(() => setLoadingSamples(false));
  }, []);

  const handleSampleSelect = (sample: SimulatorSamplePreset) => {
    setSelectedSampleId(sample.id);
    setFeatures({ ...sample.features });
    setResult(null);
  };

  const handleFieldChange = (key: string, value: string) => {
    const parsed = parseFloat(value);
    setFeatures((prev) => ({
      ...prev,
      [key]: Number.isNaN(parsed) ? 0 : parsed,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.simulatePrediction({
        features,
        persist,
        notes: notes.trim() || undefined,
      });
      setResult(res);
      pushToast(
        `Scored ${(res.predicted_probability * 100).toFixed(2)}% (${res.risk_category} Risk)`,
        res.risk_category === 'High' || res.risk_category === 'Critical' ? 'info' : 'success',
        res.alert_created ? 'Risk alert generated in Alerts Queue.' : undefined
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Simulation failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const vKeys = Array.from({ length: 28 }, (_, i) => `V${i + 1}`);

  return (
    <div className="space-y-5">
      {/* Sample Presets Bar */}
      <div className="rounded-md border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Held-Out Dataset Sample Presets</h2>
            <p className="text-[11px] text-slate-500">
              Load genuine test-set records matching the exact 30-feature model schema, then adjust any input.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedSampleId('');
              setFeatures({ ...DEFAULT_FEATURES });
              setResult(null);
            }}
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <RotateCcw className="h-3 w-3" />
            Reset Defaults
          </button>
        </div>

        {loadingSamples ? (
          <LoadingState label="Loading held-out test samples..." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {samples.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => handleSampleSelect(s)}
                className={`text-left rounded-md border p-3 transition-colors ${
                  selectedSampleId === s.id
                    ? 'border-blue-600 bg-blue-50/40'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">{s.label}</span>
                  <RiskBadge risk={s.expected_risk_tier} />
                </div>
                <p className="mt-1 text-[11px] text-slate-500">{s.description}</p>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Split: Feature Form & Prediction Output */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 rounded-md border border-slate-200 bg-white p-4 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Transaction Feature Vector</h3>
              <p className="text-[11px] text-slate-500">
                Exact 30-feature schema: Time, Amount, V1–V28
              </p>
            </div>
            <Sparkles className="h-4 w-4 text-blue-600" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sim-time" className="block text-[11px] font-medium text-slate-700 mb-1">
                Time (seconds)
              </label>
              <input
                id="sim-time"
                type="number"
                step="any"
                min={0}
                value={features.Time}
                onChange={(e) => handleFieldChange('Time', e.target.value)}
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="sim-amount" className="block text-[11px] font-medium text-slate-700 mb-1">
                Amount (USD)
              </label>
              <input
                id="sim-amount"
                type="number"
                step="0.01"
                min={0}
                value={features.Amount}
                onChange={(e) => handleFieldChange('Amount', e.target.value)}
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium text-slate-700 mb-2">
              PCA Behavioral Components (V1–V28)
            </div>
            <div className="grid grid-cols-4 gap-2 max-h-72 overflow-y-auto pr-1">
              {vKeys.map((k) => (
                <div key={k}>
                  <label htmlFor={`sim-${k}`} className="block font-mono text-[10px] text-slate-500 mb-0.5">
                    {k}
                  </label>
                  <input
                    id={`sim-${k}`}
                    type="number"
                    step="0.0001"
                    value={features[k]}
                    onChange={(e) => handleFieldChange(k, e.target.value)}
                    className="w-full rounded border border-slate-200 px-2 py-1 font-mono text-[11px] text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3 space-y-3">
            <div>
              <label htmlFor="sim-notes" className="block text-[11px] font-medium text-slate-700 mb-1">
                Simulation Note (Optional)
              </label>
              <input
                id="sim-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Stress-testing high V14 negative spike"
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={persist}
                onChange={(e) => setPersist(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              Persist transaction to Monitoring Ledger &amp; generate alerts if flagged
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-[#0B1220] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {submitting ? 'Scoring & Computing SHAP...' : 'Run Fraud Risk Prediction'}
            </button>
          </div>
        </form>

        {/* Results & SHAP Column */}
        <div className="xl:col-span-7 space-y-4">
          {!result ? (
            <div className="flex h-full min-h-[380px] flex-col items-center justify-center rounded-md border border-dashed border-slate-300 bg-white p-8 text-center">
              <p className="text-sm font-semibold text-slate-800">Ready to Score Transaction</p>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                Select a held-out sample or enter custom feature values and submit to receive
                real-time model fraud probability, risk tier classification, and SHAP explanations.
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-md border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Real-Time Model Risk Output
                    </div>
                    <div className="mt-1 flex items-baseline gap-3">
                      <span
                        className={`font-mono text-3xl font-semibold tabular-nums ${
                          result.predicted_probability >= 0.7
                            ? 'text-red-700'
                            : result.predicted_probability >= 0.35
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {(result.predicted_probability * 100).toFixed(2)}%
                      </span>
                      <RiskBadge risk={result.risk_category} />
                    </div>
                    <p className="mt-1 text-xs font-medium text-slate-800">
                      {result.classification_label}
                    </p>
                  </div>

                  {result.transaction && (
                    <Link
                      to={`/transactions/${result.transaction.id}`}
                      className="rounded border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
                    >
                      Open {result.transaction.transaction_code} &rarr;
                    </Link>
                  )}
                </div>

                {/* Clear distinction: Model Prediction vs Confirmed Fraud */}
                <div className="mt-4 flex items-start gap-2.5 rounded border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <div>
                    <span className="font-semibold">Model Prediction Notice: </span>
                    {result.prediction_disclaimer}
                  </div>
                </div>
              </div>

              <div className="rounded-md border border-slate-200 bg-white p-5">
                <h3 className="text-sm font-semibold text-slate-900 mb-3">
                  Live SHAP Feature Attribution
                </h3>
                <ShapWaterfall explanation={result.explanation} />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
