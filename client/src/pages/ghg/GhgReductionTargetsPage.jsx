import React, { useState, useEffect } from 'react';
import { Target, Plus, Trash2 } from 'lucide-react';
import { ghgApi } from '../../services/ghgApi';
import { useAuth } from '../../context/AuthContext';
import { departmentService } from '../../services/api';

export default function GhgReductionTargetsPage() {
  const { isAdmin, isAuditor } = useAuth();
  const canManage = isAdmin || isAuditor;
  const [targets, setTargets] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState({
    targetName: '',
    targetLevel: 'FACTORY',
    unitId: 'ALL',
    department: 'ALL',
    scope: 'ALL',
    metricType: 'ABSOLUTE',
    intensityDenominatorUnit: 'garment produced',
    baselineYear: 2024,
    baselineEmissions: '',
    targetYear: 2026,
    targetReductionPercentage: 15,
    remarks: '',
  });

  const load = async () => {
    setLoading(true);
    try {
      const [tRes, dRes] = await Promise.all([
        ghgApi.getTargets(),
        departmentService.getDepartments().catch(() => ({ data: { departments: [] } })),
      ]);
      setTargets(tRes.data?.targets || []);
      setDepartments(dRes.data?.departments || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    await ghgApi.createTarget(form);
    setShowAdd(false);
    load();
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Archive this reduction target?')) return;
    await ghgApi.deleteTarget(id);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Target className="w-5 h-5 text-emerald-600" /> GHG Reduction Targets
          </h1>
          <p className="text-xs text-slate-500">
            Track absolute (tCO2e) & intensity reduction progress calculated from verified approved records
          </p>
        </div>
        {canManage && (
          <button
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
          >
            <Plus className="w-3.5 h-3.5" /> New Reduction Target
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {loading ? (
          <div className="col-span-2 p-8 text-center text-xs text-slate-400">Loading targets...</div>
        ) : targets.length === 0 ? (
          <div className="col-span-2 bg-white border border-dashed rounded-xl p-8 text-center text-xs text-slate-400">
            No reduction targets configured yet.
          </div>
        ) : (
          targets.map((t) => (
            <div key={t._id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    {t.targetCode} • {t.targetLevel} • {t.metricType}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-1">{t.targetName}</h3>
                </div>
                {canManage && (
                  <button onClick={() => handleDelete(t._id)} className="text-rose-500 hover:text-rose-700">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 dark:bg-slate-800 p-3 rounded-lg">
                <div>
                  <div className="text-[10px] text-slate-500">Baseline ({t.baselineYear})</div>
                  <div className="font-bold">{t.baselineEmissions}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Target ({t.targetYear}, -{t.targetReductionPercentage}%)</div>
                  <div className="font-bold text-emerald-700">{t.targetEmissions}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Actual ({t.targetYear})</div>
                  <div className="font-bold text-indigo-700">{t.actualEmissions}</div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-500">Achievement Progress ({t.approvedRecordCount} approved records)</span>
                  <span className="font-bold text-emerald-600">{t.achievementPercentage}%</span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full"
                    style={{ width: `${Math.min(100, t.achievementPercentage)}%` }}
                  />
                </div>
              </div>
              {t.remarks && <p className="text-[11px] text-slate-500">{t.remarks}</p>}
            </div>
          ))
        )}
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-xl max-w-md w-full p-5 space-y-3 border text-xs">
            <h3 className="text-sm font-bold">Create GHG Reduction Target</h3>
            <input
              type="text"
              required
              placeholder="Target Name (e.g. FY26 Scope 2 15% Reduction)"
              value={form.targetName}
              onChange={(e) => setForm({ ...form, targetName: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={form.targetLevel}
                onChange={(e) => setForm({ ...form, targetLevel: e.target.value })}
                className="px-3 py-2 rounded-lg border"
              >
                <option value="FACTORY">Factory Level</option>
                <option value="UNIT">Unit Level</option>
                <option value="DEPARTMENT">Department Level</option>
                <option value="SCOPE">Scope Level</option>
              </select>
              <select
                value={form.metricType}
                onChange={(e) => setForm({ ...form, metricType: e.target.value })}
                className="px-3 py-2 rounded-lg border"
              >
                <option value="ABSOLUTE">Absolute (tCO2e)</option>
                <option value="INTENSITY">Intensity (kg CO2e/unit)</option>
              </select>
              <select
                value={form.unitId}
                onChange={(e) => setForm({ ...form, unitId: e.target.value })}
                className="px-3 py-2 rounded-lg border"
              >
                <option value="ALL">All Units</option>
                <option value="UNIT-1">Unit 1</option>
                <option value="UNIT-2">Unit 2</option>
              </select>
              <select
                value={form.scope}
                onChange={(e) => setForm({ ...form, scope: e.target.value })}
                className="px-3 py-2 rounded-lg border"
              >
                <option value="ALL">All Scopes</option>
                <option value="SCOPE_1">Scope 1</option>
                <option value="SCOPE_2">Scope 2</option>
                <option value="SCOPE_3">Scope 3</option>
              </select>
              {form.targetLevel === 'DEPARTMENT' && (
                <select
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  className="col-span-2 px-3 py-2 rounded-lg border"
                >
                  <option value="ALL">All Departments</option>
                  {departments.map((d) => (
                    <option key={d._id || d.name} value={d.name}>{d.name}</option>
                  ))}
                </select>
              )}
              <input
                type="number"
                required
                placeholder="Baseline Year"
                value={form.baselineYear}
                onChange={(e) => setForm({ ...form, baselineYear: Number(e.target.value) })}
                className="px-3 py-2 rounded-lg border"
              />
              <input
                type="number"
                step="any"
                required
                placeholder="Baseline Emissions"
                value={form.baselineEmissions}
                onChange={(e) => setForm({ ...form, baselineEmissions: e.target.value })}
                className="px-3 py-2 rounded-lg border"
              />
              <input
                type="number"
                required
                placeholder="Target Year"
                value={form.targetYear}
                onChange={(e) => setForm({ ...form, targetYear: Number(e.target.value) })}
                className="px-3 py-2 rounded-lg border"
              />
              <input
                type="number"
                step="any"
                required
                placeholder="Reduction %"
                value={form.targetReductionPercentage}
                onChange={(e) => setForm({ ...form, targetReductionPercentage: e.target.value })}
                className="px-3 py-2 rounded-lg border"
              />
            </div>
            <input
              type="text"
              placeholder="Remarks / Boundary Notes"
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAdd(false)} className="px-3 py-1.5 rounded-lg border">Cancel</button>
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold">Save Target</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
