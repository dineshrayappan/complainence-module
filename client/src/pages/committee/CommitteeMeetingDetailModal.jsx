import React, { useState } from 'react';
import { X, Download, Calendar, MapPin, Users, Camera, CheckCircle2 } from 'lucide-react';
import {
  MEETING_STATUS_STYLES,
  ACTION_STATUS_STYLES,
  generateIndividualMeetingPdf,
} from '../../services/committeeApi';
import { useCompany } from '../../context/CompanyContext';

export default function CommitteeMeetingDetailModal({ meeting, actions = [], onClose }) {
  const { companyName } = useCompany();
  const [lightboxPhoto, setLightboxPhoto] = useState(null);

  if (!meeting) return null;

  const completedWithProof = actions.filter((a) => a.actionStatus === 'Completed' || a.completionProof?.dataUrl || a.completionRemarks);

  return (
    <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
                {meeting.meetingId}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${MEETING_STATUS_STYLES[meeting.status] || ''}`}>
                {meeting.status}
              </span>
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white mt-1">
              {meeting.committeeName} — {meeting.meetingTitle}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => generateIndividualMeetingPdf(meeting, actions, companyName || 'Compliance Organization')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
            >
              <Download className="w-3.5 h-3.5" /> Download PDF
            </button>
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6 text-xs">
          {/* 1. Meeting Information */}
          <section className="space-y-2">
            <h3 className="font-bold text-indigo-600 uppercase tracking-wider">1. Meeting Information</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-800 p-3.5 rounded-xl border">
              <div>
                <div className="text-slate-400 text-[10px]">Date & Time</div>
                <div className="font-semibold flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                  {new Date(meeting.meetingDate).toLocaleDateString()} ({meeting.startTime}{meeting.endTime ? ` - ${meeting.endTime}` : ''})
                </div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px]">Location</div>
                <div className="font-semibold flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-rose-500" /> {meeting.location}
                </div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px]">Coordinator</div>
                <div className="font-semibold">{meeting.coordinatorName}</div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px]">Department / Unit</div>
                <div className="font-semibold">{meeting.department} ({meeting.unitId})</div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px]">Meeting Type</div>
                <div className="font-semibold">{meeting.meetingType || 'Regular Review'}</div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px]">Reference No.</div>
                <div className="font-semibold">{meeting.referenceNumber || 'N/A'}</div>
              </div>
            </div>
          </section>

          {/* 2. Committee Members & Attendance */}
          <section className="space-y-2">
            <h3 className="font-bold text-indigo-600 uppercase tracking-wider flex items-center gap-1.5">
              <Users className="w-4 h-4" /> 2. Committee Members & Attendance ({meeting.participants?.length || 0})
            </h3>
            <div className="overflow-x-auto border rounded-xl">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-600 border-b">
                  <tr>
                    <th className="p-2.5">Name</th>
                    <th className="p-2.5">Employee ID</th>
                    <th className="p-2.5">Department</th>
                    <th className="p-2.5">Designation</th>
                    <th className="p-2.5">Attendance</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(meeting.participants || []).map((p, idx) => (
                    <tr key={idx}>
                      <td className="p-2.5 font-medium">{p.employeeName}</td>
                      <td className="p-2.5 font-mono">{p.employeeId || '—'}</td>
                      <td className="p-2.5">{p.department || '—'}</td>
                      <td className="p-2.5">{p.designation || '—'}</td>
                      <td className="p-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            p.attendanceStatus === 'Present'
                              ? 'bg-emerald-50 text-emerald-700'
                              : p.attendanceStatus === 'Absent'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {p.attendanceStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {!meeting.participants?.length && (
                    <tr><td colSpan={5} className="p-3 text-center text-slate-400">No participants recorded.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* 3. Meeting Photographs Gallery */}
          <section className="space-y-2">
            <h3 className="font-bold text-indigo-600 uppercase tracking-wider flex items-center gap-1.5">
              <Camera className="w-4 h-4" /> 3. Meeting Photographs Gallery ({meeting.photographs?.length || 0})
            </h3>
            {meeting.photographs?.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {meeting.photographs.map((photo) => (
                  <div
                    key={photo.photoId}
                    onClick={() => setLightboxPhoto(photo)}
                    className="border rounded-xl overflow-hidden cursor-pointer hover:shadow-md transition-shadow bg-slate-50"
                  >
                    <img src={photo.dataUrl} alt={photo.caption || 'Meeting'} className="w-full h-32 object-cover" />
                    <div className="p-2 text-[11px] text-slate-700 truncate">
                      {photo.caption || photo.fileName}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-slate-400">No meeting photographs uploaded.</p>
            )}
          </section>

          {/* 4. Meeting Agenda */}
          <section className="space-y-2">
            <h3 className="font-bold text-indigo-600 uppercase tracking-wider">4. Meeting Agenda</h3>
            {meeting.agenda?.length > 0 ? (
              <div className="space-y-2">
                {meeting.agenda.map((a, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-slate-50 border space-y-1">
                    <div className="font-bold text-slate-900">{idx + 1}. {a.title}</div>
                    {a.description && <div className="text-slate-600">{a.description}</div>}
                    <div className="text-[11px] text-slate-500">
                      Presented By: <strong>{a.presentedBy || '—'}</strong> | Notes: {a.discussionNotes || '—'}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-slate-400">No agenda items recorded.</p>
            )}
          </section>

          {/* 5 & 6. Discussion Points & Decisions Taken */}
          <section className="space-y-2">
            <h3 className="font-bold text-indigo-600 uppercase tracking-wider">
              5 & 6. Discussion Points & Decisions Taken
            </h3>
            {meeting.discussionsAndDecisions?.length > 0 ? (
              <div className="overflow-x-auto border rounded-xl">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b">
                    <tr>
                      <th className="p-2.5">Discussion Topic</th>
                      <th className="p-2.5">Key Discussion Details</th>
                      <th className="p-2.5">Decision Taken</th>
                      <th className="p-2.5">Responsible</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {meeting.discussionsAndDecisions.map((d, idx) => (
                      <tr key={idx}>
                        <td className="p-2.5 font-semibold">{d.topic}</td>
                        <td className="p-2.5">{d.keyDetails || '—'}</td>
                        <td className="p-2.5 font-medium text-emerald-800">{d.decisionTaken}</td>
                        <td className="p-2.5">{d.responsibleDepartment} / {d.responsiblePerson}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-slate-400">No discussions or decisions recorded.</p>
            )}
          </section>

          {/* 7. Action Plan & Follow-up */}
          <section className="space-y-2">
            <h3 className="font-bold text-emerald-600 uppercase tracking-wider">
              7. Action Plan & Follow-up ({actions.length})
            </h3>
            <div className="overflow-x-auto border rounded-xl">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-600 border-b">
                  <tr>
                    <th className="p-2.5">Action ID</th>
                    <th className="p-2.5">Description</th>
                    <th className="p-2.5">Assigned To</th>
                    <th className="p-2.5">Target Date</th>
                    <th className="p-2.5">Priority</th>
                    <th className="p-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {actions.map((a) => (
                    <tr key={a._id}>
                      <td className="p-2.5 font-mono">{a.actionId}</td>
                      <td className="p-2.5">{a.actionDescription}</td>
                      <td className="p-2.5">{a.assignedPerson} ({a.assignedDepartment})</td>
                      <td className="p-2.5">{new Date(a.targetCompletionDate).toLocaleDateString()}</td>
                      <td className="p-2.5">{a.priority}</td>
                      <td className="p-2.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${ACTION_STATUS_STYLES[a.effectiveStatus || a.actionStatus] || ''}`}>
                          {a.effectiveStatus || a.actionStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {!actions.length && (
                    <tr><td colSpan={6} className="p-3 text-center text-slate-400">No action items linked.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* 8. Completion Evidence */}
          <section className="space-y-2">
            <h3 className="font-bold text-emerald-600 uppercase tracking-wider flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> 8. Completion Evidence
            </h3>
            {completedWithProof.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {completedWithProof.map((a) => (
                  <div key={a._id} className="p-3 rounded-xl border bg-emerald-50/40 space-y-2">
                    <div className="font-semibold">{a.actionId}: {a.actionDescription}</div>
                    {a.completionRemarks && <div className="text-slate-600">Remarks: {a.completionRemarks}</div>}
                    {a.completionProof?.dataUrl && (
                      <img src={a.completionProof.dataUrl} alt="Completion Proof" className="h-28 rounded-lg object-cover border" />
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-slate-400">No completion evidence uploaded yet.</p>
            )}
          </section>
        </div>
      </div>

      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 bg-black/80 z-[60] flex flex-col items-center justify-center p-4"
        >
          <img src={lightboxPhoto.dataUrl} alt={lightboxPhoto.caption} className="max-h-[80vh] max-w-full rounded-xl" />
          <p className="text-white text-xs mt-3">{lightboxPhoto.caption || lightboxPhoto.fileName}</p>
        </div>
      )}
    </div>
  );
}
