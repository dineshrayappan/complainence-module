const crypto = require('crypto');
const {
  getCommitteeMeetingModel,
  getCommitteeMeetingActionModel,
} = require('../models/committee');
const { getCanonicalUnitId, getCanonicalUnitName } = require('../models/unitModels');
const { isCompanyAdmin, enforceUnitMatch } = require('../middleware/auth');
const { toBase64DataUrl } = require('../utils/base64Helper');
const { logEvent } = require('../utils/eventLogger');

function getActor(req) {
  const u = req.user || {};
  return {
    id: String(u.employeeId || u._id || u.id || 'SYSTEM'),
    name: String(u.name || 'System User'),
    role: String(u.role || 'SUPERVISOR'),
  };
}

function resolveUnit(req, requestedUnitId) {
  if (!isCompanyAdmin(req.user) && req.user?.unitId && req.user.unitId !== 'BOTH') {
    return getCanonicalUnitId(req.user.unitId);
  }
  if (requestedUnitId && requestedUnitId !== 'BOTH') {
    return getCanonicalUnitId(requestedUnitId);
  }
  if (req.activeUnitId && req.activeUnitId !== 'BOTH') {
    return getCanonicalUnitId(req.activeUnitId);
  }
  return 'UNIT-1';
}

function buildUnitFilter(req, extra = {}) {
  const filter = { isDeleted: false, ...extra };
  if (req.activeUnitId && req.activeUnitId !== 'BOTH') {
    filter.unitId = getCanonicalUnitId(req.activeUnitId);
  } else if (!isCompanyAdmin(req.user) && req.user?.unitId && req.user.unitId !== 'BOTH') {
    filter.unitId = getCanonicalUnitId(req.user.unitId);
  }
  return filter;
}

function parseJsonField(val, fallback = []) {
  if (val === undefined || val === null) return fallback;
  if (Array.isArray(val) || typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch (_) {
    return fallback;
  }
}

function computeEffectiveActionStatus(action) {
  if (action.actionStatus === 'Completed') return 'Completed';
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const target = action.targetCompletionDate ? new Date(action.targetCompletionDate) : null;
  if (target) {
    target.setHours(0, 0, 0, 0);
    if (target < now) return 'Overdue';
  }
  return action.actionStatus === 'In Progress' ? 'In Progress' : 'Open';
}

function extractPhotoFromFile(file, caption = '', actorName = '') {
  if (!file || !file.buffer) return null;
  if (file.size > 15 * 1024 * 1024) {
    throw new Error(`Image '${file.originalname}' exceeds 15MB limit.`);
  }
  const dataUrl = toBase64DataUrl(file.buffer, file.mimetype || 'image/jpeg');
  if (!dataUrl) return null;
  return {
    photoId: `IMG-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    fileName: file.originalname || 'meeting-photo.jpg',
    mimeType: file.mimetype || 'image/jpeg',
    size: file.size || file.buffer.length,
    dataUrl,
    caption: String(caption || '').trim(),
    uploadedBy: actorName,
    uploadedAt: new Date(),
  };
}

// ==========================================
// 1. DASHBOARD STATISTICS
// ==========================================
exports.getDashboard = async (req, res) => {
  try {
    const MeetingModel = getCommitteeMeetingModel(req.companyDb);
    const ActionModel = getCommitteeMeetingActionModel(req.companyDb);

    const filter = buildUnitFilter(req);
    const meetings = await MeetingModel.find(filter).select('-photographs.dataUrl').lean();
    const actions = await ActionModel.find(filter).select('-completionProof.dataUrl').lean();

    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    const meetingsThisMonth = meetings.filter((m) => {
      const d = new Date(m.meetingDate);
      return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    }).length;

    const upcomingMeetings = meetings.filter((m) => m.status === 'Scheduled').length;
    const completedMeetings = meetings.filter((m) => m.status === 'Completed').length;

    const pendingActionItems = actions.filter((a) => {
      const eff = computeEffectiveActionStatus(a);
      return eff !== 'Completed';
    }).length;

    res.json({
      success: true,
      summary: {
        totalMeetings: meetings.length,
        meetingsThisMonth,
        upcomingMeetings,
        completedMeetings,
        pendingActionItems,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ==========================================
// 2. LIST & GET COMMITTEE MEETINGS
// ==========================================
exports.getMeetings = async (req, res) => {
  try {
    const MeetingModel = getCommitteeMeetingModel(req.companyDb);
    const filter = buildUnitFilter(req);

    if (req.query.committeeName && req.query.committeeName !== 'ALL') {
      filter.committeeName = new RegExp(req.query.committeeName, 'i');
    }
    if (req.query.status && req.query.status !== 'ALL') {
      filter.status = req.query.status;
    }
    if (req.query.department && req.query.department !== 'ALL') {
      filter.department = req.query.department;
    }
    if (req.query.startDate || req.query.endDate) {
      filter.meetingDate = {};
      if (req.query.startDate) filter.meetingDate.$gte = new Date(req.query.startDate);
      if (req.query.endDate) {
        const end = new Date(req.query.endDate);
        end.setHours(23, 59, 59, 999);
        filter.meetingDate.$lte = end;
      }
    }
    if (req.query.search) {
      const rx = new RegExp(req.query.search, 'i');
      filter.$or = [
        { meetingId: rx },
        { meetingTitle: rx },
        { committeeName: rx },
        { coordinatorName: rx },
        { location: rx },
      ];
    }

    const meetings = await MeetingModel.find(filter)
      .select('-photographs.dataUrl')
      .sort({ meetingDate: -1, createdAt: -1 })
      .lean();

    res.json({ success: true, meetings });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getMeetingById = async (req, res) => {
  try {
    const MeetingModel = getCommitteeMeetingModel(req.companyDb);
    const ActionModel = getCommitteeMeetingActionModel(req.companyDb);

    const meeting = await MeetingModel.findById(req.params.id).lean();
    if (!meeting || meeting.isDeleted) {
      return res.status(404).json({ success: false, message: 'Committee meeting not found.' });
    }
    if (!enforceUnitMatch(meeting.unitId, req, res)) return;

    const rawActions = await ActionModel.find({
      meetingRef: meeting._id,
      isDeleted: false,
    })
      .sort({ targetCompletionDate: 1 })
      .lean();

    const actions = rawActions.map((a) => ({
      ...a,
      effectiveStatus: computeEffectiveActionStatus(a),
    }));

    res.json({ success: true, meeting, actions });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ==========================================
// 3. CREATE & UPDATE MEETING
// ==========================================
exports.createMeeting = async (req, res) => {
  try {
    const MeetingModel = getCommitteeMeetingModel(req.companyDb);
    const ActionModel = getCommitteeMeetingActionModel(req.companyDb);
    const actor = getActor(req);

    const {
      unitId,
      committeeName,
      meetingTitle,
      meetingType,
      meetingDate,
      startTime,
      endTime,
      location,
      coordinatorName,
      coordinatorId,
      department,
      referenceNumber,
      status,
    } = req.body;

    if (!committeeName || !meetingTitle || !meetingDate || !startTime || !location || !coordinatorName || !department) {
      return res.status(400).json({
        success: false,
        message: 'Committee Name, Title, Date, Start Time, Location, Coordinator, and Department are required.',
      });
    }

    const resolvedUnit = resolveUnit(req, unitId);
    const d = new Date(meetingDate);
    const meetingId = `MTG-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const participants = parseJsonField(req.body.participants, []);
    const agenda = parseJsonField(req.body.agenda, []).map((a, idx) => ({
      agendaId: a.agendaId || `AGD-${Date.now()}-${idx + 1}`,
      title: a.title || 'Agenda Item',
      description: a.description || '',
      presentedBy: a.presentedBy || '',
      discussionNotes: a.discussionNotes || '',
    }));
    const discussionsAndDecisions = parseJsonField(req.body.discussionsAndDecisions, []).map((dd, idx) => ({
      recordId: dd.recordId || `DEC-${Date.now()}-${idx + 1}`,
      topic: dd.topic || 'Discussion Topic',
      keyDetails: dd.keyDetails || '',
      decisionTaken: dd.decisionTaken || '',
      responsibleDepartment: dd.responsibleDepartment || '',
      responsiblePerson: dd.responsiblePerson || '',
    }));

    // Handle uploaded photographs + optional existing base64 photos + captions
    const captions = parseJsonField(req.body.photoCaptions, []);
    const photographs = [];
    if (Array.isArray(req.files) && req.files.length > 0) {
      req.files.forEach((f, idx) => {
        const photo = extractPhotoFromFile(f, captions[idx] || '', actor.name);
        if (photo) photographs.push(photo);
      });
    }
    const inlinePhotos = parseJsonField(req.body.photographs, []);
    inlinePhotos.forEach((p) => {
      if (p && p.dataUrl) {
        photographs.push({
          photoId: p.photoId || `IMG-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
          fileName: p.fileName || 'photo.jpg',
          mimeType: p.mimeType || 'image/jpeg',
          size: p.size || 0,
          dataUrl: p.dataUrl,
          caption: p.caption || '',
          uploadedBy: actor.name,
          uploadedAt: new Date(),
        });
      }
    });

    const meeting = await MeetingModel.create({
      meetingId,
      unitId: resolvedUnit,
      unitName: getCanonicalUnitName(resolvedUnit),
      committeeName: String(committeeName).trim(),
      meetingTitle: String(meetingTitle).trim(),
      meetingType: String(meetingType || 'Regular Review').trim(),
      meetingDate: d,
      startTime: String(startTime).trim(),
      endTime: String(endTime || '').trim(),
      location: String(location).trim(),
      coordinatorName: String(coordinatorName).trim(),
      coordinatorId: String(coordinatorId || '').trim(),
      department: String(department).trim(),
      referenceNumber: String(referenceNumber || '').trim(),
      status: status || 'Scheduled',
      participants,
      photographs,
      agenda,
      discussionsAndDecisions,
      createdBy: actor.id,
      createdByName: actor.name,
      updatedBy: actor.id,
      updatedByName: actor.name,
    });

    // Create linked Action Items in committeeMeetingActions
    const actionItemsInput = parseJsonField(req.body.actionItems, []);
    const createdActionIds = [];
    for (const act of actionItemsInput) {
      if (!act.actionDescription || !act.assignedPerson || !act.targetCompletionDate) continue;
      const actionId = `ACT-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const targetDate = new Date(act.targetCompletionDate);
      const effStatus = computeEffectiveActionStatus({
        actionStatus: act.actionStatus || 'Open',
        targetCompletionDate: targetDate,
      });
      const createdAct = await ActionModel.create({
        actionId,
        meetingRef: meeting._id,
        meetingId: meeting.meetingId,
        committeeName: meeting.committeeName,
        meetingTitle: meeting.meetingTitle,
        meetingDate: meeting.meetingDate,
        unitId: meeting.unitId,
        decisionRefId: act.decisionRefId || '',
        actionDescription: String(act.actionDescription).trim(),
        assignedDepartment: String(act.assignedDepartment || meeting.department).trim(),
        assignedPerson: String(act.assignedPerson).trim(),
        assignedPersonId: String(act.assignedPersonId || '').trim(),
        targetCompletionDate: targetDate,
        priority: act.priority || 'Medium',
        actionStatus: effStatus,
        completionRemarks: String(act.completionRemarks || '').trim(),
        createdBy: actor.id,
        createdByName: actor.name,
        updatedBy: actor.id,
        updatedByName: actor.name,
      });
      createdActionIds.push(createdAct._id);
    }

    if (createdActionIds.length > 0) {
      meeting.actionItemIds = createdActionIds;
      await meeting.save();
    }

    await logEvent({
      req,
      action: 'COMMITTEE_MEETING_CREATED',
      actionLabel: 'Committee Meeting Created',
      category: 'COMPLIANCE',
      entityType: 'COMMITTEE_MEETING',
      entityId: meeting.meetingId,
      entityName: meeting.meetingTitle,
      unitId: meeting.unitId,
      details: `Created ${meeting.committeeName} meeting '${meeting.meetingTitle}' (${meeting.meetingId})`,
    });

    res.status(201).json({ success: true, meeting });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateMeeting = async (req, res) => {
  try {
    const MeetingModel = getCommitteeMeetingModel(req.companyDb);
    const ActionModel = getCommitteeMeetingActionModel(req.companyDb);
    const actor = getActor(req);

    const meeting = await MeetingModel.findById(req.params.id);
    if (!meeting || meeting.isDeleted) {
      return res.status(404).json({ success: false, message: 'Committee meeting not found.' });
    }
    if (!enforceUnitMatch(meeting.unitId, req, res)) return;

    const scalarFields = [
      'committeeName',
      'meetingTitle',
      'meetingType',
      'meetingDate',
      'startTime',
      'endTime',
      'location',
      'coordinatorName',
      'coordinatorId',
      'department',
      'referenceNumber',
      'status',
    ];
    scalarFields.forEach((f) => {
      if (req.body[f] !== undefined) {
        meeting[f] = f === 'meetingDate' ? new Date(req.body[f]) : req.body[f];
      }
    });

    if (req.body.participants !== undefined) {
      meeting.participants = parseJsonField(req.body.participants, meeting.participants);
    }
    if (req.body.agenda !== undefined) {
      meeting.agenda = parseJsonField(req.body.agenda, meeting.agenda);
    }
    if (req.body.discussionsAndDecisions !== undefined) {
      meeting.discussionsAndDecisions = parseJsonField(
        req.body.discussionsAndDecisions,
        meeting.discussionsAndDecisions
      );
    }

    // Handle retained + newly uploaded photos
    if (req.body.retainedPhotoIds !== undefined) {
      const retained = new Set(parseJsonField(req.body.retainedPhotoIds, []));
      meeting.photographs = meeting.photographs.filter((p) => retained.has(p.photoId));
    }
    if (req.body.photographs !== undefined) {
      const incoming = parseJsonField(req.body.photographs, []);
      const validIncoming = incoming.filter((p) => p && p.dataUrl);
      if (validIncoming.length > 0 || Array.isArray(incoming)) {
        meeting.photographs = validIncoming.map((p) => ({
          photoId: p.photoId || `IMG-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
          fileName: p.fileName || 'photo.jpg',
          mimeType: p.mimeType || 'image/jpeg',
          size: p.size || 0,
          dataUrl: p.dataUrl,
          caption: p.caption || '',
          uploadedBy: p.uploadedBy || actor.name,
          uploadedAt: p.uploadedAt || new Date(),
        }));
      }
    }
    if (Array.isArray(req.files) && req.files.length > 0) {
      const captions = parseJsonField(req.body.photoCaptions, []);
      req.files.forEach((f, idx) => {
        const photo = extractPhotoFromFile(f, captions[idx] || '', actor.name);
        if (photo) meeting.photographs.push(photo);
      });
    }

    meeting.updatedBy = actor.id;
    meeting.updatedByName = actor.name;
    await meeting.save();

    // Sync any newly added actionItems if passed
    if (req.body.actionItems !== undefined) {
      const incomingActions = parseJsonField(req.body.actionItems, []);
      for (const act of incomingActions) {
        if (!act._id && act.actionDescription && act.assignedPerson && act.targetCompletionDate) {
          const actionId = `ACT-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
          const targetDate = new Date(act.targetCompletionDate);
          const createdAct = await ActionModel.create({
            actionId,
            meetingRef: meeting._id,
            meetingId: meeting.meetingId,
            committeeName: meeting.committeeName,
            meetingTitle: meeting.meetingTitle,
            meetingDate: meeting.meetingDate,
            unitId: meeting.unitId,
            decisionRefId: act.decisionRefId || '',
            actionDescription: String(act.actionDescription).trim(),
            assignedDepartment: String(act.assignedDepartment || meeting.department).trim(),
            assignedPerson: String(act.assignedPerson).trim(),
            assignedPersonId: String(act.assignedPersonId || '').trim(),
            targetCompletionDate: targetDate,
            priority: act.priority || 'Medium',
            actionStatus: computeEffectiveActionStatus({
              actionStatus: act.actionStatus || 'Open',
              targetCompletionDate: targetDate,
            }),
            createdBy: actor.id,
            createdByName: actor.name,
            updatedBy: actor.id,
            updatedByName: actor.name,
          });
          meeting.actionItemIds.push(createdAct._id);
        }
      }
      await meeting.save();
    }

    res.json({ success: true, meeting });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.deleteMeeting = async (req, res) => {
  try {
    const MeetingModel = getCommitteeMeetingModel(req.companyDb);
    const ActionModel = getCommitteeMeetingActionModel(req.companyDb);
    const actor = getActor(req);

    const meeting = await MeetingModel.findById(req.params.id);
    if (!meeting || meeting.isDeleted) {
      return res.status(404).json({ success: false, message: 'Meeting not found.' });
    }
    if (!enforceUnitMatch(meeting.unitId, req, res)) return;

    meeting.isDeleted = true;
    meeting.deletedAt = new Date();
    meeting.deletedBy = actor.id;
    await meeting.save();

    await ActionModel.updateMany({ meetingRef: meeting._id }, { $set: { isDeleted: true } });

    res.json({ success: true, message: 'Meeting archived (soft deleted).' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ==========================================
// 4. GRANULAR SUB-ENDPOINTS (Photos, Participants, Attendance, Agenda, Decisions, Actions)
// ==========================================
exports.uploadPhotographs = async (req, res) => {
  try {
    const MeetingModel = getCommitteeMeetingModel(req.companyDb);
    const actor = getActor(req);
    const meeting = await MeetingModel.findById(req.params.id);
    if (!meeting || meeting.isDeleted) {
      return res.status(404).json({ success: false, message: 'Meeting not found.' });
    }
    if (!enforceUnitMatch(meeting.unitId, req, res)) return;

    const captions = parseJsonField(req.body.captions, []);
    const added = [];
    if (Array.isArray(req.files)) {
      req.files.forEach((f, idx) => {
        const photo = extractPhotoFromFile(f, captions[idx] || req.body.caption || '', actor.name);
        if (photo) {
          meeting.photographs.push(photo);
          added.push(photo);
        }
      });
    }
    meeting.updatedBy = actor.id;
    await meeting.save();
    res.json({ success: true, added, photographs: meeting.photographs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.addParticipants = async (req, res) => {
  try {
    const MeetingModel = getCommitteeMeetingModel(req.companyDb);
    const meeting = await MeetingModel.findById(req.params.id);
    if (!meeting || meeting.isDeleted) return res.status(404).json({ success: false, message: 'Meeting not found.' });
    const list = Array.isArray(req.body.participants) ? req.body.participants : [req.body];
    list.forEach((p) => {
      if (p.employeeName) meeting.participants.push(p);
    });
    await meeting.save();
    res.json({ success: true, participants: meeting.participants });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateAttendance = async (req, res) => {
  try {
    const MeetingModel = getCommitteeMeetingModel(req.companyDb);
    const meeting = await MeetingModel.findById(req.params.id);
    if (!meeting || meeting.isDeleted) return res.status(404).json({ success: false, message: 'Meeting not found.' });
    const updates = Array.isArray(req.body.attendance) ? req.body.attendance : [req.body];
    updates.forEach((u) => {
      const p = meeting.participants.id(u.participantId) ||
        meeting.participants.find((x) => x.employeeId && x.employeeId === u.employeeId);
      if (p && ['Present', 'Absent', 'Leave'].includes(u.attendanceStatus)) {
        p.attendanceStatus = u.attendanceStatus;
      }
    });
    await meeting.save();
    res.json({ success: true, participants: meeting.participants });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.addAgendaItem = async (req, res) => {
  try {
    const MeetingModel = getCommitteeMeetingModel(req.companyDb);
    const meeting = await MeetingModel.findById(req.params.id);
    if (!meeting || meeting.isDeleted) return res.status(404).json({ success: false, message: 'Meeting not found.' });
    meeting.agenda.push({
      agendaId: `AGD-${Date.now()}`,
      title: req.body.title,
      description: req.body.description || '',
      presentedBy: req.body.presentedBy || '',
      discussionNotes: req.body.discussionNotes || '',
    });
    await meeting.save();
    res.json({ success: true, agenda: meeting.agenda });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.addDiscussionDecision = async (req, res) => {
  try {
    const MeetingModel = getCommitteeMeetingModel(req.companyDb);
    const meeting = await MeetingModel.findById(req.params.id);
    if (!meeting || meeting.isDeleted) return res.status(404).json({ success: false, message: 'Meeting not found.' });
    meeting.discussionsAndDecisions.push({
      recordId: `DEC-${Date.now()}`,
      topic: req.body.topic,
      keyDetails: req.body.keyDetails || '',
      decisionTaken: req.body.decisionTaken,
      responsibleDepartment: req.body.responsibleDepartment || '',
      responsiblePerson: req.body.responsiblePerson || '',
    });
    await meeting.save();
    res.json({ success: true, discussionsAndDecisions: meeting.discussionsAndDecisions });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ==========================================
// 5. FOLLOW-UP ACTIONS
// ==========================================
exports.createActionItem = async (req, res) => {
  try {
    const MeetingModel = getCommitteeMeetingModel(req.companyDb);
    const ActionModel = getCommitteeMeetingActionModel(req.companyDb);
    const actor = getActor(req);

    const meeting = await MeetingModel.findById(req.params.id);
    if (!meeting || meeting.isDeleted) return res.status(404).json({ success: false, message: 'Meeting not found.' });

    const { actionDescription, assignedDepartment, assignedPerson, assignedPersonId, targetCompletionDate, priority, decisionRefId } = req.body;
    if (!actionDescription || !assignedPerson || !targetCompletionDate) {
      return res.status(400).json({ success: false, message: 'Action description, assigned person, and target date are required.' });
    }

    const targetDate = new Date(targetCompletionDate);
    const action = await ActionModel.create({
      actionId: `ACT-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      meetingRef: meeting._id,
      meetingId: meeting.meetingId,
      committeeName: meeting.committeeName,
      meetingTitle: meeting.meetingTitle,
      meetingDate: meeting.meetingDate,
      unitId: meeting.unitId,
      decisionRefId: decisionRefId || '',
      actionDescription: String(actionDescription).trim(),
      assignedDepartment: String(assignedDepartment || meeting.department).trim(),
      assignedPerson: String(assignedPerson).trim(),
      assignedPersonId: String(assignedPersonId || '').trim(),
      targetCompletionDate: targetDate,
      priority: priority || 'Medium',
      actionStatus: computeEffectiveActionStatus({ actionStatus: 'Open', targetCompletionDate: targetDate }),
      createdBy: actor.id,
      createdByName: actor.name,
      updatedBy: actor.id,
      updatedByName: actor.name,
    });

    meeting.actionItemIds.push(action._id);
    await meeting.save();

    res.status(201).json({ success: true, action });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getActions = async (req, res) => {
  try {
    const ActionModel = getCommitteeMeetingActionModel(req.companyDb);
    const filter = buildUnitFilter(req);

    if (req.query.committeeName && req.query.committeeName !== 'ALL') {
      filter.committeeName = new RegExp(req.query.committeeName, 'i');
    }
    if (req.query.department && req.query.department !== 'ALL') {
      filter.assignedDepartment = req.query.department;
    }
    if (req.query.assignedPerson) {
      filter.assignedPerson = new RegExp(req.query.assignedPerson, 'i');
    }
    if (req.query.targetDate) {
      const td = new Date(req.query.targetDate);
      const next = new Date(td);
      next.setDate(next.getDate() + 1);
      filter.targetCompletionDate = { $gte: td, $lt: next };
    }

    const raw = await ActionModel.find(filter).sort({ targetCompletionDate: 1 }).lean();
    let actions = raw.map((a) => ({
      ...a,
      effectiveStatus: computeEffectiveActionStatus(a),
    }));

    const summary = {
      total: actions.length,
      open: actions.filter((a) => a.effectiveStatus === 'Open').length,
      inProgress: actions.filter((a) => a.effectiveStatus === 'In Progress').length,
      completed: actions.filter((a) => a.effectiveStatus === 'Completed').length,
      overdue: actions.filter((a) => a.effectiveStatus === 'Overdue').length,
    };

    if (req.query.actionStatus && req.query.actionStatus !== 'ALL') {
      actions = actions.filter((a) => a.effectiveStatus === req.query.actionStatus);
    }

    res.json({ success: true, summary, actions });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateActionStatus = async (req, res) => {
  try {
    const ActionModel = getCommitteeMeetingActionModel(req.companyDb);
    const actor = getActor(req);
    const action = await ActionModel.findById(req.params.actionId);
    if (!action || action.isDeleted) {
      return res.status(404).json({ success: false, message: 'Action item not found.' });
    }
    if (!enforceUnitMatch(action.unitId, req, res)) return;

    const { actionStatus, completionRemarks } = req.body;
    if (actionStatus) {
      action.actionStatus = actionStatus;
      if (actionStatus === 'Completed') {
        action.completedAt = new Date();
      }
    }
    if (completionRemarks !== undefined) {
      action.completionRemarks = String(completionRemarks).trim();
    }
    if (req.file && req.file.buffer) {
      const photo = extractPhotoFromFile(req.file, 'Completion Proof', actor.name);
      if (photo) {
        action.completionProof = {
          fileName: photo.fileName,
          mimeType: photo.mimeType,
          size: photo.size,
          dataUrl: photo.dataUrl,
        };
      }
    }

    action.updatedBy = actor.id;
    action.updatedByName = actor.name;
    await action.save();

    res.json({
      success: true,
      action: { ...action.toObject(), effectiveStatus: computeEffectiveActionStatus(action) },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ==========================================
// 6. REPORTS DATA (Individual, Monthly, Committee-wise, Pending Actions)
// ==========================================
exports.getReports = async (req, res) => {
  try {
    const MeetingModel = getCommitteeMeetingModel(req.companyDb);
    const ActionModel = getCommitteeMeetingActionModel(req.companyDb);
    const filter = buildUnitFilter(req);

    const { reportType } = req.params;
    if (reportType === 'monthly') {
      const year = Number(req.query.year) || new Date().getFullYear();
      const month = req.query.month ? Number(req.query.month) : null;
      const meetings = await MeetingModel.find(filter).select('-photographs.dataUrl').sort({ meetingDate: -1 }).lean();
      const filtered = meetings.filter((m) => {
        const d = new Date(m.meetingDate);
        return d.getFullYear() === year && (month ? d.getMonth() + 1 === month : true);
      });
      return res.json({ success: true, reportType: 'monthly', rows: filtered });
    }

    if (reportType === 'committee-wise') {
      const meetings = await MeetingModel.find(filter).select('-photographs.dataUrl').lean();
      const map = {};
      meetings.forEach((m) => {
        if (!map[m.committeeName]) {
          map[m.committeeName] = {
            committeeName: m.committeeName,
            totalMeetings: 0,
            completed: 0,
            scheduled: 0,
            cancelled: 0,
            totalParticipants: 0,
          };
        }
        map[m.committeeName].totalMeetings += 1;
        if (m.status === 'Completed') map[m.committeeName].completed += 1;
        if (m.status === 'Scheduled') map[m.committeeName].scheduled += 1;
        if (m.status === 'Cancelled') map[m.committeeName].cancelled += 1;
        map[m.committeeName].totalParticipants += m.participants?.length || 0;
      });
      return res.json({ success: true, reportType: 'committee-wise', rows: Object.values(map) });
    }

    if (reportType === 'pending-actions') {
      const raw = await ActionModel.find(filter).select('-completionProof.dataUrl').sort({ targetCompletionDate: 1 }).lean();
      const pending = raw
        .map((a) => ({ ...a, effectiveStatus: computeEffectiveActionStatus(a) }))
        .filter((a) => a.effectiveStatus !== 'Completed');
      return res.json({ success: true, reportType: 'pending-actions', rows: pending });
    }

    res.status(400).json({ success: false, message: `Unknown report type '${reportType}'.` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
