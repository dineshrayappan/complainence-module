import React, { useState, useEffect } from 'react';
import { History, Lock } from 'lucide-react';
import { ghgApi } from '../../services/ghgApi';

export default function GhgAuditHistoryPage() {
  const [logs, setLogs] = useState([]);
  const [entityType, setEntityType] = useState('ALL');
  const [loading, setLoading] = useState(true);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const res = await ghgApi.getAuditLogs({ entityType });
      setLogs(res.data?.logs || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, [entityType]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <History className="w-5 h-5 text-emerald-600" /> GHG Audit History
          </h1>
          <p className="text-xs text-slate-500 flex items-center gap-1">
            <Lock className="w-3 h-3" /> Immutable audit trail of all GHG creations, edits, imports, approvals, factors & targets
          </p>
        </div>
        <select
          value={entityType}
          onChange={(e) => setEntityType(e.target.value)}
          className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
        >
          <option value="ALL">All Entity Types</option>
          <option value="ACTIVITY_RECORD">Activity Records</option>
          <option value="APPROVAL">Approvals & Rejections</option>
          <option value="IMPORT_BATCH">Excel Imports</option>
          <option value="EMISSION_FACTOR">Emission Factors</option>
          <option value="CALCULATION">Calculations</option>
          <option value="REDUCTION_TARGET">Reduction Targets</option>
          <option value="CATEGORY">Categories</option>
          <option value="ATTACHMENT">Attachments</option>
        </select>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 border-b">
              <tr>
                <th className="p-3">Timestamp</th>
                <th className="p-3">User & Role</th>
                <th className="p-3">Unit</th>
                <th className="p-3">Action</th>
                <th className="p-3">Entity</th>
                <th className="p-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={6} className="p-6 text-center text-slate-400">Loading audit logs...</td></tr>
              ) : logs.length === 0 ? (
                <tr><td colSpan={6} className="p-6 text-center text-slate-400">No GHG audit logs recorded yet.</td></tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.logId}>
                    <td className="p-3 whitespace-nowrap text-[11px] text-slate-500">
                      {new Date(l.createdAt).toLocaleString()}
                    </td>
                    <td className="p-3">
                      <div className="font-semibold">{l.userName}</div>
                      <div className="text-[10px] text-slate-400">{l.userId} ({l.userRole})</div>
                    </td>
                    <td className="p-3 font-mono text-[11px]">{l.unitId}</td>
                    <td className="p-3 font-semibold text-indigo-700">{l.action}</td>
                    <td className="p-3">
                      <div>{l.entityType}</div>
                      <div className="text-[10px] font-mono text-slate-400">{l.entityLabel}</div>
                    </td>
                    <td className="p-3 text-slate-700 dark:text-slate-300">{l.details}</td>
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
