import type { PredictionStatus, RiskCategory } from '../types';

export function RiskBadge({ risk }: { risk: RiskCategory | string }) {
  const styles: Record<string, string> = {
    Low: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Medium: 'bg-amber-50 text-amber-700 border-amber-200',
    High: 'bg-red-50 text-red-700 border-red-200',
    Critical: 'bg-red-100 text-red-800 border-red-300 font-semibold',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-medium border ${
        styles[risk] || 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          risk === 'Low'
            ? 'bg-emerald-600'
            : risk === 'Medium'
            ? 'bg-amber-500'
            : 'bg-red-600'
        }`}
      />
      {risk}
    </span>
  );
}

export function StatusBadge({ status }: { status: PredictionStatus | string }) {
  const styles: Record<string, string> = {
    Cleared: 'bg-slate-50 text-slate-700 border-slate-200',
    Flagged: 'bg-red-50 text-red-700 border-red-200',
    'Under Review': 'bg-amber-50 text-amber-700 border-amber-200',
    'Confirmed Fraud': 'bg-red-100 text-red-800 border-red-300',
    'False Positive': 'bg-blue-50 text-blue-700 border-blue-200',
  };
  return (
    <span
      className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-medium border ${
        styles[status] || 'bg-slate-50 text-slate-700 border-slate-200'
      }`}
    >
      {status}
    </span>
  );
}

export function ActualClassBadge({ actualClass }: { actualClass: number | null }) {
  if (actualClass === null || actualClass === undefined) {
    return <span className="text-[11px] text-slate-400 font-mono">Unlabeled</span>;
  }
  if (actualClass === 1) {
    return (
      <span className="inline-flex items-center rounded bg-red-50 border border-red-200 px-1.5 py-0.5 text-[11px] font-medium text-red-700">
        Fraud (1)
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">
      Legit (0)
    </span>
  );
}
