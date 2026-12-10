import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Send,
  Save,
  Upload,
  Settings2,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Search,
} from 'lucide-react';
import { ghgApi, GHG_STATUS_STYLES } from '../../services/ghgApi';
import { departmentService } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useUnit } from '../../context/UnitContext';

export default function GhgActivityEntryPage() {
  const { user, isAdmin } = useAuth();
  const { activeUnitId } = useUnit();
  const [categories, setCategories] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });
  const [searchTerm, setSearchTerm] = useState('');
  const [showCatModal, setShowCatModal] = useState(false);

  const now = new Date();
  const [form, setForm] = useState({
    unitId: activeUnitId && activeUnitId !== 'BOTH' ? activeUnitId : 'UNIT-1',
    department: user?.department || '',
    reportingMonth: now.getMonth() + 1,
    reportingYear: now.getFullYear(),
    recordDate: now.toISOString().split('T')[0],
    scope: 'SCOPE_1',
    scope2Method: 'LOCATION_BASED',
    activityCategory: '',
    activityName: '',
    quantity: '',
    measurementUnit: '',
    supplierOrSource: '',
    referenceNumber: '',
    productionOutputUnits: '',
    remarks: '',
  });
  const [file, setFile] = useState(null);

  const [newCat, setNewCat] = useState({
    name: '',
    scope: 'SCOPE_1',
    defaultUnit: 'kg',
    allowedUnits: 'kg, tonne',
    requiresSupplier: false,
    requiresReferenceNumber: false,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [catRes, deptRes, recRes] = await Promise.all([
        ghgApi.getCategories(),
        departmentService.getDepartments().catch(() => ({ data: { departments: [] } })),
        ghgApi.getActivities({ search: searchTerm || undefined }),
      ]);
      const cats = catRes.data?.categories || [];
      setCategories(cats);
      setDepartments(deptRes.data?.departments || []);
      setRecords(recRes.data?.records || []);

      // Auto-select first category if empty
      if (!form.activityCategory && cats.length) {
        const first = cats.find((c) => c.scope === form.scope) || cats[0];
        if (first) {
          setForm((prev) => ({
            ...prev,
            activityCategory: first.name,
            measurementUnit: first.defaultUnit,
          }));
        }
      }
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.message || 'Failed to load GHG data.' });
    } finally {
      setLoading(false);
    }
  }, [searchTerm]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const scopeCategories = categories.filter((c) => c.scope === form.scope);
  const selectedCat = scopeCategories.find((c) => c.name === form.activityCategory);

  const handleScopeChange = (newScope) => {
    const first = categories.find((c) => c.scope === newScope);
    setForm((prev) => ({
      ...prev,
      scope: newScope,
      activityCategory: first ? first.name : '',
      measurementUnit: first ? first.defaultUnit : '',
    }));
  };

  const handleCategoryChange = (catName) => {
    const cat = scopeCategories.find((c) => c.name === catName);
    setForm((prev) => ({
      ...prev,
      activityCategory: catName,
      measurementUnit: cat ? cat.defaultUnit : prev.measurementUnit,
    }));
  };

  const handleSubmitForm = async (submitImmediately) => {
    setFeedback({ type: '', message: '' });
    if (!form.department || !form.activityCategory || !form.activityName || !form.quantity || Number(form.quantity) <= 0) {
      setFeedback({ type: 'error', message: 'Please fill all required fields with a valid positive quantity.' });
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (v !== '' && v !== null && v !== undefined) fd.append(k, v);
      });
      fd.append('submitImmediately', String(submitImmediately));
      if (file) fd.append('file', file);

      const res = await ghgApi.createActivity(fd);
      setFeedback({
        type: 'success',
        message: `Saved ${res.data.record.recordNumber} (${res.data.record.approvalStatus}) — Calculated: ${res.data.record.calculatedTCo2e} tCO2e.`,
      });
      setForm((prev) => ({
        ...prev,
        activityName: '',
        quantity: '',
        supplierOrSource: '',
        referenceNumber: '',
        remarks: '',
      }));
      setFile(null);
      loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.message || 'Error saving GHG record.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    try {
      await ghgApi.createCategory({
        ...newCat,
        allowedUnits: newCat.allowedUnits.split(',').map((u) => u.trim()).filter(Boolean),
      });
      setShowCatModal(false);
      setNewCat({ name: '', scope: 'SCOPE_1', defaultUnit: 'kg', allowedUnits: 'kg, tonne', requiresSupplier: false, requiresReferenceNumber: false });
      loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.message || 'Failed to add category.' });
    }
  };

  const handleWorkflowSubmit = async (id) => {
    try {
      await ghgApi.submitActivity(id, 'Submitted from Activity Data Entry');
      loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.message || 'Submit failed.' });
    }
  };

  const handleArchiveDraft = async (id) => {
    if (!window.confirm('Archive this Draft record?')) return;
    try {
      await ghgApi.archiveActivity(id);
      loadData();
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.message || 'Archive failed.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            GHG Activity Data Entry
          </h1>
          <p className="text-xs text-slate-500">
            Log Scope 1, Scope 2, and Scope 3 activity data with automatic CO2e calculation
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={() => setShowCatModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
          >
            <Settings2 className="w-3.5 h-3.5" /> Configure Category
          </button>
        )}
      </div>

      {feedback.message && (
        <div
          className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Entry Form */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Unit *</label>
            <select
              value={form.unitId}
              onChange={(e) => setForm({ ...form, unitId: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="UNIT-1">Unit 1</option>
              <option value="UNIT-2">Unit 2</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Department *</label>
            <select
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="">Select Department</option>
              {departments.map((d) => (
                <option key={d._id || d.name} value={d.name}>
                  {d.name}
                </option>
              ))}
              {form.department && !departments.some((d) => d.name === form.department) && (
                <option value={form.department}>{form.department}</option>
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Reporting Month & Year *</label>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={form.reportingMonth}
                onChange={(e) => setForm({ ...form, reportingMonth: Number(e.target.value) })}
                className="px-2 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i + 1} value={i + 1}>
                    Month {i + 1}
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={form.reportingYear}
                onChange={(e) => setForm({ ...form, reportingYear: Number(e.target.value) })}
                className="px-2 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Record Date *</label>
            <input
              type="date"
              value={form.recordDate}
              onChange={(e) => setForm({ ...form, recordDate: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">GHG Scope *</label>
            <select
              value={form.scope}
              onChange={(e) => handleScopeChange(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="SCOPE_1">Scope 1 (Direct)</option>
              <option value="SCOPE_2">Scope 2 (Indirect Energy)</option>
              <option value="SCOPE_3">Scope 3 (Value Chain)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Activity Category *</label>
            <select
              value={form.activityCategory}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              {scopeCategories.map((c) => (
                <option key={c._id || c.code} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Activity Name *</label>
            <input
              type="text"
              placeholder="e.g., Main Boiler Diesel / Grid Power Bill"
              value={form.activityName}
              onChange={(e) => setForm({ ...form, activityName: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Quantity & Unit *</label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="any"
                min="0"
                placeholder="0.00"
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <select
                value={form.measurementUnit}
                onChange={(e) => setForm({ ...form, measurementUnit: e.target.value })}
                className="px-2 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {(selectedCat?.allowedUnits || ['kWh', 'L', 'kg']).map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Supplier / Source {selectedCat?.requiresSupplier ? '*' : ''}
            </label>
            <input
              type="text"
              placeholder="e.g., TANGEDCO / IndianOil"
              value={form.supplierOrSource}
              onChange={(e) => setForm({ ...form, supplierOrSource: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Reference / Invoice No {selectedCat?.requiresReferenceNumber ? '*' : ''}
            </label>
            <input
              type="text"
              placeholder="e.g., INV-2026-0041"
              value={form.referenceNumber}
              onChange={(e) => setForm({ ...form, referenceNumber: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>

          {form.scope === 'SCOPE_2' && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Scope 2 Method</label>
              <select
                value={form.scope2Method}
                onChange={(e) => setForm({ ...form, scope2Method: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="LOCATION_BASED">Location-Based (Grid Avg)</option>
                <option value="MARKET_BASED">Market-Based (RECs/Contract)</option>
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Supporting Document {selectedCat?.requiresSupportingDoc ? '*' : ''}
            </label>
            <label className="flex items-center gap-2 px-3 py-2 text-xs rounded-lg border border-dashed border-slate-300 dark:border-slate-700 cursor-pointer hover:bg-slate-50">
              <Upload className="w-3.5 h-3.5 text-slate-500" />
              <span className="truncate">{file ? file.name : 'Upload PDF/Image'}</span>
              <input type="file" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            </label>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
            <input
              type="text"
              placeholder="Optional notes or meter reading context"
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSubmitForm(false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Save className="w-3.5 h-3.5" /> Save as Draft
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSubmitForm(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
          >
            <Send className="w-3.5 h-3.5" /> Submit for Verification
          </button>
        </div>
      </div>

      {/* Activity Register Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Activity Data Register ({records.length})
          </h3>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search record, category, dept..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-3">Record No</th>
                <th className="py-2 pr-3">Unit / Dept</th>
                <th className="py-2 pr-3">Period</th>
                <th className="py-2 pr-3">Scope & Category</th>
                <th className="py-2 pr-3">Quantity</th>
                <th className="py-2 pr-3">tCO2e</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-400">Loading records...</td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-400">No GHG activity records yet.</td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r._id}>
                    <td className="py-2.5 pr-3 font-mono text-[11px]">{r.recordNumber}</td>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium">{r.department}</div>
                      <div className="text-[10px] text-slate-400">{r.unitId}</div>
                    </td>
                    <td className="py-2.5 pr-3">{r.reportingMonth}/{r.reportingYear}</td>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium">{r.activityCategory}</div>
                      <div className="text-[10px] text-slate-400">{r.scope} — {r.activityName}</div>
                    </td>
                    <td className="py-2.5 pr-3 font-medium">{r.quantity} {r.measurementUnit}</td>
                    <td className="py-2.5 pr-3 font-semibold text-emerald-700">
                      {Number(r.calculatedTCo2e || 0).toFixed(4)}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${GHG_STATUS_STYLES[r.approvalStatus] || ''}`}>
                        {r.approvalStatus}
                      </span>
                    </td>
                    <td className="py-2.5 text-right space-x-2">
                      {r.approvalStatus === 'Draft' && (
                        <>
                          <button
                            onClick={() => handleWorkflowSubmit(r._id)}
                            className="text-emerald-600 hover:underline font-semibold"
                          >
                            Submit
                          </button>
                          <button
                            onClick={() => handleArchiveDraft(r._id)}
                            className="text-rose-600 hover:underline"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Category Config Modal */}
      {showCatModal && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCategory}
            className="bg-white dark:bg-slate-900 rounded-xl max-w-md w-full p-5 space-y-3 border border-slate-200"
          >
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Plus className="w-4 h-4" /> Add GHG Activity Category
            </h3>
            <select
              value={newCat.scope}
              onChange={(e) => setNewCat({ ...newCat, scope: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            >
              <option value="SCOPE_1">Scope 1</option>
              <option value="SCOPE_2">Scope 2</option>
              <option value="SCOPE_3">Scope 3</option>
            </select>
            <input
              type="text"
              required
              placeholder="Category Name"
              value={newCat.name}
              onChange={(e) => setNewCat({ ...newCat, name: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <input
              type="text"
              required
              placeholder="Default Unit (e.g., kg, kWh, L)"
              value={newCat.defaultUnit}
              onChange={(e) => setNewCat({ ...newCat, defaultUnit: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <input
              type="text"
              placeholder="Allowed Units (comma-separated)"
              value={newCat.allowedUnits}
              onChange={(e) => setNewCat({ ...newCat, allowedUnits: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCatModal(false)} className="px-3 py-1.5 text-xs rounded-lg border">
                Cancel
              </button>
              <button type="submit" className="px-3 py-1.5 text-xs rounded-lg bg-emerald-600 text-white font-semibold">
                Save Category
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
