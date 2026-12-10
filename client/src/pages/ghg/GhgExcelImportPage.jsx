import React, { useState, useEffect } from 'react';
import {
  FileSpreadsheet,
  Download,
  Upload,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import { ghgApi, downloadBlobFile } from '../../services/ghgApi';

const TARGET_FIELDS = [
  'Unit',
  'Department',
  'Reporting Month',
  'Reporting Year',
  'Record Date',
  'GHG Scope',
  'Activity Category',
  'Activity Name',
  'Quantity',
  'Measurement Unit',
  'Supplier/Source',
  'Reference Number',
];

export default function GhgExcelImportPage() {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [columnMapping, setColumnMapping] = useState({});
  const [submitAfterImport, setSubmitAfterImport] = useState(false);
  const [loading, setLoading] = useState(false);
  const [importSummary, setImportSummary] = useState(null);
  const [batches, setBatches] = useState([]);
  const [error, setError] = useState('');

  const loadBatches = async () => {
    try {
      const res = await ghgApi.getImportBatches();
      setBatches(res.data?.batches || []);
    } catch (_) {}
  };

  useEffect(() => {
    loadBatches();
  }, []);

  const handleDownloadTemplate = async () => {
    try {
      const res = await ghgApi.downloadTemplate();
      downloadBlobFile(res.data, 'GHG_Activity_Import_Template.xlsx');
    } catch (err) {
      setError('Failed to download template.');
    }
  };

  const handlePreview = async (customMap = columnMapping) => {
    if (!file) return;
    setLoading(true);
    setError('');
    setImportSummary(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (Object.keys(customMap).length > 0) {
        fd.append('columnMapping', JSON.stringify(customMap));
      }
      const res = await ghgApi.previewImport(fd);
      setPreview(res.data);
      loadBatches();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to parse Excel/CSV file.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!preview || !preview.validRows?.length) return;
    setLoading(true);
    setError('');
    try {
      const res = await ghgApi.confirmImport({
        batchId: preview.batchId,
        validRows: preview.validRows,
        submitAfterImport,
      });
      setImportSummary(res.data);
      loadBatches();
    } catch (err) {
      setError(err.response?.data?.message || 'Import confirmation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadErrors = async (batchId) => {
    try {
      const res = await ghgApi.downloadImportErrors(batchId);
      downloadBlobFile(res.data, `GHG_Import_Errors_${batchId}.xlsx`);
    } catch (_) {
      setError('Failed to download error file.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            GHG Excel & CSV Import
          </h1>
          <p className="text-xs text-slate-500">
            Bulk upload XLSX/CSV activity data with column mapping, validation, duplicate detection & error export
          </p>
        </div>
        <button
          onClick={handleDownloadTemplate}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
        >
          <Download className="w-3.5 h-3.5" /> Download Excel Template
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
          {error}
        </div>
      )}

      {/* Upload Box */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <label className="flex-1 w-full flex items-center gap-3 px-4 py-3 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 cursor-pointer hover:bg-slate-50">
            <FileSpreadsheet className="w-6 h-6 text-emerald-600 shrink-0" />
            <div className="text-xs">
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                {file ? file.name : 'Choose XLSX or CSV file to upload'}
              </div>
              <div className="text-slate-400">
                Supports .xlsx and .csv — duplicate files & rows are automatically flagged
              </div>
            </div>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                setFile(e.target.files?.[0] || null);
                setPreview(null);
                setImportSummary(null);
              }}
            />
          </label>
          <button
            disabled={!file || loading}
            onClick={() => handlePreview()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" /> {loading ? 'Validating...' : 'Validate & Preview'}
          </button>
        </div>

        {/* Column Mapping */}
        {preview?.headers?.length > 0 && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Column Mapping (Auto-matched — adjust if your headers differ)
              </h4>
              <button
                onClick={() => handlePreview(columnMapping)}
                className="text-xs text-indigo-600 font-semibold hover:underline"
              >
                Re-validate with mapping
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
              {TARGET_FIELDS.map((tf) => (
                <div key={tf}>
                  <label className="block text-[10px] text-slate-500 mb-0.5">{tf}</label>
                  <select
                    value={columnMapping[tf] || ''}
                    onChange={(e) => setColumnMapping({ ...columnMapping, [tf]: e.target.value })}
                    className="w-full px-2 py-1 text-[11px] rounded border border-slate-200 bg-slate-50"
                  >
                    <option value="">Auto ({tf})</option>
                    {preview.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Preview Results */}
      {preview && (
        <div className="space-y-4">
          {preview.alreadyImportedWarning && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{preview.alreadyImportedWarning}</span>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-3 text-xs">
              <div className="text-slate-500">Total Rows</div>
              <div className="text-lg font-bold">{preview.totalRows}</div>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs">
              <div className="text-emerald-700">Valid Rows</div>
              <div className="text-lg font-bold text-emerald-800">{preview.validRows?.length || 0}</div>
            </div>
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs">
              <div className="text-rose-700">Invalid Rows</div>
              <div className="text-lg font-bold text-rose-800">{preview.invalidRows?.length || 0}</div>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs">
              <div className="text-amber-700">Duplicate Rows</div>
              <div className="text-lg font-bold text-amber-800">{preview.duplicateRows?.length || 0}</div>
            </div>
          </div>

          {/* Valid Rows Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
              <h3 className="text-sm font-semibold text-emerald-700 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Valid Records Ready to Import ({preview.validRows?.length || 0})
              </h3>
              {preview.validRows?.length > 0 && !importSummary && (
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={submitAfterImport}
                      onChange={(e) => setSubmitAfterImport(e.target.checked)}
                    />
                    Submit for verification (never auto-approved)
                  </label>
                  <button
                    disabled={loading}
                    onClick={handleConfirmImport}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                  >
                    Confirm Import <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
            <div className="overflow-x-auto max-h-60">
              <table className="w-full text-xs text-left">
                <thead className="text-slate-500 border-b">
                  <tr>
                    <th className="py-1.5 pr-2">Row</th>
                    <th className="py-1.5 pr-2">Unit / Dept</th>
                    <th className="py-1.5 pr-2">Period</th>
                    <th className="py-1.5 pr-2">Scope & Category</th>
                    <th className="py-1.5 pr-2">Activity</th>
                    <th className="py-1.5">Qty & Unit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(preview.validRows || []).map((r) => (
                    <tr key={r.rowNumber}>
                      <td className="py-1.5 pr-2">{r.rowNumber}</td>
                      <td className="py-1.5 pr-2">{r.unitId} / {r.department}</td>
                      <td className="py-1.5 pr-2">{r.reportingMonth}/{r.reportingYear}</td>
                      <td className="py-1.5 pr-2">{r.scope} — {r.activityCategory}</td>
                      <td className="py-1.5 pr-2">{r.activityName}</td>
                      <td className="py-1.5 font-medium">{r.quantity} {r.measurementUnit}</td>
                    </tr>
                  ))}
                  {!preview.validRows?.length && (
                    <tr><td colSpan={6} className="py-4 text-center text-slate-400">No valid rows found.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Invalid & Duplicate Rows Table */}
          {(preview.invalidRows?.length > 0 || preview.duplicateRows?.length > 0) && (
            <div className="bg-white dark:bg-slate-900 border border-rose-200 rounded-xl p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-rose-700 flex items-center gap-1.5">
                  <XCircle className="w-4 h-4" /> Invalid & Duplicate Rows ({(preview.invalidRows?.length || 0) + (preview.duplicateRows?.length || 0)})
                </h3>
                <button
                  onClick={() => handleDownloadErrors(preview.batchId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold hover:bg-rose-100"
                >
                  <Download className="w-3.5 h-3.5" /> Download Error Excel
                </button>
              </div>
              <div className="overflow-x-auto max-h-60">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-500 border-b">
                    <tr>
                      <th className="py-1.5 pr-2">Row</th>
                      <th className="py-1.5 pr-2">Category</th>
                      <th className="py-1.5 pr-2">Qty</th>
                      <th className="py-1.5">Validation Errors</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...(preview.invalidRows || []), ...(preview.duplicateRows || [])].map((r, i) => (
                      <tr key={`${r.rowNumber}-${i}`}>
                        <td className="py-1.5 pr-2 font-mono">{r.rowNumber}</td>
                        <td className="py-1.5 pr-2">{r.activityCategory || '—'}</td>
                        <td className="py-1.5 pr-2">{r.quantity} {r.measurementUnit}</td>
                        <td className="py-1.5 text-rose-600">{(r.errors || []).join(' | ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Import Summary */}
      {importSummary && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
          <div className="font-bold text-emerald-800 text-sm">
            Import Batch {importSummary.batch.batchId} Completed ({importSummary.batch.status})
          </div>
          <div className="text-emerald-700">
            Imported: <strong>{importSummary.batch.importedCount}</strong> records | Failed/Skipped:{' '}
            <strong>{importSummary.batch.failedCount}</strong> rows
          </div>
          {importSummary.importedRecordIds?.length > 0 && (
            <div className="text-[11px] font-mono text-emerald-800">
              Records: {importSummary.importedRecordIds.join(', ')}
            </div>
          )}
        </div>
      )}

      {/* Batch History */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold mb-3">Recent Import Batches</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-500 border-b">
              <tr>
                <th className="py-2 pr-2">Batch ID</th>
                <th className="py-2 pr-2">File</th>
                <th className="py-2 pr-2">Imported</th>
                <th className="py-2 pr-2">Failed/Dup</th>
                <th className="py-2 pr-2">Status</th>
                <th className="py-2 text-right">Error File</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {batches.map((b) => (
                <tr key={b.batchId}>
                  <td className="py-2 pr-2 font-mono text-[11px]">{b.batchId}</td>
                  <td className="py-2 pr-2">{b.fileName}</td>
                  <td className="py-2 pr-2 font-semibold text-emerald-700">{b.importedCount}</td>
                  <td className="py-2 pr-2 text-rose-600">{b.failedCount}</td>
                  <td className="py-2 pr-2">{b.status}</td>
                  <td className="py-2 text-right">
                    {b.failedCount > 0 && (
                      <button
                        onClick={() => handleDownloadErrors(b.batchId)}
                        className="text-rose-600 hover:underline font-semibold"
                      >
                        Download
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!batches.length && (
                <tr><td colSpan={6} className="py-4 text-center text-slate-400">No import batches yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
