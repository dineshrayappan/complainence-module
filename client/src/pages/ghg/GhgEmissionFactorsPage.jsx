import React, { useState, useEffect } from 'react';
import { Database, Plus, CheckCircle2, GitBranch, Ban, Search } from 'lucide-react';
import { ghgApi } from '../../services/ghgApi';
import { useAuth } from '../../context/AuthContext';

export default function GhgEmissionFactorsPage() {
  const { isAdmin } = useAuth();
  const [factors, setFactors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [versionTarget, setVersionTarget] = useState(null);
  const [msg, setMsg] = useState('');

  const [form, setForm] = useState({
    factorCode: '',
    factorName: '',
    scope: 'SCOPE_2',
    category: 'Purchased Electricity',
    activityUnit: 'kWh',
    factorValue: '',
    factorUnit: 'kg CO2e/kWh',
    calculationMethod: 'LOCATION_BASED',
    gwpStandard: 'IPCC AR6',
    geographicApplicability: 'India',
    sourceName: 'Central Electricity Authority (CEA)',
    sourceReference: '',
    publicationYear: 2024,
    effectiveFrom: '2024-01-01',
  });

  const loadFactors = async () => {
    setLoading(true);
    try {
      const res = await ghgApi.getFactors({
        search: search || undefined,
        scope: scopeFilter || undefined,
      });
      setFactors(res.data?.factors || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFactors();
  }, [search, scopeFilter]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      if (versionTarget) {
        await ghgApi.createFactorVersion(versionTarget._id, {
          factorName: form.factorName,
          factorValue: Number(form.factorValue),
          sourceReference: form.sourceReference,
          publicationYear: Number(form.publicationYear),
          effectiveFrom: form.effectiveFrom,
        });
        setMsg(`Created new version for ${versionTarget.factorCode}. Historical version preserved.`);
      } else {
        await ghgApi.createFactor(form);
        setMsg('Created new Emission Factor (Pending Review).');
      }
      setShowAdd(false);
      setVersionTarget(null);
      loadFactors();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Error saving factor.');
    }
  };

  const handleApprove = async (id) => {
    await ghgApi.approveFactor(id, 'Approved by Administrator');
    loadFactors();
  };

  const handleDeactivate = async (id) => {
    if (!window.confirm('Deactivate this emission factor? Historical calculations will remain intact.')) return;
    await ghgApi.deactivateFactor(id);
    loadFactors();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Database className="w-5 h-5 text-emerald-600" /> Emission Factor Master
          </h1>
          <p className="text-xs text-slate-500">
            Versioned authoritative factors (CEA India Grid, IPCC AR6, DEFRA) — historical factors are never overwritten
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={() => {
              setVersionTarget(null);
              setShowAdd(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
          >
            <Plus className="w-3.5 h-3.5" /> Add Emission Factor
          </button>
        )}
      </div>

      {msg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
          {msg}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search factor name, code, source..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
          />
        </div>
        <select
          value={scopeFilter}
          onChange={(e) => setScopeFilter(e.target.value)}
          className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
        >
          <option value="">All Scopes</option>
          <option value="SCOPE_1">Scope 1</option>
          <option value="SCOPE_2">Scope 2</option>
          <option value="SCOPE_3">Scope 3</option>
        </select>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 border-b">
              <tr>
                <th className="p-3">Code & Ver</th>
                <th className="p-3">Factor Name</th>
                <th className="p-3">Scope / Category</th>
                <th className="p-3">Value</th>
                <th className="p-3">Source & Region</th>
                <th className="p-3">Status</th>
                {isAdmin && <th className="p-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={7} className="p-6 text-center text-slate-400">Loading factors...</td></tr>
              ) : (
                factors.map((f) => (
                  <tr key={f._id}>
                    <td className="p-3 font-mono text-[11px]">
                      <div>{f.factorCode}</div>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                        v{f.version}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{f.factorName}</div>
                      <div className="text-[10px] text-slate-400">
                        {f.calculationMethod} | {f.gasCoverage}
                      </div>
                    </td>
                    <td className="p-3">
                      <div>{f.scope}</div>
                      <div className="text-[11px] text-slate-500">{f.category}</div>
                    </td>
                    <td className="p-3 font-bold text-emerald-700">
                      {f.factorValue} <span className="font-normal text-slate-500">{f.factorUnit}</span>
                    </td>
                    <td className="p-3">
                      <div>{f.sourceName} ({f.publicationYear})</div>
                      <div className="text-[10px] text-slate-400">{f.geographicApplicability}</div>
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          f.approvalStatus === 'Approved'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : f.approvalStatus === 'Deactivated'
                              ? 'bg-slate-100 text-slate-500 border-slate-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {f.approvalStatus}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="p-3 text-right space-x-2 whitespace-nowrap">
                        {f.approvalStatus !== 'Approved' && f.isActive && (
                          <button
                            onClick={() => handleApprove(f._id)}
                            title="Approve Factor"
                            className="text-emerald-600 hover:underline font-semibold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setVersionTarget(f);
                            setForm({
                              ...form,
                              factorCode: f.factorCode,
                              factorName: f.factorName,
                              scope: f.scope,
                              category: f.category,
                              activityUnit: f.activityUnit,
                              factorValue: f.factorValue,
                              factorUnit: f.factorUnit,
                              sourceName: f.sourceName,
                              sourceReference: f.sourceReference || '',
                              publicationYear: f.publicationYear,
                            });
                            setShowAdd(true);
                          }}
                          className="text-indigo-600 hover:underline inline-flex items-center gap-1"
                        >
                          <GitBranch className="w-3.5 h-3.5" /> New Ver
                        </button>
                        {f.isActive && (
                          <button
                            onClick={() => handleDeactivate(f._id)}
                            className="text-rose-600 hover:underline inline-flex items-center gap-1"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white dark:bg-slate-900 rounded-xl max-w-lg w-full p-5 space-y-3 border border-slate-200 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-sm font-bold">
              {versionTarget
                ? `Create New Version for ${versionTarget.factorCode} (v${versionTarget.version + 1})`
                : 'Add New Emission Factor'}
            </h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <input
                type="text"
                required
                placeholder="Factor Name"
                value={form.factorName}
                onChange={(e) => setForm({ ...form, factorName: e.target.value })}
                className="col-span-2 px-3 py-2 rounded-lg border"
              />
              {!versionTarget && (
                <>
                  <select
                    value={form.scope}
                    onChange={(e) => setForm({ ...form, scope: e.target.value })}
                    className="px-3 py-2 rounded-lg border"
                  >
                    <option value="SCOPE_1">Scope 1</option>
                    <option value="SCOPE_2">Scope 2</option>
                    <option value="SCOPE_3">Scope 3</option>
                  </select>
                  <input
                    type="text"
                    required
                    placeholder="Category"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="px-3 py-2 rounded-lg border"
                  />
                </>
              )}
              <input
                type="number"
                step="any"
                required
                placeholder="Factor Value (e.g. 0.727)"
                value={form.factorValue}
                onChange={(e) => setForm({ ...form, factorValue: e.target.value })}
                className="px-3 py-2 rounded-lg border"
              />
              <input
                type="text"
                required
                placeholder="Activity Unit (e.g. kWh)"
                value={form.activityUnit}
                onChange={(e) => setForm({ ...form, activityUnit: e.target.value })}
                className="px-3 py-2 rounded-lg border"
              />
              <input
                type="text"
                required
                placeholder="Source Name (e.g. CEA)"
                value={form.sourceName}
                onChange={(e) => setForm({ ...form, sourceName: e.target.value })}
                className="px-3 py-2 rounded-lg border"
              />
              <input
                type="number"
                required
                placeholder="Publication Year"
                value={form.publicationYear}
                onChange={(e) => setForm({ ...form, publicationYear: e.target.value })}
                className="px-3 py-2 rounded-lg border"
              />
              <input
                type="date"
                required
                value={form.effectiveFrom}
                onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })}
                className="px-3 py-2 rounded-lg border"
              />
              <input
                type="text"
                placeholder="Geographic Region"
                value={form.geographicApplicability}
                onChange={(e) => setForm({ ...form, geographicApplicability: e.target.value })}
                className="px-3 py-2 rounded-lg border"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAdd(false)} className="px-3 py-1.5 text-xs rounded-lg border">
                Cancel
              </button>
              <button type="submit" className="px-3 py-1.5 text-xs rounded-lg bg-emerald-600 text-white font-semibold">
                Save Factor
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
