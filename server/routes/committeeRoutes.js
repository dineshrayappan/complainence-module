const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth');
const upload = require('../middleware/upload');
const ctrl = require('../controllers/committeeController');

const safeMultiUpload = (req, res, next) => {
  upload.array('photos', 20)(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: `Photo upload error: ${err.message}` });
    }
    next();
  });
};

const safeSingleUpload = (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: `Proof upload error: ${err.message}` });
    }
    next();
  });
};

router.use(verifyToken);

// Dashboard & Follow-up Actions
router.get('/dashboard', ctrl.getDashboard);
router.get('/actions', ctrl.getActions);
router.patch('/actions/:actionId', safeSingleUpload, ctrl.updateActionStatus);

// Reports
router.get('/reports/:reportType', ctrl.getReports);

// Meetings CRUD
router.get('/', ctrl.getMeetings);
router.post('/', safeMultiUpload, ctrl.createMeeting);
router.get('/:id', ctrl.getMeetingById);
router.put('/:id', safeMultiUpload, ctrl.updateMeeting);
router.delete('/:id', ctrl.deleteMeeting);

// Granular Sub-resources
router.post('/:id/photographs', safeMultiUpload, ctrl.uploadPhotographs);
router.post('/:id/participants', ctrl.addParticipants);
router.patch('/:id/attendance', ctrl.updateAttendance);
router.post('/:id/agenda', ctrl.addAgendaItem);
router.post('/:id/discussions', ctrl.addDiscussionDecision);
router.post('/:id/actions', ctrl.createActionItem);

module.exports = router;
