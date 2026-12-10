import React, { useState, useEffect } from 'react';
import { FileBarChart2, Download, FileSpreadsheet, FileText } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ghgApi, downloadBlobFile } from '../../services/ghgApi';

const REPORT_TYPES = [
  { id: 'overall-emission', label: '1. Overall GHG Emission Report' },
  { id: 'scope-1', label: '2. Scope 1 Report' },
  { id: 'scope-2', label: '3. Scope 2 Report' },
  { id: 'scope-3', label: '4. Scope 3 Report' },
  { id: 'monthly-emission', label: '5. Monthly Emission Report' },
  { id: 'department-wise', label: '6. Department-wise Report' },
  { id: 'unit-wise', label: '7. Unit-wise Report' },
  { id: 'activity-consumption', label: '8. Activity-wise Consumption Report' },
  { id: 'emission-factor-register', label: '9. Emission Factor Register' },
  { id: 'carbon-footprint', label: '10. Carbon Footprint Report' },
  { id: 'reduction-progress', label: '11. Reduction Progress Report' },
  { id: 'pending-verification', label: '12. Pending Verification Report' },
  { id: 'excel-import-errors', label: '13. Excel Import Error Report' },
  { id: 'ghg-audit-history', label: '14. GHG Audit History' },
];

export default function GhgReportsPage() {
  const [reportType, setReportType] = useState('overall-emission');
  const [filters, setFilters] = useState({
    unitId: 'ALL',
    scope: 'ALL',
    reportingYear: '',
    reportingMonth: '',
    approvalStatus: 'ALL',
    startDate: '',
    endDate: '',
  });
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  const loadReport = async () => {
    setLoading(true);
    try {
      const clean = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== ''));
      const res = await ghgApi.getReport(reportType, clean);
      setReport(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, [reportType, filters]);

  const handleExcelDownload = async () => {
    const clean = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== ''));
    const res = await ghgApi.exportReportExcel(reportType, clean);
    downloadBlobFile(res.data, `GHG_${reportType}_${Date.now()}.xlsx`);
  };

  const handlePdfDownload = () => {
    if (!report) return;
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(14);
    doc.text(report.metadata.reportTitle, 14, 15);
    doc.setFontSize(8);
    doc.text(`Boundary: ${report.metadata.reportingBoundary}`, 14, 22);
    doc.text(`Methodology: ${report.metadata.calculationMethodology}`, 14, 27);
    doc.text(
      `Approval Filter: ${report.metadata.approvalStatusFilter} | Generated: ${new Date(report.metadata.generatedAt).toLocaleString()}`,
      14,
      32
    );
    if (report.metadata.factorReferences?.length) {
      doc.text(`Factor Refs: ${report.metadata.factorReferences.slice(0, 4).join('; ')}`, 14, 37);
    }

    const keys = report.rows.length ? Object.keys(report.rows[0]) : [];
    autoTable(doc, {
      startY: 42,
      head: [report.columns.length ? report.columns : keys],
      body: report.rows.map((r) => keys.map((k) => String(r[k] ?? ''))),
      styles: { fontSize: 7 },
    });

    doc.save(`GHG_${reportType}_${Date.now()}.pdf`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FileBarChart2 className="w-5 h-5 text-emerald-600" /> Environmental & GHG Reports
          </h1>
          <p className="text-xs text-slate-500">
            14 compliance-ready reports with reporting boundary, methodology, factor references & PDF/Excel export
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handlePdfDownload}
            disabled={!report}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
          >
            <FileText className="w-3.5 h-3.5" /> PDF
          </button>
          <button
            onClick={handleExcelDownload}
            disabled={!report}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
          </button>
        </div>
      </div>

      {/* Report Selector & Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
        <select
          value={reportType}
          onChange={(e) => setReportType(e.target.value)}
          className="sm:col-span-2 px-3 py-2 rounded-lg border bg-slate-50 font-semibold"
        >
          {REPORT_TYPES.map((rt) => (
            <option key={rt.id} value={rt.id}>{rt.label}</option>
          ))}
        </select>

        <select
          value={filters.unitId}
          onChange={(e) => setFilters({ ...filters, unitId: e.target.value })}
          className="px-2.5 py-2 rounded-lg border bg-slate-50"
        >
          <option value="ALL">All Units</option>
          <option value="UNIT-1">Unit 1</option>
          <option value="UNIT-2">Unit 2</option>
        </select>

        <select
          value={filters.scope}
          onChange={(e) => setFilters({ ...filters, scope: e.target.value })}
          className="px-2.5 py-2 rounded-lg border bg-slate-50"
        >
          <option value="ALL">All Scopes</option>
          <option value="SCOPE_1">Scope 1</option>
          <option value="SCOPE_2">Scope 2</option>
          <option value="SCOPE_3">Scope 3</option>
        </select>

        <select
          value={filters.approvalStatus}
          onChange={(e) => setFilters({ ...filters, approvalStatus: e.target.value })}
          className="px-2.5 py-2 rounded-lg border bg-slate-50"
        >
          <option value="ALL">All Statuses</option>
          <option value="Approved">Approved Only</option>
          <option value="Submitted">Submitted</option>
          <option value="Rejected">Rejected</option>
          <option value="Draft">Draft</option>
        </select>

        <input
          type="number"
          placeholder="Year (e.g. 2026)"
          value={filters.reportingYear}
          onChange={(e) => setFilters({ ...filters, reportingYear: e.target.value })}
          className="px-2.5 py-2 rounded-lg border bg-slate-50"
        />
      </div>

      {/* Metadata Banner */}
      {report?.metadata && (
        <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4 text-xs space-y-1">
          <div className="font-bold text-slate-900 dark:text-white">{report.metadata.reportTitle}</div>
          <div><strong>Boundary:</strong> {report.metadata.reportingBoundary}</div>
          <div><strong>Methodology:</strong> {report.metadata.calculationMethodology}</div>
          <div><strong>Factor References:</strong> {report.metadata.factorReferences?.join('; ') || 'Default / N/A'}</div>
          <div><strong>Approval Scope:</strong> {report.metadata.approvalStatusFilter}</div>
        </div>
      )}

      {/* Report Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 border-b">
              <tr>
                {(report?.columns || []).map((col) => (
                  <th key={col} className="p-3">{col}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={10} className="p-6 text-center text-slate-400">Generating report...</td></tr>
              ) : !report?.rows?.length ? (
                <tr><td colSpan={10} className="p-6 text-center text-slate-400">No records found for selected report filters.</td></tr>
              ) : (
                report.rows.map((row, i) => (
                  <tr key={i}>
                    {Object.values(row).map((val, j) => (
                      <td key={j} className="p-3">{String(val ?? '')}</td>
                    ))}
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
