const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth');
const upload = require('../middleware/upload');

const activityCtrl = require('../controllers/ghg/ghgActivityController');
const factorCalcCtrl = require('../controllers/ghg/ghgFactorCalcController');
const analyticsCtrl = require('../controllers/ghg/ghgAnalyticsController');

const safeUpload = (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: `File upload error: ${err.message}` });
    }
    next();
  });
};

// All GHG routes require valid JWT & company/unit context
router.use(verifyToken);

// Dashboard
router.get('/dashboard', analyticsCtrl.getDashboard);

// Activity Categories
router.get('/categories', activityCtrl.getCategories);
router.post('/categories', activityCtrl.createCategory);
router.patch('/categories/:id', activityCtrl.updateCategory);

// Activity Data Entry & CRUD
router.get('/activities', activityCtrl.getActivities);
router.get('/activities/:id', activityCtrl.getActivityById);
router.post('/activities', safeUpload, activityCtrl.createActivity);
router.put('/activities/:id', safeUpload, activityCtrl.updateActivity);
router.delete('/activities/:id', activityCtrl.archiveActivity);

// Verification & Approval Workflow
router.post('/activities/:id/submit', activityCtrl.submitActivity);
router.post('/activities/:id/review', activityCtrl.markUnderReview);
router.post('/activities/:id/approve', activityCtrl.approveActivity);
router.post('/activities/:id/reject', activityCtrl.rejectActivity);
router.post('/activities/:id/resubmit', activityCtrl.resubmitActivity);

// Excel Import
router.get('/import/template', activityCtrl.downloadTemplate);
router.post('/import/preview', safeUpload, activityCtrl.previewExcelImport);
router.post('/import/confirm', activityCtrl.confirmExcelImport);
router.get('/import/batches', activityCtrl.getImportBatches);
router.get('/import/:batchId/errors/download', activityCtrl.downloadImportErrorExcel);

// Emission Factor Master
router.get('/factors', factorCalcCtrl.getFactors);
router.post('/factors', factorCalcCtrl.createFactor);
router.post('/factors/:id/version', factorCalcCtrl.createFactorVersion);
router.post('/factors/:id/approve', factorCalcCtrl.approveFactor);
router.post('/factors/:id/deactivate', factorCalcCtrl.deactivateFactor);

// Emission Calculations
router.get('/calculations', factorCalcCtrl.getCalculations);
router.post('/calculations/recalculate/:activityId', factorCalcCtrl.recalculateActivity);

// Reduction Targets
router.get('/targets', analyticsCtrl.getTargets);
router.post('/targets', analyticsCtrl.createTarget);
router.delete('/targets/:id', analyticsCtrl.deleteTarget);

// Environmental Reports
router.get('/reports/:reportType', analyticsCtrl.getReport);
router.get('/reports/:reportType/export/excel', analyticsCtrl.exportReportExcel);

// Audit History
router.get('/audit-logs', analyticsCtrl.getAuditLogs);

module.exports = router;
