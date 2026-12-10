import React, { useState, useEffect } from 'react';
import { Calculator, RefreshCw, Lock } from 'lucide-react';
import { ghgApi } from '../../services/ghgApi';
import { useAuth } from '../../context/AuthContext';

export default function GhgCalculationsPage() {
  const { isAdmin, isAuditor } = useAuth();
  const canRecalculate = isAdmin || isAuditor;
  const [calculations, setCalculations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');

  const loadCalcs = async () => {
    setLoading(true);
    try {
      const res = await ghgApi.getCalculations();
      setCalculations(res.data?.calculations || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCalcs();
  }, []);

  const handleRecalc = async (calc) => {
    const reason = window.prompt(
      `Enter recalculation reason for ${calc.recordNumber} (required for audit trail):`,
      'Updated factor / methodology verification'
    );
    if (!reason) return;
    try {
      await ghgApi.recalculateActivity(calc.activityRecordId, { reason });
      setMsg(`Recalculated ${calc.recordNumber} successfully.`);
      loadCalcs();
    } catch (err) {
      setMsg(err.response?.data?.message || 'Recalculation failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Calculator className="w-5 h-5 text-emerald-600" /> Emission Calculations
          </h1>
          <p className="text-xs text-slate-500">
            Transparent calculation ledger with unit conversion, factor version snapshots, and CO2e totals
          </p>
        </div>
        <button
          onClick={loadCalcs}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold bg-white"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {msg && (
        <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs">
          {msg}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 border-b">
              <tr>
                <th className="p-3">Record</th>
                <th className="p-3">Scope & Category</th>
                <th className="p-3">Original Qty</th>
                <th className="p-3">Converted Qty</th>
                <th className="p-3">Applied Factor</th>
                <th className="p-3">Formula</th>
                <th className="p-3">Result (tCO2e)</th>
                {canRecalculate && <th className="p-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={8} className="p-6 text-center text-slate-400">Loading calculations...</td></tr>
              ) : calculations.length === 0 ? (
                <tr><td colSpan={8} className="p-6 text-center text-slate-400">No calculations recorded yet.</td></tr>
              ) : (
                calculations.map((c) => (
                  <tr key={c.calculationId}>
                    <td className="p-3 font-mono text-[11px]">
                      <div className="flex items-center gap-1">
                        {c.isLocked && <Lock className="w-3 h-3 text-emerald-600" />}
                        {c.recordNumber}
                      </div>
                      <div className="text-[10px] text-slate-400">{c.unitId} / {c.department}</div>
                    </td>
                    <td className="p-3">
                      <div className="font-medium">{c.activityCategory}</div>
                      <div className="text-[10px] text-slate-400">{c.scope} ({c.scope2Method})</div>
                    </td>
                    <td className="p-3">{c.originalQuantity} {c.originalUnit}</td>
                    <td className="p-3">{c.convertedQuantity} {c.convertedUnit}</td>
                    <td className="p-3">
                      <div>{c.factorCode} (v{c.factorVersion})</div>
                      <div className="text-[10px] text-slate-400">{c.factorValue} {c.factorUnit}</div>
                    </td>
                    <td className="p-3 font-mono text-[10px] text-slate-600 max-w-xs truncate" title={c.formulaApplied}>
                      {c.formulaApplied}
                    </td>
                    <td className="p-3 font-bold text-emerald-700">
                      {Number(c.totalTCo2e).toFixed(4)} t
                      <div className="text-[10px] font-normal text-slate-400">
                        ({Number(c.totalKgCo2e).toFixed(2)} kg)
                      </div>
                    </td>
                    {canRecalculate && (
                      <td className="p-3 text-right">
                        <button
                          onClick={() => handleRecalc(c)}
                          className="text-indigo-600 hover:underline font-semibold"
                        >
                          Recalculate
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
