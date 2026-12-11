import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCheck, Eye, EyeOff, ExternalLink } from 'lucide-react';
import { api } from '../services/api';
import type { AlertItem, AlertListResponse } from '../types';
import { ErrorState, LoadingState } from '../components/LoadingState';
import { EmptyState } from '../components/EmptyState';
import { StatusBadge } from '../components/RiskBadge';
import { useToast } from '../context/ToastContext';

export function AlertsPage() {
  const { pushToast } = useToast();
  const [data, setData] = useState<AlertListResponse | null>(null);
  const [severity, setSeverity] = useState('All');
  const [readFilter, setReadFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAlerts = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listAlerts({
        severity,
        read_filter: readFilter,
        status_filter: statusFilter,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load alerts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlerts();
  }, [severity, readFilter, statusFilter]);

  const toggleRead = async (alert: AlertItem) => {
    try {
      const updated = await api.updateAlert(alert.id, { is_read: !alert.is_read });
      setData((prev) =>
        prev
          ? {
              ...prev,
              unread_count: prev.unread_count + (updated.is_read ? -1 : 1),
              items: prev.items.map((a) => (a.id === updated.id ? updated : a)),
            }
          : prev
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update alert', 'error');
    }
  };

  const updateAlertStatus = async (alert: AlertItem, status: 'Acknowledged' | 'Resolved') => {
    try {
      const updated = await api.updateAlert(alert.id, { status });
      setData((prev) =>
        prev
          ? {
              ...prev,
              unread_count: !alert.is_read && updated.is_read ? Math.max(0, prev.unread_count - 1) : prev.unread_count,
              items: prev.items.map((a) => (a.id === updated.id ? updated : a)),
            }
          : prev
      );
      pushToast(`Alert ${alert.alert_code} marked ${status}`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update status', 'error');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await api.markAllAlertsRead();
      pushToast(`Marked ${res.updated_count} alerts as read`, 'success');
      loadAlerts();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Operation failed', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Alert Summary & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-6 text-xs">
          <div>
            <span className="text-slate-500">Unread Alerts: </span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {data?.unread_count ?? 0}
            </span>
          </div>
          <div>
            <span className="text-slate-500">High Severity: </span>
            <span className="font-mono font-semibold text-red-700 tabular-nums">
              {data?.high_count ?? 0}
            </span>
          </div>
          <div>
            <span className="text-slate-500">Medium Severity: </span>
            <span className="font-mono font-semibold text-amber-700 tabular-nums">
              {data?.medium_count ?? 0}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleMarkAllRead}
          disabled={!data || data.unread_count === 0}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40"
        >
          <CheckCheck className="h-3.5 w-3.5" />
          Mark All Read
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          aria-label="Filter by severity"
          value={severity}
          onChange={(e) => setSeverity(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800"
        >
          <option value="All">All Severities</option>
          <option value="High">High Risk Alerts</option>
          <option value="Medium">Medium Risk Alerts</option>
        </select>

        <select
          aria-label="Filter by read state"
          value={readFilter}
          onChange={(e) => setReadFilter(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800"
        >
          <option value="all">All Read States</option>
          <option value="unread">Unread Only</option>
          <option value="read">Read Only</option>
        </select>

        <select
          aria-label="Filter by alert workflow status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800"
        >
          <option value="All">All Workflow States</option>
          <option value="Open">Open</option>
          <option value="Acknowledged">Acknowledged</option>
          <option value="Resolved">Resolved</option>
        </select>
      </div>

      {/* Alert List */}
      {loading && !data ? (
        <LoadingState label="Loading risk alerts..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadAlerts} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          title="No alerts match your filters"
          description="Try resetting your severity or read-state filters to view alert history."
        />
      ) : (
        <div className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white overflow-hidden">
          {data.items.map((alert) => (
            <div
              key={alert.id}
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-4 py-3.5 transition-colors ${
                !alert.is_read ? 'bg-blue-50/30 border-l-2 border-l-blue-600' : 'bg-white'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                      alert.severity === 'High'
                        ? 'bg-red-50 text-red-700 border border-red-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                  >
                    {alert.severity}
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-900">
                    {alert.alert_code}
                  </span>
                  <span className="text-xs font-medium text-slate-900">{alert.title}</span>
                  {!alert.is_read && (
                    <span className="h-2 w-2 rounded-full bg-blue-600" title="Unread" />
                  )}
                </div>

                <p className="text-xs text-slate-600">{alert.description}</p>

                <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 font-mono tabular-nums">
                  <span>{new Date(alert.created_at).toISOString().replace('T', ' ').slice(0, 19)} UTC</span>
                  <span>Amount: ${alert.transaction_amount.toFixed(2)}</span>
                  <span>Workflow: {alert.status}</span>
                  <StatusBadge status={alert.prediction_status} />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleRead(alert)}
                  title={alert.is_read ? 'Mark as unread' : 'Mark as read'}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  {alert.is_read ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  {alert.is_read ? 'Unread' : 'Mark Read'}
                </button>

                {alert.status === 'Open' && (
                  <button
                    type="button"
                    onClick={() => updateAlertStatus(alert, 'Acknowledged')}
                    className="rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Acknowledge
                  </button>
                )}

                {alert.status !== 'Resolved' && (
                  <button
                    type="button"
                    onClick={() => updateAlertStatus(alert, 'Resolved')}
                    className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                  >
                    Resolve
                  </button>
                )}

                <Link
                  to={`/transactions/${alert.transaction_id}`}
                  className="inline-flex items-center gap-1 rounded bg-[#0B1220] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800"
                >
                  Inspect
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
