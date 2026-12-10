import React, { useState, useEffect } from 'react';
import {
  X,
  Plus,
  Trash2,
  Camera,
  Upload,
  Users,
  Calendar,
  ListChecks,
  MessageSquare,
  ClipboardCheck,
} from 'lucide-react';
import { committeeApi } from '../../services/committeeApi';
import { userService, departmentService } from '../../services/api';
import { useUnit } from '../../context/UnitContext';

export default function CommitteeMeetingFormModal({ isOpen, onClose, onSaved, editingMeeting = null }) {
  const { activeUnitId } = useUnit();
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const today = new Date().toISOString().split('T')[0];
  const [basic, setBasic] = useState({
    unitId: activeUnitId && activeUnitId !== 'BOTH' ? activeUnitId : 'UNIT-1',
    committeeName: '',
    meetingTitle: '',
    meetingType: 'Regular Review',
    meetingDate: today,
    startTime: '10:00',
    endTime: '11:00',
    location: '',
    coordinatorName: '',
    coordinatorId: '',
    department: '',
    referenceNumber: '',
    status: 'Scheduled',
  });

  const [participants, setParticipants] = useState([]);
  const [photos, setPhotos] = useState([]); // { photoId?, file?, dataUrl, caption, fileName, isExisting? }
  const [agenda, setAgenda] = useState([]);
  const [discussions, setDiscussions] = useState([]);
  const [actionItems, setActionItems] = useState([]);

  useEffect(() => {
    if (!isOpen) return;
    userService.getAllUsers().then((r) => setUsers(r.data?.users || r.data || [])).catch(() => {});
    departmentService.getDepartments().then((r) => setDepartments(r.data?.departments || [])).catch(() => {});

    if (editingMeeting) {
      setBasic({
        unitId: editingMeeting.unitId || 'UNIT-1',
        committeeName: editingMeeting.committeeName || '',
        meetingTitle: editingMeeting.meetingTitle || '',
        meetingType: editingMeeting.meetingType || 'Regular Review',
        meetingDate: editingMeeting.meetingDate ? new Date(editingMeeting.meetingDate).toISOString().split('T')[0] : today,
        startTime: editingMeeting.startTime || '10:00',
        endTime: editingMeeting.endTime || '',
        location: editingMeeting.location || '',
        coordinatorName: editingMeeting.coordinatorName || '',
        coordinatorId: editingMeeting.coordinatorId || '',
        department: editingMeeting.department || '',
        referenceNumber: editingMeeting.referenceNumber || '',
        status: editingMeeting.status || 'Scheduled',
      });
      setParticipants(editingMeeting.participants || []);
      setPhotos((editingMeeting.photographs || []).map((p) => ({ ...p, isExisting: true })));
      setAgenda(editingMeeting.agenda || []);
      setDiscussions(editingMeeting.discussionsAndDecisions || []);
      setActionItems([]);
    }
  }, [isOpen, editingMeeting]);

  if (!isOpen) return null;

  const handlePhotoFiles = (fileList) => {
    Array.from(fileList || []).forEach((file) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        setPhotos((prev) => [
          ...prev,
          {
            file,
            fileName: file.name,
            mimeType: file.type,
            dataUrl: e.target.result,
            caption: '',
            isExisting: false,
          },
        ]);
      };
      reader.readAsDataURL(file);
    });
  };

  const handleAddEmployeeParticipant = (userId) => {
    const u = users.find((x) => (x._id || x.id) === userId);
    if (!u) return;
    if (participants.some((p) => p.employeeId === u.employeeId)) return;
    setParticipants((prev) => [
      ...prev,
      {
        employeeName: u.name,
        employeeId: u.employeeId || '',
        department: u.department || '',
        designation: u.designation || u.role || '',
        attendanceStatus: 'Present',
      },
    ]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!basic.committeeName || !basic.meetingTitle || !basic.location || !basic.coordinatorName || !basic.department) {
      setError('Please fill all required Basic Meeting Details.');
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(basic).forEach(([k, v]) => fd.append(k, v));
      fd.append('participants', JSON.stringify(participants));
      fd.append('agenda', JSON.stringify(agenda));
      fd.append('discussionsAndDecisions', JSON.stringify(discussions));
      fd.append('actionItems', JSON.stringify(actionItems));

      const existingPhotos = photos.filter((p) => p.isExisting);
      const newPhotos = photos.filter((p) => !p.isExisting && p.file);
      if (editingMeeting) {
        fd.append('retainedPhotoIds', JSON.stringify(existingPhotos.map((p) => p.photoId)));
        fd.append('photographs', JSON.stringify(existingPhotos));
      }
      fd.append('photoCaptions', JSON.stringify(newPhotos.map((p) => p.caption || '')));
      newPhotos.forEach((p) => fd.append('photos', p.file));

      if (editingMeeting) {
        await committeeApi.updateMeeting(editingMeeting._id, fd);
      } else {
        await committeeApi.createMeeting(fd);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save committee meeting.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Calendar className="w-5 h-5 text-indigo-600" />
            {editingMeeting ? `Edit Meeting — ${editingMeeting.meetingId}` : 'Schedule / Add Committee Meeting'}
          </h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-6 text-xs">
          {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700">{error}</div>}

          {/* A. Basic Meeting Details */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-600">A. Basic Meeting Details</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                required
                placeholder="Committee Name * (e.g. Safety Committee)"
                value={basic.committeeName}
                onChange={(e) => setBasic({ ...basic, committeeName: e.target.value })}
                className="px-3 py-2 rounded-lg border bg-slate-50"
              />
              <input
                type="text"
                required
                placeholder="Meeting Title *"
                value={basic.meetingTitle}
                onChange={(e) => setBasic({ ...basic, meetingTitle: e.target.value })}
                className="sm:col-span-2 px-3 py-2 rounded-lg border bg-slate-50"
              />
              <input
                type="text"
                placeholder="Meeting Type (e.g. Monthly Audit)"
                value={basic.meetingType}
                onChange={(e) => setBasic({ ...basic, meetingType: e.target.value })}
                className="px-3 py-2 rounded-lg border bg-slate-50"
              />
              <input
                type="date"
                required
                value={basic.meetingDate}
                onChange={(e) => setBasic({ ...basic, meetingDate: e.target.value })}
                className="px-3 py-2 rounded-lg border bg-slate-50"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="time"
                  required
                  value={basic.startTime}
                  onChange={(e) => setBasic({ ...basic, startTime: e.target.value })}
                  className="px-2 py-2 rounded-lg border bg-slate-50"
                />
                <input
                  type="time"
                  value={basic.endTime}
                  onChange={(e) => setBasic({ ...basic, endTime: e.target.value })}
                  className="px-2 py-2 rounded-lg border bg-slate-50"
                />
              </div>
              <input
                type="text"
                required
                placeholder="Meeting Location *"
                value={basic.location}
                onChange={(e) => setBasic({ ...basic, location: e.target.value })}
                className="px-3 py-2 rounded-lg border bg-slate-50"
              />
              <input
                type="text"
                required
                placeholder="Meeting Coordinator *"
                value={basic.coordinatorName}
                onChange={(e) => setBasic({ ...basic, coordinatorName: e.target.value })}
                className="px-3 py-2 rounded-lg border bg-slate-50"
              />
              <select
                required
                value={basic.department}
                onChange={(e) => setBasic({ ...basic, department: e.target.value })}
                className="px-3 py-2 rounded-lg border bg-slate-50"
              >
                <option value="">Select Department *</option>
                {departments.map((d) => (
                  <option key={d._id || d.name} value={d.name}>{d.name}</option>
                ))}
                <option value="All Departments">All Departments</option>
              </select>
              <input
                type="text"
                placeholder="Reference Number"
                value={basic.referenceNumber}
                onChange={(e) => setBasic({ ...basic, referenceNumber: e.target.value })}
                className="px-3 py-2 rounded-lg border bg-slate-50"
              />
              <select
                value={basic.status}
                onChange={(e) => setBasic({ ...basic, status: e.target.value })}
                className="px-3 py-2 rounded-lg border bg-slate-50"
              >
                <option value="Scheduled">Scheduled</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </section>

          {/* B. Meeting Participants */}
          <section className="space-y-3 pt-3 border-t">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-600 flex items-center gap-1.5">
                <Users className="w-4 h-4" /> B. Meeting Participants ({participants.length})
              </h3>
              <div className="flex gap-2">
                <select
                  onChange={(e) => {
                    if (e.target.value) handleAddEmployeeParticipant(e.target.value);
                    e.target.value = '';
                  }}
                  className="px-2.5 py-1.5 rounded-lg border bg-slate-50"
                >
                  <option value="">+ Add Existing Employee</option>
                  {users.map((u) => (
                    <option key={u._id || u.id} value={u._id || u.id}>
                      {u.name} ({u.employeeId}) — {u.department}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setParticipants((prev) => [
                      ...prev,
                      { employeeName: '', employeeId: '', department: '', designation: '', attendanceStatus: 'Present' },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" /> Manual Row
                </button>
              </div>
            </div>
            {participants.map((p, idx) => (
              <div key={idx} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center bg-slate-50 p-2 rounded-lg">
                <input
                  type="text"
                  placeholder="Employee Name"
                  value={p.employeeName}
                  onChange={(e) => {
                    const next = [...participants];
                    next[idx].employeeName = e.target.value;
                    setParticipants(next);
                  }}
                  className="px-2 py-1.5 rounded border bg-white"
                />
                <input
                  type="text"
                  placeholder="Emp ID"
                  value={p.employeeId}
                  onChange={(e) => {
                    const next = [...participants];
                    next[idx].employeeId = e.target.value;
                    setParticipants(next);
                  }}
                  className="px-2 py-1.5 rounded border bg-white"
                />
                <input
                  type="text"
                  placeholder="Department"
                  value={p.department}
                  onChange={(e) => {
                    const next = [...participants];
                    next[idx].department = e.target.value;
                    setParticipants(next);
                  }}
                  className="px-2 py-1.5 rounded border bg-white"
                />
                <input
                  type="text"
                  placeholder="Designation"
                  value={p.designation}
                  onChange={(e) => {
                    const next = [...participants];
                    next[idx].designation = e.target.value;
                    setParticipants(next);
                  }}
                  className="px-2 py-1.5 rounded border bg-white"
                />
                <select
                  value={p.attendanceStatus}
                  onChange={(e) => {
                    const next = [...participants];
                    next[idx].attendanceStatus = e.target.value;
                    setParticipants(next);
                  }}
                  className="px-2 py-1.5 rounded border bg-white"
                >
                  <option value="Present">Present</option>
                  <option value="Absent">Absent</option>
                  <option value="Leave">Leave</option>
                </select>
                <button
                  type="button"
                  onClick={() => setParticipants(participants.filter((_, i) => i !== idx))}
                  className="text-rose-600 justify-self-end px-2"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </section>

          {/* C. Meeting Photographs */}
          <section className="space-y-3 pt-3 border-t">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-600 flex items-center gap-1.5">
                <Camera className="w-4 h-4" /> C. Meeting Photographs ({photos.length})
              </h3>
              <div className="flex gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold cursor-pointer hover:bg-indigo-100">
                  <Upload className="w-3.5 h-3.5" /> Upload Photos
                  <input type="file" multiple accept="image/*" className="hidden" onChange={(e) => handlePhotoFiles(e.target.files)} />
                </label>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold cursor-pointer hover:bg-emerald-100">
                  <Camera className="w-3.5 h-3.5" /> Mobile Camera
                  <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => handlePhotoFiles(e.target.files)} />
                </label>
              </div>
            </div>
            {photos.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {photos.map((p, idx) => (
                  <div key={idx} className="border rounded-xl p-2 bg-slate-50 space-y-2">
                    <img src={p.dataUrl} alt={p.caption || 'Meeting'} className="w-full h-32 object-cover rounded-lg" />
                    <input
                      type="text"
                      placeholder="Add photo caption..."
                      value={p.caption || ''}
                      onChange={(e) => {
                        const next = [...photos];
                        next[idx].caption = e.target.value;
                        setPhotos(next);
                      }}
                      className="w-full px-2 py-1 rounded border bg-white text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() => setPhotos(photos.filter((_, i) => i !== idx))}
                      className="text-rose-600 text-[11px] font-semibold flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" /> Remove Photo
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* D. Meeting Agenda */}
          <section className="space-y-3 pt-3 border-t">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-600 flex items-center gap-1.5">
                <ListChecks className="w-4 h-4" /> D. Meeting Agenda ({agenda.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  setAgenda((prev) => [
                    ...prev,
                    { agendaId: `AGD-${Date.now()}`, title: '', description: '', presentedBy: '', discussionNotes: '' },
                  ])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Add Agenda Point
              </button>
            </div>
            {agenda.map((a, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-4 gap-2 bg-slate-50 p-2.5 rounded-lg">
                <input
                  type="text"
                  placeholder="Agenda Title"
                  value={a.title}
                  onChange={(e) => {
                    const next = [...agenda];
                    next[idx].title = e.target.value;
                    setAgenda(next);
                  }}
                  className="px-2 py-1.5 rounded border bg-white"
                />
                <input
                  type="text"
                  placeholder="Description"
                  value={a.description}
                  onChange={(e) => {
                    const next = [...agenda];
                    next[idx].description = e.target.value;
                    setAgenda(next);
                  }}
                  className="px-2 py-1.5 rounded border bg-white"
                />
                <input
                  type="text"
                  placeholder="Presented By"
                  value={a.presentedBy}
                  onChange={(e) => {
                    const next = [...agenda];
                    next[idx].presentedBy = e.target.value;
                    setAgenda(next);
                  }}
                  className="px-2 py-1.5 rounded border bg-white"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Discussion Notes"
                    value={a.discussionNotes}
                    onChange={(e) => {
                      const next = [...agenda];
                      next[idx].discussionNotes = e.target.value;
                      setAgenda(next);
                    }}
                    className="flex-1 px-2 py-1.5 rounded border bg-white"
                  />
                  <button type="button" onClick={() => setAgenda(agenda.filter((_, i) => i !== idx))} className="text-rose-600">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </section>

          {/* E. Discussions & Decisions */}
          <section className="space-y-3 pt-3 border-t">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-600 flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4" /> E. Discussions & Decisions ({discussions.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  setDiscussions((prev) => [
                    ...prev,
                    { recordId: `DEC-${Date.now()}`, topic: '', keyDetails: '', decisionTaken: '', responsibleDepartment: '', responsiblePerson: '' },
                  ])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Add Discussion & Decision
              </button>
            </div>
            {discussions.map((d, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-5 gap-2 bg-slate-50 p-2.5 rounded-lg">
                <input
                  type="text"
                  placeholder="Discussion Topic"
                  value={d.topic}
                  onChange={(e) => {
                    const next = [...discussions];
                    next[idx].topic = e.target.value;
                    setDiscussions(next);
                  }}
                  className="px-2 py-1.5 rounded border bg-white"
                />
                <input
                  type="text"
                  placeholder="Key Discussion Details"
                  value={d.keyDetails}
                  onChange={(e) => {
                    const next = [...discussions];
                    next[idx].keyDetails = e.target.value;
                    setDiscussions(next);
                  }}
                  className="px-2 py-1.5 rounded border bg-white"
                />
                <input
                  type="text"
                  placeholder="Decision Taken *"
                  value={d.decisionTaken}
                  onChange={(e) => {
                    const next = [...discussions];
                    next[idx].decisionTaken = e.target.value;
                    setDiscussions(next);
                  }}
                  className="px-2 py-1.5 rounded border bg-white"
                />
                <input
                  type="text"
                  placeholder="Responsible Dept"
                  value={d.responsibleDepartment}
                  onChange={(e) => {
                    const next = [...discussions];
                    next[idx].responsibleDepartment = e.target.value;
                    setDiscussions(next);
                  }}
                  className="px-2 py-1.5 rounded border bg-white"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Responsible Person"
                    value={d.responsiblePerson}
                    onChange={(e) => {
                      const next = [...discussions];
                      next[idx].responsiblePerson = e.target.value;
                      setDiscussions(next);
                    }}
                    className="flex-1 px-2 py-1.5 rounded border bg-white"
                  />
                  <button type="button" onClick={() => setDiscussions(discussions.filter((_, i) => i !== idx))} className="text-rose-600">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </section>

          {/* F. Action Plan / Follow-up */}
          <section className="space-y-3 pt-3 border-t">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-600 flex items-center gap-1.5">
                <ClipboardCheck className="w-4 h-4" /> F. Action Plan / Follow-up ({actionItems.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  setActionItems((prev) => [
                    ...prev,
                    {
                      actionDescription: '',
                      assignedDepartment: basic.department || '',
                      assignedPerson: '',
                      targetCompletionDate: today,
                      priority: 'Medium',
                      actionStatus: 'Open',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Add Action Item
              </button>
            </div>
            {actionItems.map((act, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-6 gap-2 bg-emerald-50/50 p-2.5 rounded-lg border border-emerald-100">
                <input
                  type="text"
                  placeholder="Action Description *"
                  value={act.actionDescription}
                  onChange={(e) => {
                    const next = [...actionItems];
                    next[idx].actionDescription = e.target.value;
                    setActionItems(next);
                  }}
                  className="sm:col-span-2 px-2 py-1.5 rounded border bg-white"
                />
                <input
                  type="text"
                  placeholder="Assigned Dept"
                  value={act.assignedDepartment}
                  onChange={(e) => {
                    const next = [...actionItems];
                    next[idx].assignedDepartment = e.target.value;
                    setActionItems(next);
                  }}
                  className="px-2 py-1.5 rounded border bg-white"
                />
                <input
                  type="text"
                  placeholder="Assigned Person *"
                  value={act.assignedPerson}
                  onChange={(e) => {
                    const next = [...actionItems];
                    next[idx].assignedPerson = e.target.value;
                    setActionItems(next);
                  }}
                  className="px-2 py-1.5 rounded border bg-white"
                />
                <input
                  type="date"
                  value={act.targetCompletionDate}
                  onChange={(e) => {
                    const next = [...actionItems];
                    next[idx].targetCompletionDate = e.target.value;
                    setActionItems(next);
                  }}
                  className="px-2 py-1.5 rounded border bg-white"
                />
                <div className="flex gap-2">
                  <select
                    value={act.priority}
                    onChange={(e) => {
                      const next = [...actionItems];
                      next[idx].priority = e.target.value;
                      setActionItems(next);
                    }}
                    className="flex-1 px-2 py-1.5 rounded border bg-white"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                  </select>
                  <button type="button" onClick={() => setActionItems(actionItems.filter((_, i) => i !== idx))} className="text-rose-600">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </section>

          <div className="flex justify-end gap-3 pt-4 border-t">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border font-semibold">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingMeeting ? 'Update Meeting' : 'Save Committee Meeting'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
