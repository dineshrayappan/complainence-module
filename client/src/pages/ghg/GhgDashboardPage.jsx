import React, { useState, useEffect, useCallback } from 'react';
import {
  Leaf,
  Factory,
  Zap,
  Globe2,
  Clock,
  AlertTriangle,
  Target,
  RefreshCw,
  Filter,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { ghgApi, GHG_STATUS_STYLES } from '../../services/ghgApi';
import { useUnit } from '../../context/UnitContext';
import { departmentService } from '../../services/api';

const SCOPE_COLORS = {
  SCOPE_1: 'bg-rose-500',
  SCOPE_2: 'bg-amber-500',
  SCOPE_3: 'bg-indigo-500',
};

export default function GhgDashboardPage() {
  const { activeUnitId } = useUnit();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [departments, setDepartments] = useState([]);
  const [categories, setCategories] = useState([]);

  const [filters, setFilters] = useState({
    unitId: 'ALL',
    department: 'ALL',
    financialYear: 'ALL',
    reportingMonth: 'ALL',
    scope: 'ALL',
    activityCategory: 'ALL',
    approvalStatus: 'ALL',
  });

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashRes, deptRes, catRes] = await Promise.all([
        ghgApi.getDashboard(filters),
        departmentService.getDepartments().catch(() => ({ data: { departments: [] } })),
        ghgApi.getCategories().catch(() => ({ data: { categories: [] } })),
      ]);
      setData(dashRes.data);
      setDepartments(deptRes.data?.departments || []);
      setCategories(catRes.data?.categories || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load GHG dashboard.');
    } finally {
      setLoading(false);
    }
  }, [filters, activeUnitId]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const summary = data?.summary || {
    totalRecords: 0,
    approvedCount: 0,
    pendingCount: 0,
    rejectedCount: 0,
    totalApprovedTCo2e: 0,
    scope1TCo2e: 0,
    scope2TCo2e: 0,
    scope3TCo2e: 0,
    pendingTCo2e: 0,
    rejectedTCo2e: 0,
  };

  const maxMonthly = Math.max(
    1,
    ...(data?.monthlyTrend || []).map((m) => m.approvedTCo2e + m.pendingTCo2e)
  );
  const maxDept = Math.max(1, ...(data?.departmentBreakdown || []).map((d) => d.totalTCo2e));
  const maxCat = Math.max(1, ...(data?.categoryBreakdown || []).map((c) => c.totalTCo2e));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
              <Leaf className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                GHG & Environmental Dashboard
              </h1>
              <p className="text-xs text-slate-500">
                Verified Scope 1, 2 & 3 emissions (tCO2e) — calculated exclusively from approved database records
              </p>
            </div>
          </div>
        </div>
        <button
          onClick={loadDashboard}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 mb-3">
          <Filter className="w-3.5 h-3.5" />
          Dashboard Filters
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
          <select
            value={filters.unitId}
            onChange={(e) => setFilters({ ...filters, unitId: e.target.value })}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            <option value="ALL">All Units</option>
            <option value="UNIT-1">Unit 1</option>
            <option value="UNIT-2">Unit 2</option>
          </select>

          <select
            value={filters.department}
            onChange={(e) => setFilters({ ...filters, department: e.target.value })}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d._id || d.name} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            value={filters.financialYear}
            onChange={(e) => setFilters({ ...filters, financialYear: e.target.value })}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            <option value="ALL">All Financial Years</option>
            <option value="2024-25">FY 2024-25</option>
            <option value="2025-26">FY 2025-26</option>
            <option value="2026-27">FY 2026-27</option>
          </select>

          <select
            value={filters.reportingMonth}
            onChange={(e) => setFilters({ ...filters, reportingMonth: e.target.value })}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            <option value="ALL">All Months</option>
            {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map(
              (m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              )
            )}
          </select>

          <select
            value={filters.scope}
            onChange={(e) => setFilters({ ...filters, scope: e.target.value })}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            <option value="ALL">All Scopes</option>
            <option value="SCOPE_1">Scope 1 (Direct)</option>
            <option value="SCOPE_2">Scope 2 (Energy)</option>
            <option value="SCOPE_3">Scope 3 (Value Chain)</option>
          </select>

          <select
            value={filters.activityCategory}
            onChange={(e) => setFilters({ ...filters, activityCategory: e.target.value })}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
              <option key={c._id || c.code} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={filters.approvalStatus}
            onChange={(e) => setFilters({ ...filters, approvalStatus: e.target.value })}
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            <option value="ALL">All Statuses</option>
            <option value="Approved">Approved</option>
            <option value="Submitted">Submitted</option>
            <option value="Under Review">Under Review</option>
            <option value="Rejected">Rejected</option>
            <option value="Draft">Draft</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Verified Total GHG</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {summary.totalApprovedTCo2e.toFixed(2)}{' '}
            <span className="text-xs font-medium text-slate-500">tCO2e</span>
          </div>
          <div className="mt-1 text-[11px] text-emerald-600 font-medium">
            {summary.approvedCount} approved records
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Scope 1 (Direct)</span>
            <Factory className="w-4 h-4 text-rose-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {summary.scope1TCo2e.toFixed(2)}{' '}
            <span className="text-xs font-medium text-slate-500">tCO2e</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Fuels, DG, Boilers, Refrigerants</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Scope 2 (Energy)</span>
            <Zap className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {summary.scope2TCo2e.toFixed(2)}{' '}
            <span className="text-xs font-medium text-slate-500">tCO2e</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Electricity, Steam, Cooling</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Scope 3 (Value Chain)</span>
            <Globe2 className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {summary.scope3TCo2e.toFixed(2)}{' '}
            <span className="text-xs font-medium text-slate-500">tCO2e</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Fabrics, Freight, Waste, Water</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Pending / Rejected</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-600">
            {summary.pendingCount}{' '}
            <span className="text-xs font-medium text-slate-500">
              pending ({summary.pendingTCo2e.toFixed(2)} t)
            </span>
          </div>
          <div className="mt-1 text-[11px] text-rose-600 font-medium">
            {summary.rejectedCount} rejected ({summary.rejectedTCo2e.toFixed(2)} t)
          </div>
        </div>
      </div>

      {/* Empty State if no records exist */}
      {!loading && !data?.hasData ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-10 text-center">
          <Leaf className="w-10 h-10 text-emerald-500 mx-auto mb-3 opacity-80" />
          <h3 className="text-sm font-semibold text-slate-800 dark:text-white">
            No GHG Emission Records Found
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Dashboard metrics are calculated strictly from real database records. Start by entering
            activity data manually or importing an Excel sheet.
          </p>
        </div>
      ) : (
        <>
          {/* Charts Row 1: Scope Distribution & Monthly Trend */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Scope Distribution */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
                Scope-wise Emission Distribution (Approved)
              </h3>
              <div className="space-y-4">
                {(data?.scopeDistribution || []).map((s) => {
                  const pct =
                    summary.totalApprovedTCo2e > 0
                      ? ((s.totalTCo2e / summary.totalApprovedTCo2e) * 100).toFixed(1)
                      : 0;
                  return (
                    <div key={s.scope}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {s.label}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {s.totalTCo2e.toFixed(2)} tCO2e ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${SCOPE_COLORS[s.scope] || 'bg-slate-500'} rounded-full`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Monthly Emission Trend */}
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Monthly Emission Trend (tCO2e)
                </h3>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" /> Approved
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-amber-400 inline-block" /> Pending
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-12 gap-2 items-end h-44 pt-4">
                {(data?.monthlyTrend || []).map((m) => {
                  const appH = Math.round((m.approvedTCo2e / maxMonthly) * 100);
                  const penH = Math.round((m.pendingTCo2e / maxMonthly) * 100);
                  return (
                    <div key={m.month} className="flex flex-col items-center h-full justify-end">
                      <div className="w-full flex flex-col justify-end h-32 gap-0.5">
                        {penH > 0 && (
                          <div
                            title={`Pending: ${m.pendingTCo2e} tCO2e`}
                            className="w-full bg-amber-400 rounded-t-sm"
                            style={{ height: `${Math.max(4, penH)}%` }}
                          />
                        )}
                        {appH > 0 && (
                          <div
                            title={`Approved: ${m.approvedTCo2e} tCO2e`}
                            className="w-full bg-emerald-500 rounded-t-sm"
                            style={{ height: `${Math.max(4, appH)}%` }}
                          />
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500 mt-1.5">{m.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Charts Row 2: Department Comparison, Category Contribution, Unit Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                Department-wise Emissions
              </h3>
              {data?.departmentBreakdown?.length ? (
                <div className="space-y-3">
                  {data.departmentBreakdown.map((d) => (
                    <div key={d.department}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-700 dark:text-slate-300">{d.department}</span>
                        <span className="font-semibold">{d.totalTCo2e.toFixed(2)} tCO2e</span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full">
                        <div
                          className="h-full bg-indigo-600 rounded-full"
                          style={{ width: `${(d.totalTCo2e / maxDept) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No approved department emissions yet.</p>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                Top Emission Sources (Category)
              </h3>
              {data?.categoryBreakdown?.length ? (
                <div className="space-y-3">
                  {data.categoryBreakdown.slice(0, 6).map((c) => (
                    <div key={`${c.scope}-${c.category}`}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-700 dark:text-slate-300 truncate pr-2">
                          {c.category}
                        </span>
                        <span className="font-semibold shrink-0">{c.totalTCo2e.toFixed(2)} tCO2e</span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full">
                        <div
                          className="h-full bg-emerald-600 rounded-full"
                          style={{ width: `${(c.totalTCo2e / maxCat) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No approved category emissions yet.</p>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                Unit-wise & Reduction Targets
              </h3>
              <div className="space-y-2 mb-4">
                {(data?.unitBreakdown || []).map((u) => (
                  <div
                    key={u.unitId}
                    className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <span className="font-medium">{u.unitName || u.unitId}</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {u.totalTCo2e.toFixed(2)} tCO2e ({u.count})
                    </span>
                  </div>
                ))}
              </div>
              <h4 className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2 flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-emerald-600" /> Target Progress
              </h4>
              {data?.targetProgress?.length ? (
                <div className="space-y-2.5">
                  {data.targetProgress.slice(0, 3).map((t) => (
                    <div key={t.targetCode} className="text-xs">
                      <div className="flex justify-between mb-1">
                        <span className="font-medium truncate pr-2">{t.targetName}</span>
                        <span className="font-semibold text-emerald-600">
                          {t.achievementPercentage}%
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full">
                        <div
                          className="h-full bg-emerald-500 rounded-full"
                          style={{ width: `${Math.min(100, t.achievementPercentage)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No active reduction targets configured.</p>
              )}
            </div>
          </div>

          {/* Pending, Rejected & Missing Monthly Submissions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                Pending & Rejected Records (Excluded from Verified Totals)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2 pr-2">Record</th>
                      <th className="py-2 pr-2">Department</th>
                      <th className="py-2 pr-2">Category</th>
                      <th className="py-2 pr-2">tCO2e</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {[...(data?.pendingRecords || []), ...(data?.rejectedRecords || [])]
                      .slice(0, 8)
                      .map((r) => (
                        <tr key={r._id}>
                          <td className="py-2 pr-2 font-mono text-[11px]">{r.recordNumber}</td>
                          <td className="py-2 pr-2">{r.department}</td>
                          <td className="py-2 pr-2">{r.activityCategory}</td>
                          <td className="py-2 pr-2 font-medium">{Number(r.calculatedTCo2e || 0).toFixed(3)}</td>
                          <td className="py-2">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                GHG_STATUS_STYLES[r.approvalStatus] || 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {r.approvalStatus}
                            </span>
                          </td>
                        </tr>
                      ))}
                    {!(data?.pendingRecords?.length || data?.rejectedRecords?.length) && (
                      <tr>
                        <td colSpan={5} className="py-4 text-center text-slate-400">
                          No pending or rejected records.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                <XCircle className="w-4 h-4 text-rose-500" />
                Missing Monthly Submissions ({data?.missingMonthlySubmissions?.length || 0})
              </h3>
              {data?.missingMonthlySubmissions?.length ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto">
                  {data.missingMonthlySubmissions.map((m, idx) => (
                    <div
                      key={`${m.department}-${idx}`}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900/40 text-xs"
                    >
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {m.department}
                      </span>
                      <span className="text-[11px] text-rose-600 font-semibold">
                        {m.reportingMonth}/{m.reportingYear}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-emerald-600">
                  All active departments have submitted data for the selected period.
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
