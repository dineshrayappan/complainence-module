import api from './api';

export const ghgApi = {
  // Dashboard
  getDashboard: (params) => api.get('/ghg/dashboard', { params }),

  // Categories
  getCategories: (params) => api.get('/ghg/categories', { params }),
  createCategory: (data) => api.post('/ghg/categories', data),
  updateCategory: (id, data) => api.patch(`/ghg/categories/${id}`, data),

  // Activities
  getActivities: (params) => api.get('/ghg/activities', { params }),
  getActivityById: (id) => api.get(`/ghg/activities/${id}`),
  createActivity: (formData) => api.post('/ghg/activities', formData),
  updateActivity: (id, formData) => api.put(`/ghg/activities/${id}`, formData),
  archiveActivity: (id) => api.delete(`/ghg/activities/${id}`),

  // Workflow
  submitActivity: (id, comments) => api.post(`/ghg/activities/${id}/submit`, { comments }),
  reviewActivity: (id, comments) => api.post(`/ghg/activities/${id}/review`, { comments }),
  approveActivity: (id, comments) => api.post(`/ghg/activities/${id}/approve`, { comments }),
  rejectActivity: (id, rejectionReason, comments) =>
    api.post(`/ghg/activities/${id}/reject`, { rejectionReason, comments }),
  resubmitActivity: (id, comments) => api.post(`/ghg/activities/${id}/resubmit`, { comments }),

  // Excel Import
  downloadTemplate: () => api.get('/ghg/import/template', { responseType: 'blob' }),
  previewImport: (formData) => api.post('/ghg/import/preview', formData),
  confirmImport: (data) => api.post('/ghg/import/confirm', data),
  getImportBatches: () => api.get('/ghg/import/batches'),
  downloadImportErrors: (batchId) =>
    api.get(`/ghg/import/${batchId}/errors/download`, { responseType: 'blob' }),

  // Emission Factors
  getFactors: (params) => api.get('/ghg/factors', { params }),
  createFactor: (data) => api.post('/ghg/factors', data),
  createFactorVersion: (id, data) => api.post(`/ghg/factors/${id}/version`, data),
  approveFactor: (id, reviewNotes) => api.post(`/ghg/factors/${id}/approve`, { reviewNotes }),
  deactivateFactor: (id) => api.post(`/ghg/factors/${id}/deactivate`),

  // Calculations
  getCalculations: (params) => api.get('/ghg/calculations', { params }),
  recalculateActivity: (activityId, data) =>
    api.post(`/ghg/calculations/recalculate/${activityId}`, data),

  // Targets
  getTargets: () => api.get('/ghg/targets'),
  createTarget: (data) => api.post('/ghg/targets', data),
  deleteTarget: (id) => api.delete(`/ghg/targets/${id}`),

  // Reports
  getReport: (reportType, params) => api.get(`/ghg/reports/${reportType}`, { params }),
  exportReportExcel: (reportType, params) =>
    api.get(`/ghg/reports/${reportType}/export/excel`, { params, responseType: 'blob' }),

  // Audit History
  getAuditLogs: (params) => api.get('/ghg/audit-logs', { params }),
};

export const downloadBlobFile = (blobData, fileName) => {
  const url = window.URL.createObjectURL(new Blob([blobData]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

export const GHG_STATUS_STYLES = {
  Draft: 'bg-slate-100 text-slate-700 border-slate-200',
  Submitted: 'bg-blue-50 text-blue-700 border-blue-200',
  'Under Review': 'bg-amber-50 text-amber-700 border-amber-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  Resubmitted: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};
