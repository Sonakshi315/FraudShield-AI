import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowDownUp, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { api } from '../services/api';
import type { TransactionListResponse } from '../types';
import { ActualClassBadge, RiskBadge, StatusBadge } from '../components/RiskBadge';
import { ErrorState, LoadingState } from '../components/LoadingState';
import { EmptyState } from '../components/EmptyState';

export function TransactionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [riskCategory, setRiskCategory] = useState(searchParams.get('risk_category') || 'All');
  const [predictionStatus, setPredictionStatus] = useState(searchParams.get('prediction_status') || 'All');
  const [actualClass, setActualClass] = useState(searchParams.get('actual_class') || 'All');
  const [dateFrom, setDateFrom] = useState(searchParams.get('date_from') || '');
  const [dateTo, setDateTo] = useState(searchParams.get('date_to') || '');
  const [sortBy, setSortBy] = useState<'timestamp' | 'amount' | 'predicted_probability' | 'risk_category'>('timestamp');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<TransactionListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchList = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listTransactions({
        search: search || undefined,
        risk_category: riskCategory !== 'All' ? riskCategory : undefined,
        prediction_status: predictionStatus !== 'All' ? predictionStatus : undefined,
        actual_class: actualClass !== 'All' ? actualClass : undefined,
        date_from: dateFrom ? new Date(dateFrom).toISOString() : undefined,
        date_to: dateTo ? new Date(`${dateTo}T23:59:59`).toISOString() : undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: 20,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load transactions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchList();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [search, riskCategory, predictionStatus, actualClass, dateFrom, dateTo, sortBy, sortOrder, page]);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) {
      setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(col);
      setSortOrder('desc');
    }
    setPage(1);
  };

  const resetFilters = () => {
    setSearch('');
    setRiskCategory('All');
    setPredictionStatus('All');
    setActualClass('All');
    setDateFrom('');
    setDateTo('');
    setPage(1);
    setSearchParams({});
  };

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="rounded-md border border-slate-200 bg-white p-3.5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search Transaction ID or reviewer notes..."
              className="w-full rounded-md border border-slate-300 pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by risk category"
              value={riskCategory}
              onChange={(e) => {
                setRiskCategory(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="All">All Risk Tiers</option>
              <option value="Critical">Critical Risk</option>
              <option value="High">High Risk</option>
              <option value="Medium">Medium Risk</option>
              <option value="Low">Low Risk</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by prediction status"
              value={predictionStatus}
              onChange={(e) => {
                setPredictionStatus(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="All">All Statuses</option>
              <option value="Flagged">Flagged</option>
              <option value="Under Review">Under Review</option>
              <option value="Cleared">Cleared</option>
              <option value="Confirmed Fraud">Confirmed Fraud</option>
              <option value="False Positive">False Positive</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by actual class"
              value={actualClass}
              onChange={(e) => {
                setActualClass(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="All">All Ground Truth</option>
              <option value="1">Fraud (Class 1)</option>
              <option value="0">Legitimate (Class 0)</option>
            </select>
          </div>

          <div className="md:col-span-2 flex items-center justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Reset Filters
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span>Date Range:</span>
            <input
              type="date"
              aria-label="Start date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="rounded border border-slate-300 px-2 py-1 text-xs"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              aria-label="End date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="rounded border border-slate-300 px-2 py-1 text-xs"
            />
          </div>
          {data && (
            <div className="text-xs text-slate-500 tabular-nums">
              Showing <span className="font-semibold text-slate-800">{data.items.length}</span> of{' '}
              <span className="font-semibold text-slate-800">{data.total.toLocaleString()}</span> transactions
            </div>
          )}
        </div>
      </div>

      {/* Table */}
      {loading && !data ? (
        <LoadingState label="Querying transaction ledger..." />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchList} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          title="No transactions match these filters"
          description="Try broadening your risk tier, date range, or search query."
          action={
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-md bg-[#0B1220] px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              Clear All Filters
            </button>
          }
        />
      ) : (
        <div className="rounded-md border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Transaction ID</th>
                  <th className="px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() => toggleSort('timestamp')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Timestamp (UTC)
                      <ArrowDownUp className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('amount')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Amount
                      <ArrowDownUp className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5">Actual Class</th>
                  <th className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('predicted_probability')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Pred. Prob
                      <ArrowDownUp className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() => toggleSort('risk_category')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Risk Category
                      <ArrowDownUp className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-2.5">Prediction Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((txn) => (
                  <tr
                    key={txn.id}
                    onClick={() => navigate(`/transactions/${txn.id}`)}
                    className="cursor-pointer hover:bg-slate-50/90 transition-colors"
                  >
                    <td className="px-4 py-2.5 font-mono font-medium text-blue-700">
                      {txn.transaction_code}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-600 tabular-nums">
                      {new Date(txn.timestamp).toISOString().replace('T', ' ').slice(0, 19)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                      ${txn.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-2.5">
                      <ActualClassBadge actualClass={txn.actual_class} />
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                      <span
                        className={
                          txn.predicted_probability >= 0.7
                            ? 'text-red-700'
                            : txn.predicted_probability >= 0.35
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }
                      >
                        {(txn.predicted_probability * 100).toFixed(2)}%
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <RiskBadge risk={txn.risk_category} />
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={txn.prediction_status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/60 px-4 py-2.5 text-xs text-slate-600">
            <span className="tabular-nums">
              Page <span className="font-semibold text-slate-900">{data.page}</span> of{' '}
              <span className="font-semibold text-slate-900">{data.total_pages}</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={data.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={data.page >= data.total_pages}
                onClick={() => setPage((p) => Math.min(data.total_pages, p + 1))}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
