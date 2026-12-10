import React, { useState, useEffect } from 'react';
import { ShieldCheck, CheckCircle2, XCircle, Eye, RotateCcw } from 'lucide-react';
import { ghgApi, GHG_STATUS_STYLES } from '../../services/ghgApi';
import { useAuth } from '../../context/AuthContext';

export default function GhgVerificationPage() {
  const { user, isAdmin, isAuditor } = useAuth();
  const canApprove = isAdmin || isAuditor;
  const actorId = String(user?.employeeId || user?._id || user?.id || '');

  const [records, setRecords] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [detail, setDetail] = useState(null);

  const loadRecords = async () => {
    setLoading(true);
    try {
      const res = await ghgApi.getActivities({
        approvalStatus: statusFilter !== 'ALL' ? statusFilter : undefined,
      });
      setRecords(res.data?.records || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecords();
  }, [statusFilter]);

  const handleAction = async (type, r) => {
    setMsg({ type: '', text: '' });
    try {
      if (type === 'review') {
        await ghgApi.reviewActivity(r._id, 'Moved to Under Review');
      } else if (type === 'approve') {
        const comments = window.prompt('Approval comments (optional):', 'Verified against supporting evidence.');
        if (comments === null) return;
        await ghgApi.approveActivity(r._id, comments);
      } else if (type === 'reject') {
        const reason = window.prompt('Enter rejection reason (required):');
        if (!reason || !reason.trim()) return;
        await ghgApi.rejectActivity(r._id, reason.trim(), '');
      } else if (type === 'resubmit') {
        const comments = window.prompt('Resubmission notes:', 'Corrected and resubmitted.');
        if (comments === null) return;
        await ghgApi.resubmitActivity(r._id, comments);
      }
      setMsg({ type: 'success', text: `Action '${type}' completed for ${r.recordNumber}.` });
      loadRecords();
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.message || 'Workflow action failed.' });
    }
  };

  const openDetail = async (id) => {
    try {
      const res = await ghgApi.getActivityById(id);
      setDetail(res.data);
    } catch (_) {}
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" /> Verification & Approval Workflow
          </h1>
          <p className="text-xs text-slate-500">
            Department User → Environmental Officer → Compliance Manager → Approved (self-approval blocked)
          </p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="Submitted">Submitted</option>
          <option value="Under Review">Under Review</option>
          <option value="Resubmitted">Resubmitted</option>
          <option value="Rejected">Rejected</option>
          <option value="Approved">Approved</option>
          <option value="Draft">Draft</option>
        </select>
      </div>

      {msg.text && (
        <div
          className={`p-3 rounded-lg border text-xs ${
            msg.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 border-b">
              <tr>
                <th className="p-3">Record</th>
                <th className="p-3">Unit / Dept</th>
                <th className="p-3">Activity</th>
                <th className="p-3">tCO2e</th>
                <th className="p-3">Submitted By</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Workflow Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={7} className="p-6 text-center text-slate-400">Loading queue...</td></tr>
              ) : records.length === 0 ? (
                <tr><td colSpan={7} className="p-6 text-center text-slate-400">No records match this filter.</td></tr>
              ) : (
                records.map((r) => {
                  const isOwn = r.submittedBy === actorId || r.createdBy === actorId;
                  const awaitingReview = ['Submitted', 'Under Review', 'Resubmitted'].includes(r.approvalStatus);
                  return (
                    <tr key={r._id}>
                      <td className="p-3 font-mono text-[11px]">{r.recordNumber}</td>
                      <td className="p-3">
                        <div className="font-medium">{r.department}</div>
                        <div className="text-[10px] text-slate-400">{r.unitId}</div>
                      </td>
                      <td className="p-3">
                        <div className="font-medium">{r.activityCategory}</div>
                        <div className="text-[10px] text-slate-500">
                          {r.quantity} {r.measurementUnit} ({r.reportingMonth}/{r.reportingYear})
                        </div>
                      </td>
                      <td className="p-3 font-bold text-emerald-700">
                        {Number(r.calculatedTCo2e || 0).toFixed(4)}
                      </td>
                      <td className="p-3 text-[11px]">{r.submittedByName || r.createdByName}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${GHG_STATUS_STYLES[r.approvalStatus] || ''}`}>
                          {r.approvalStatus}
                        </span>
                        {r.rejectionReason && (
                          <div className="text-[10px] text-rose-600 mt-0.5 max-w-[160px] truncate" title={r.rejectionReason}>
                            Reason: {r.rejectionReason}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-right space-x-2 whitespace-nowrap">
                        <button
                          onClick={() => openDetail(r._id)}
                          className="text-slate-600 hover:underline inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" /> Details
                        </button>
                        {canApprove && awaitingReview && !isOwn && (
                          <>
                            {r.approvalStatus !== 'Under Review' && (
                              <button
                                onClick={() => handleAction('review', r)}
                                className="text-amber-600 hover:underline font-semibold"
                              >
                                Review
                              </button>
                            )}
                            <button
                              onClick={() => handleAction('approve', r)}
                              className="text-emerald-600 hover:underline font-semibold inline-flex items-center gap-0.5"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                            </button>
                            <button
                              onClick={() => handleAction('reject', r)}
                              className="text-rose-600 hover:underline font-semibold inline-flex items-center gap-0.5"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Reject
                            </button>
                          </>
                        )}
                        {canApprove && awaitingReview && isOwn && (
                          <span className="text-[10px] text-slate-400 italic">Self-approval locked</span>
                        )}
                        {r.approvalStatus === 'Rejected' && (
                          <button
                            onClick={() => handleAction('resubmit', r)}
                            className="text-indigo-600 hover:underline font-semibold inline-flex items-center gap-0.5"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Resubmit
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {detail && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-2xl w-full p-5 space-y-4 max-h-[85vh] overflow-y-auto border">
            <div className="flex justify-between items-center border-b pb-2">
              <h3 className="text-sm font-bold">{detail.record.recordNumber} — Audit & Approval Trail</h3>
              <button onClick={() => setDetail(null)} className="text-xs text-slate-500 hover:text-slate-900">Close</button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div><strong>Scope:</strong> {detail.record.scope}</div>
              <div><strong>Category:</strong> {detail.record.activityCategory}</div>
              <div><strong>Quantity:</strong> {detail.record.quantity} {detail.record.measurementUnit}</div>
              <div><strong>Calculated:</strong> {detail.record.calculatedTCo2e} tCO2e</div>
              <div><strong>Factor:</strong> {detail.record.appliedFactorName} (v{detail.record.appliedFactorVersion})</div>
              <div><strong>Status:</strong> {detail.record.approvalStatus}</div>
            </div>
            <div>
              <h4 className="text-xs font-semibold mb-2">Approval History</h4>
              <div className="space-y-2">
                {(detail.approvals || []).map((a) => (
                  <div key={a.approvalId} className="p-2 rounded bg-slate-50 text-xs border">
                    <div className="flex justify-between font-semibold">
                      <span>{a.action} ({a.previousStatus} → {a.newStatus})</span>
                      <span>{new Date(a.actionTimestamp).toLocaleString()}</span>
                    </div>
                    <div className="text-slate-500">By: {a.actorName} ({a.actorRole})</div>
                    {a.comments && <div className="mt-0.5">Comments: {a.comments}</div>}
                    {a.rejectionReason && <div className="mt-0.5 text-rose-600">Rejection: {a.rejectionReason}</div>}
                  </div>
                ))}
                {!detail.approvals?.length && <p className="text-xs text-slate-400">No approval transitions yet.</p>}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
