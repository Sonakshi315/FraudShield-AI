import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ShapExplanation } from '../types';

export function ShapWaterfall({ explanation }: { explanation: ShapExplanation }) {
  const topContributions = explanation.all_contributions.slice(0, 12).map((c) => ({
    feature: c.feature,
    shap_value: Number(c.shap_value.toFixed(4)),
    feature_value: c.feature_value,
    magnitude_pct: c.magnitude_pct,
    direction: c.direction,
  }));

  return (
    <div className="space-y-4">
      <div className="rounded-md border border-slate-200 bg-slate-50/80 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Analyst Plain-Language Interpretation
          </span>
          <span className="font-mono text-[11px] text-slate-500">
            Base Log-Odds: {explanation.base_value.toFixed(4)} | Model: {explanation.model_name}
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-800">{explanation.summary_text}</p>
      </div>

      <div className="rounded-md border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h4 className="text-xs font-semibold text-slate-900">
              Top Feature Contributions (SHAP Log-Odds Impact)
            </h4>
            <p className="text-[11px] text-slate-500">
              Positive bars push score toward fraud anomaly; negative bars pull score toward legitimate baseline.
            </p>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-red-600" /> Increases Risk
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" /> Reduces Risk
            </span>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={topContributions}
              layout="vertical"
              margin={{ top: 4, right: 24, left: 16, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
              <XAxis
                type="number"
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="feature"
                width={58}
                tick={{ fontSize: 11, fill: '#0F172A', fontFamily: 'JetBrains Mono, monospace' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: '#F1F5F9' }}
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #E2E8F0',
                  borderRadius: '6px',
                  fontSize: '12px',
                }}
                formatter={(value: number, _name: string, item: { payload?: { feature_value?: number } }) => [
                  `${value >= 0 ? '+' : ''}${value.toFixed(4)} SHAP (val: ${item?.payload?.feature_value})`,
                  'Contribution',
                ]}
              />
              <ReferenceLine x={0} stroke="#64748B" strokeWidth={1} />
              <Bar dataKey="shap_value" radius={[2, 2, 2, 2]} barSize={16}>
                {topContributions.map((entry, idx) => (
                  <Cell
                    key={`cell-${idx}`}
                    fill={entry.shap_value >= 0 ? '#DC2626' : '#059669'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-md border border-slate-200 bg-white p-4">
          <h4 className="text-xs font-semibold text-red-700 uppercase tracking-wide">
            Risk-Elevating Drivers (+)
          </h4>
          {explanation.top_positive_drivers.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">No significant upward risk drivers detected.</p>
          ) : (
            <ul className="mt-2.5 divide-y divide-slate-100">
              {explanation.top_positive_drivers.map((d) => (
                <li key={d.feature} className="py-2 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-slate-900">
                      {d.feature}{' '}
                      <span className="font-normal text-slate-500">
                        ({d.feature === 'Amount' ? `$${d.feature_value.toFixed(2)}` : d.feature_value.toFixed(3)})
                      </span>
                    </span>
                    <span className="font-mono font-medium text-red-600 tabular-nums">
                      +{d.shap_value.toFixed(4)} ({d.magnitude_pct.toFixed(1)}%)
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600">{d.analyst_note}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-md border border-slate-200 bg-white p-4">
          <h4 className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">
            Protective / Mitigating Factors (-)
          </h4>
          {explanation.top_negative_drivers.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">No mitigating baseline drivers detected.</p>
          ) : (
            <ul className="mt-2.5 divide-y divide-slate-100">
              {explanation.top_negative_drivers.map((d) => (
                <li key={d.feature} className="py-2 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-slate-900">
                      {d.feature}{' '}
                      <span className="font-normal text-slate-500">
                        ({d.feature === 'Amount' ? `$${d.feature_value.toFixed(2)}` : d.feature_value.toFixed(3)})
                      </span>
                    </span>
                    <span className="font-mono font-medium text-emerald-700 tabular-nums">
                      {d.shap_value.toFixed(4)} ({d.magnitude_pct.toFixed(1)}%)
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600">{d.analyst_note}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
