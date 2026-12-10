import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Plus,
  Calendar,
  CheckCircle2,
  Clock,
  AlertCircle,
  Eye,
  Edit2,
  Trash2,
  Download,
  Search,
  ListTodo,
  FileBarChart2,
} from 'lucide-react';
import {
  committeeApi,
  MEETING_STATUS_STYLES,
  ACTION_STATUS_STYLES,
  generateIndividualMeetingPdf,
  generateSummaryReportPdf,
} from '../../services/committeeApi';
import { departmentService } from '../../services/api';
import { useCompany } from '../../context/CompanyContext';
import { useUnit } from '../../context/UnitContext';
import CommitteeMeetingFormModal from './CommitteeMeetingFormModal';
import CommitteeMeetingDetailModal from './CommitteeMeetingDetailModal';

export default function CommitteeMeetingsPage() {
  const { companyName } = useCompany();
  const { activeUnitId } = useUnit();
  const [activeTab, setActiveTab] = useState('meetings'); // meetings | followups | reports

  const [dashboard, setDashboard] = useState({
    totalMeetings: 0,
    meetingsThisMonth: 0,
    upcomingMeetings: 0,
    completedMeetings: 0,
    pendingActionItems: 0,
  });
  const [meetings, setMeetings] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
    committeeName: '',
    status: 'ALL',
    department: 'ALL',
    search: '',
  });

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState(null);
  const [detailData, setDetailData] = useState(null);

  // Follow-up Tracking State
  const [actions, setActions] = useState([]);
  const [actionSummary, setActionSummary] = useState({ total: 0, open: 0, inProgress: 0, completed: 0, overdue: 0 });
  const [actionFilters, setActionFilters] = useState({
    committeeName: '',
    department: 'ALL',
    assignedPerson: '',
    actionStatus: 'ALL',
    targetDate: '',
  });

  // Reports State
  const [reportType, setReportType] = useState('monthly');
  const [reportRows, setReportRows] = useState([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, mtgRes, deptRes] = await Promise.all([
        committeeApi.getDashboard(),
        committeeApi.getMeetings(filters),
        departmentService.getDepartments().catch(() => ({ data: { departments: [] } })),
      ]);
      setDashboard(dashRes.data?.summary || {});
      setMeetings(mtgRes.data?.meetings || []);
      setDepartments(deptRes.data?.departments || []);
    } finally {
      setLoading(false);
    }
  }, [filters, activeUnitId]);

  const loadActions = useCallback(async () => {
    try {
      const res = await committeeApi.getActions(actionFilters);
      setActions(res.data?.actions || []);
      setActionSummary(res.data?.summary || {});
    } catch (_) {}
  }, [actionFilters, activeUnitId]);

  const loadReport = useCallback(async () => {
    try {
      const res = await committeeApi.getReport(reportType);
      setReportRows(res.data?.rows || []);
    } catch (_) {}
  }, [reportType, activeUnitId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (activeTab === 'followups') loadActions();
  }, [activeTab, loadActions]);

  useEffect(() => {
    if (activeTab === 'reports') loadReport();
  }, [activeTab, loadReport]);

  const openView = async (id) => {
    const res = await committeeApi.getMeetingById(id);
    setDetailData({ meeting: res.data.meeting, actions: res.data.actions });
  };

  const openEdit = async (id) => {
    const res = await committeeApi.getMeetingById(id);
    setEditingMeeting(res.data.meeting);
    setFormOpen(true);
  };

  const handleDownloadPdf = async (id) => {
    const res = await committeeApi.getMeetingById(id);
    generateIndividualMeetingPdf(res.data.meeting, res.data.actions, companyName || 'Compliance Organization');
  };

  const handleDelete = async (id, title) => {
    if (!window.confirm(`Archive committee meeting '${title}'?`)) return;
    await committeeApi.deleteMeeting(id);
    loadAll();
  };

  const handleUpdateAction = async (actionId, newStatus) => {
    const remarks = window.prompt(`Completion / status remarks for ${newStatus}:`, '');
    if (remarks === null) return;
    const fd = new FormData();
    fd.append('actionStatus', newStatus);
    fd.append('completionRemarks', remarks);
    await committeeApi.updateActionStatus(actionId, fd);
    loadActions();
    loadAll();
  };

  const handleProofUpload = async (actionId, file) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('actionStatus', 'Completed');
    fd.append('file', file);
    await committeeApi.updateActionStatus(actionId, fd);
    loadActions();
    loadAll();
  };

  const exportTabReportPdf = () => {
    if (reportType === 'monthly') {
      generateSummaryReportPdf(
        'Monthly Committee Meeting Report',
        ['Meeting ID', 'Committee', 'Title', 'Date', 'Location', 'Coordinator', 'Participants', 'Status'],
        reportRows.map((r) => [
          r.meetingId,
          r.committeeName,
          r.meetingTitle,
          new Date(r.meetingDate).toLocaleDateString(),
          r.location,
          r.coordinatorName,
          r.participants?.length || 0,
          r.status,
        ]),
        companyName
      );
    } else if (reportType === 'committee-wise') {
      generateSummaryReportPdf(
        'Committee-wise Meeting Report',
        ['Committee Name', 'Total Meetings', 'Completed', 'Scheduled', 'Cancelled', 'Total Participants'],
        reportRows.map((r) => [
          r.committeeName,
          r.totalMeetings,
          r.completed,
          r.scheduled,
          r.cancelled,
          r.totalParticipants,
        ]),
        companyName
      );
    } else {
      generateSummaryReportPdf(
        'Pending Committee Action Items Report',
        ['Action ID', 'Committee', 'Description', 'Assigned To', 'Dept', 'Target Date', 'Priority', 'Status'],
        reportRows.map((r) => [
          r.actionId,
          r.committeeName,
          r.actionDescription,
          r.assignedPerson,
          r.assignedDepartment,
          new Date(r.targetCompletionDate).toLocaleDateString(),
          r.priority,
          r.effectiveStatus || r.actionStatus,
        ]),
        companyName
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-600" /> Committee Meetings
          </h1>
          <p className="text-xs text-slate-500">
            Schedule committee meetings, capture photographs, attendance, decisions, action items & PDF minutes
          </p>
        </div>
        <button
          onClick={() => {
            setEditingMeeting(null);
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 shadow-sm"
        >
          <Plus className="w-4 h-4" /> Schedule / Add Meeting
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800">
        {[
          { id: 'meetings', label: 'Dashboard & Meetings', icon: Calendar },
          { id: 'followups', label: 'Follow-up Tracking', icon: ListTodo },
          { id: 'reports', label: 'Reports & Downloads', icon: FileBarChart2 },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
                active
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: DASHBOARD & MEETINGS */}
      {activeTab === 'meetings' && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            <div className="bg-white dark:bg-slate-900 border rounded-xl p-4">
              <div className="text-xs text-slate-500">Total Meetings</div>
              <div className="text-2xl font-bold mt-1">{dashboard.totalMeetings || 0}</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border rounded-xl p-4">
              <div className="text-xs text-slate-500">Meetings This Month</div>
              <div className="text-2xl font-bold text-indigo-600 mt-1">{dashboard.meetingsThisMonth || 0}</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border rounded-xl p-4">
              <div className="text-xs text-slate-500">Upcoming Meetings</div>
              <div className="text-2xl font-bold text-blue-600 mt-1">{dashboard.upcomingMeetings || 0}</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border rounded-xl p-4">
              <div className="text-xs text-slate-500">Completed Meetings</div>
              <div className="text-2xl font-bold text-emerald-600 mt-1">{dashboard.completedMeetings || 0}</div>
            </div>
            <div className="bg-white dark:bg-slate-900 border rounded-xl p-4">
              <div className="text-xs text-slate-500">Pending Action Items</div>
              <div className="text-2xl font-bold text-amber-600 mt-1">{dashboard.pendingActionItems || 0}</div>
            </div>
          </div>

          {/* Filters */}
          <div className="bg-white dark:bg-slate-900 border rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search title, ID..."
                value={filters.search}
                onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                className="w-full pl-8 pr-3 py-2 rounded-lg border bg-slate-50"
              />
            </div>
            <input
              type="text"
              placeholder="Committee Name"
              value={filters.committeeName}
              onChange={(e) => setFilters({ ...filters, committeeName: e.target.value })}
              className="px-3 py-2 rounded-lg border bg-slate-50"
            />
            <select
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              className="px-3 py-2 rounded-lg border bg-slate-50"
            >
              <option value="ALL">All Statuses</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
            <select
              value={filters.department}
              onChange={(e) => setFilters({ ...filters, department: e.target.value })}
              className="px-3 py-2 rounded-lg border bg-slate-50"
            >
              <option value="ALL">All Departments</option>
              {departments.map((d) => (
                <option key={d._id || d.name} value={d.name}>{d.name}</option>
              ))}
            </select>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
              className="px-3 py-2 rounded-lg border bg-slate-50"
            />
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
              className="px-3 py-2 rounded-lg border bg-slate-50"
            />
          </div>

          {/* Meetings Table */}
          <div className="bg-white dark:bg-slate-900 border rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 border-b">
                  <tr>
                    <th className="p-3">Meeting ID</th>
                    <th className="p-3">Committee Name</th>
                    <th className="p-3">Meeting Title</th>
                    <th className="p-3">Date & Time</th>
                    <th className="p-3">Location</th>
                    <th className="p-3">Coordinator</th>
                    <th className="p-3">Participants</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr><td colSpan={9} className="p-6 text-center text-slate-400">Loading meetings...</td></tr>
                  ) : meetings.length === 0 ? (
                    <tr><td colSpan={9} className="p-6 text-center text-slate-400">No committee meetings found.</td></tr>
                  ) : (
                    meetings.map((m) => (
                      <tr key={m._id} className="hover:bg-slate-50/70">
                        <td className="p-3 font-mono text-[11px]">{m.meetingId}</td>
                        <td className="p-3 font-semibold">{m.committeeName}</td>
                        <td className="p-3">{m.meetingTitle}</td>
                        <td className="p-3 whitespace-nowrap">
                          {new Date(m.meetingDate).toLocaleDateString()} • {m.startTime}
                        </td>
                        <td className="p-3">{m.location}</td>
                        <td className="p-3">{m.coordinatorName}</td>
                        <td className="p-3 text-center font-semibold">{m.participants?.length || 0}</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${MEETING_STATUS_STYLES[m.status] || ''}`}>
                            {m.status}
                          </span>
                        </td>
                        <td className="p-3 text-right space-x-2 whitespace-nowrap">
                          <button onClick={() => openView(m._id)} title="View" className="text-indigo-600 hover:text-indigo-800">
                            <Eye className="w-4 h-4 inline" />
                          </button>
                          <button onClick={() => openEdit(m._id)} title="Edit" className="text-amber-600 hover:text-amber-800">
                            <Edit2 className="w-4 h-4 inline" />
                          </button>
                          <button onClick={() => handleDownloadPdf(m._id)} title="Download PDF" className="text-emerald-600 hover:text-emerald-800">
                            <Download className="w-4 h-4 inline" />
                          </button>
                          <button onClick={() => handleDelete(m._id, m.meetingTitle)} title="Delete" className="text-rose-600 hover:text-rose-800">
                            <Trash2 className="w-4 h-4 inline" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* TAB 2: FOLLOW-UP TRACKING */}
      {activeTab === 'followups' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-white border rounded-xl p-4 text-xs"><div className="text-slate-500">Total Actions</div><div className="text-xl font-bold mt-1">{actionSummary.total || 0}</div></div>
            <div className="bg-white border rounded-xl p-4 text-xs"><div className="text-slate-500">Open</div><div className="text-xl font-bold text-slate-700 mt-1">{actionSummary.open || 0}</div></div>
            <div className="bg-white border rounded-xl p-4 text-xs"><div className="text-slate-500">In Progress</div><div className="text-xl font-bold text-amber-600 mt-1">{actionSummary.inProgress || 0}</div></div>
            <div className="bg-white border rounded-xl p-4 text-xs"><div className="text-slate-500">Completed</div><div className="text-xl font-bold text-emerald-600 mt-1">{actionSummary.completed || 0}</div></div>
            <div className="bg-white border rounded-xl p-4 text-xs"><div className="text-slate-500">Overdue</div><div className="text-xl font-bold text-rose-600 mt-1">{actionSummary.overdue || 0}</div></div>
          </div>

          <div className="bg-white border rounded-xl p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
            <input
              type="text"
              placeholder="Filter Committee..."
              value={actionFilters.committeeName}
              onChange={(e) => setActionFilters({ ...actionFilters, committeeName: e.target.value })}
              className="px-3 py-2 rounded-lg border bg-slate-50"
            />
            <select
              value={actionFilters.department}
              onChange={(e) => setActionFilters({ ...actionFilters, department: e.target.value })}
              className="px-3 py-2 rounded-lg border bg-slate-50"
            >
              <option value="ALL">All Departments</option>
              {departments.map((d) => <option key={d._id || d.name} value={d.name}>{d.name}</option>)}
            </select>
            <input
              type="text"
              placeholder="Assigned Employee..."
              value={actionFilters.assignedPerson}
              onChange={(e) => setActionFilters({ ...actionFilters, assignedPerson: e.target.value })}
              className="px-3 py-2 rounded-lg border bg-slate-50"
            />
            <select
              value={actionFilters.actionStatus}
              onChange={(e) => setActionFilters({ ...actionFilters, actionStatus: e.target.value })}
              className="px-3 py-2 rounded-lg border bg-slate-50"
            >
              <option value="ALL">All Action Statuses</option>
              <option value="Open">Open</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Overdue">Overdue</option>
            </select>
            <input
              type="date"
              value={actionFilters.targetDate}
              onChange={(e) => setActionFilters({ ...actionFilters, targetDate: e.target.value })}
              className="px-3 py-2 rounded-lg border bg-slate-50"
            />
          </div>

          <div className="bg-white border rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b">
                  <tr>
                    <th className="p-3">Action ID</th>
                    <th className="p-3">Committee / Meeting</th>
                    <th className="p-3">Action Description</th>
                    <th className="p-3">Assigned To</th>
                    <th className="p-3">Target Date</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Update</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {actions.map((a) => {
                    const st = a.effectiveStatus || a.actionStatus;
                    return (
                      <tr key={a._id}>
                        <td className="p-3 font-mono text-[11px]">{a.actionId}</td>
                        <td className="p-3">
                          <div className="font-semibold">{a.committeeName}</div>
                          <div className="text-[10px] text-slate-400">{a.meetingId}</div>
                        </td>
                        <td className="p-3">{a.actionDescription}</td>
                        <td className="p-3">{a.assignedPerson} ({a.assignedDepartment})</td>
                        <td className="p-3">{new Date(a.targetCompletionDate).toLocaleDateString()}</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${ACTION_STATUS_STYLES[st] || ''}`}>
                            {st}
                          </span>
                        </td>
                        <td className="p-3 text-right space-x-2 whitespace-nowrap">
                          {st !== 'Completed' && (
                            <>
                              <button onClick={() => handleUpdateAction(a._id, 'In Progress')} className="text-amber-600 hover:underline font-semibold">
                                In Progress
                              </button>
                              <button onClick={() => handleUpdateAction(a._id, 'Completed')} className="text-emerald-600 hover:underline font-semibold">
                                Complete
                              </button>
                              <label className="text-indigo-600 hover:underline font-semibold cursor-pointer">
                                +Proof
                                <input type="file" accept="image/*" className="hidden" onChange={(e) => handleProofUpload(a._id, e.target.files?.[0])} />
                              </label>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {!actions.length && (
                    <tr><td colSpan={7} className="p-6 text-center text-slate-400">No action items found.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: REPORTS */}
      {activeTab === 'reports' && (
        <div className="space-y-4">
          <div className="bg-white border rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex gap-2">
              {[
                { id: 'monthly', label: 'Monthly Committee Meeting Report' },
                { id: 'committee-wise', label: 'Committee-wise Meeting Report' },
                { id: 'pending-actions', label: 'Pending Action Items Report' },
              ].map((rt) => (
                <button
                  key={rt.id}
                  onClick={() => setReportType(rt.id)}
                  className={`px-3 py-2 rounded-lg font-semibold ${
                    reportType === rt.id ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {rt.label}
                </button>
              ))}
            </div>
            <button
              onClick={exportTabReportPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700"
            >
              <Download className="w-3.5 h-3.5" /> Download PDF Report
            </button>
          </div>

          <div className="bg-white border rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b">
                  <tr>
                    {reportType === 'monthly' && (
                      <>
                        <th className="p-3">Meeting ID</th><th className="p-3">Committee</th><th className="p-3">Title</th><th className="p-3">Date</th><th className="p-3">Status</th>
                      </>
                    )}
                    {reportType === 'committee-wise' && (
                      <>
                        <th className="p-3">Committee Name</th><th className="p-3">Total</th><th className="p-3">Completed</th><th className="p-3">Scheduled</th><th className="p-3">Participants</th>
                      </>
                    )}
                    {reportType === 'pending-actions' && (
                      <>
                        <th className="p-3">Action ID</th><th className="p-3">Committee</th><th className="p-3">Description</th><th className="p-3">Assigned To</th><th className="p-3">Target Date</th><th className="p-3">Status</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {reportRows.map((r, i) => (
                    <tr key={i}>
                      {reportType === 'monthly' && (
                        <>
                          <td className="p-3 font-mono">{r.meetingId}</td>
                          <td className="p-3 font-semibold">{r.committeeName}</td>
                          <td className="p-3">{r.meetingTitle}</td>
                          <td className="p-3">{new Date(r.meetingDate).toLocaleDateString()}</td>
                          <td className="p-3">{r.status}</td>
                        </>
                      )}
                      {reportType === 'committee-wise' && (
                        <>
                          <td className="p-3 font-semibold">{r.committeeName}</td>
                          <td className="p-3">{r.totalMeetings}</td>
                          <td className="p-3 text-emerald-600 font-semibold">{r.completed}</td>
                          <td className="p-3 text-blue-600">{r.scheduled}</td>
                          <td className="p-3">{r.totalParticipants}</td>
                        </>
                      )}
                      {reportType === 'pending-actions' && (
                        <>
                          <td className="p-3 font-mono">{r.actionId}</td>
                          <td className="p-3 font-semibold">{r.committeeName}</td>
                          <td className="p-3">{r.actionDescription}</td>
                          <td className="p-3">{r.assignedPerson}</td>
                          <td className="p-3">{new Date(r.targetCompletionDate).toLocaleDateString()}</td>
                          <td className="p-3">{r.effectiveStatus || r.actionStatus}</td>
                        </>
                      )}
                    </tr>
                  ))}
                  {!reportRows.length && (
                    <tr><td colSpan={6} className="p-6 text-center text-slate-400">No data available for this report.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <CommitteeMeetingFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={loadAll}
        editingMeeting={editingMeeting}
      />

      {detailData && (
        <CommitteeMeetingDetailModal
          meeting={detailData.meeting}
          actions={detailData.actions}
          onClose={() => setDetailData(null)}
        />
      )}
    </div>
  );
}
