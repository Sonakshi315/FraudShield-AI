import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronDown, ChevronUp, ShieldCheck } from 'lucide-react';
import { api } from '../services/api';
import type { PredictionStatus, TransactionDetail } from '../types';
import { ActualClassBadge, RiskBadge, StatusBadge } from '../components/RiskBadge';
import { ErrorState, LoadingState } from '../components/LoadingState';
import { ShapWaterfall } from '../components/ShapWaterfall';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useToast } from '../context/ToastContext';

export function TransactionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { pushToast } = useToast();

  const [txn, setTxn] = useState<TransactionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusInput, setStatusInput] = useState<PredictionStatus>('Under Review');
  const [notesInput, setNotesInput] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showRawFeatures, setShowRawFeatures] = useState(false);

  const loadDetail = async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getTransaction(id);
      setTxn(res);
      setStatusInput(res.prediction_status);
      setNotesInput(res.reviewer_notes || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load transaction details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [id]);

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (statusInput === 'Confirmed Fraud' || statusInput === 'False Positive') {
      setConfirmOpen(true);
    } else {
      executeReviewSave();
    }
  };

  const executeReviewSave = async () => {
    if (!id) return;
    setSaving(true);
    try {
      const updated = await api.reviewTransaction(id, {
        prediction_status: statusInput,
        reviewer_notes: notesInput,
      });
      setTxn((prev) => (prev ? { ...prev, ...updated } : prev));
      setConfirmOpen(false);
      pushToast(`Status updated to ${updated.prediction_status}`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState label="Computing transaction SHAP attribution..." />;
  if (error || !txn) return <ErrorState message={error || 'Transaction not found'} onRetry={loadDetail} />;

  const orderedFeatureKeys = ['Time', 'Amount', ...Array.from({ length: 28 }, (_, i) => `V${i + 1}`)];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/transactions"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Transaction Monitoring
        </Link>
        <div className="text-xs text-slate-500 font-mono">
          Model {txn.model_version} | Source: {txn.source}
        </div>
      </div>

      {/* Top Summary Ledger + Analyst Adjudication Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-md border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Transaction Identifier
              </div>
              <h2 className="mt-0.5 font-mono text-lg font-semibold text-slate-900">
                {txn.transaction_code}
              </h2>
              <p className="mt-0.5 font-mono text-xs text-slate-500">
                {new Date(txn.timestamp).toISOString().replace('T', ' ').slice(0, 19)} UTC
              </p>
            </div>
            <div className="flex items-center gap-2">
              <RiskBadge risk={txn.risk_category} />
              <StatusBadge status={txn.prediction_status} />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <div className="text-[11px] text-slate-500">Transaction Amount</div>
              <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                ${txn.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Predicted Fraud Prob</div>
              <div
                className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
                  txn.predicted_probability >= 0.7
                    ? 'text-red-700'
                    : txn.predicted_probability >= 0.35
                    ? 'text-amber-700'
                    : 'text-emerald-700'
                }`}
              >
                {(txn.predicted_probability * 100).toFixed(2)}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Model Class Output</div>
              <div className="mt-1 text-xs font-medium text-slate-800">
                {txn.predicted_class === 1 ? 'Flagged Anomaly (1)' : 'Nominal Baseline (0)'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Confirmed / Actual Class</div>
              <div className="mt-1">
                <ActualClassBadge actualClass={txn.actual_class} />
              </div>
            </div>
          </div>

          {txn.reviewed_by && (
            <div className="mt-4 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Last reviewed by <span className="font-medium text-slate-900">{txn.reviewed_by}</span>
              {txn.reviewed_at && (
                <> on {new Date(txn.reviewed_at).toISOString().replace('T', ' ').slice(0, 19)} UTC</>
              )}
            </div>
          )}
        </div>

        {/* Analyst Case Adjudication Form */}
        <form
          onSubmit={handleReviewSubmit}
          className="lg:col-span-5 rounded-md border border-slate-200 bg-white p-5 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-blue-600" />
              <h3 className="text-sm font-semibold text-slate-900">Analyst Adjudication</h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Distinguish probabilistic model predictions from confirmed fraud outcomes.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="statusSelect" className="block text-xs font-medium text-slate-700 mb-1">
                  Disposition Status
                </label>
                <select
                  id="statusSelect"
                  value={statusInput}
                  onChange={(e) => setStatusInput(e.target.value as PredictionStatus)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="Under Review">Under Review</option>
                  <option value="Flagged">Flagged</option>
                  <option value="Cleared">Cleared</option>
                  <option value="Confirmed Fraud">Confirmed Fraud</option>
                  <option value="False Positive">False Positive</option>
                </select>
              </div>

              <div>
                <label htmlFor="reviewerNotes" className="block text-xs font-medium text-slate-700 mb-1">
                  Investigation Notes
                </label>
                <textarea
                  id="reviewerNotes"
                  rows={3}
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="Document cardholder outreach, velocity verification, or issuer evidence..."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="mt-4 w-full rounded-md bg-[#0B1220] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {saving ? 'Saving Disposition...' : 'Save Review Disposition'}
          </button>
        </form>
      </div>

      {/* SHAP Explainability Section */}
      {txn.explanation && (
        <div className="rounded-md border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            SHAP Feature Attribution for {txn.transaction_code}
          </h3>
          <ShapWaterfall explanation={txn.explanation} />
        </div>
      )}

      {/* Collapsible Raw Feature Matrix */}
      <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setShowRawFeatures((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50"
        >
          <span>Raw Model Input Feature Vector (Time, Amount, PCA V1–V28)</span>
          {showRawFeatures ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {showRawFeatures && (
          <div className="border-t border-slate-200 p-4 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
            {orderedFeatureKeys.map((k) => (
              <div key={k} className="rounded border border-slate-100 bg-slate-50 px-2.5 py-1.5">
                <div className="font-mono text-[10px] font-semibold text-slate-500">{k}</div>
                <div className="font-mono text-xs text-slate-900 tabular-nums">
                  {Number(txn.features[k] ?? 0).toFixed(4)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title={`Confirm "${statusInput}" Disposition`}
        description={`Marking ${txn.transaction_code} as "${statusInput}" will update the ground-truth label and automatically resolve open alerts linked to this transaction.`}
        confirmLabel="Confirm Disposition"
        destructive={statusInput === 'Confirmed Fraud'}
        loading={saving}
        onConfirm={executeReviewSave}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
