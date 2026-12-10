import api from './api';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export const committeeApi = {
  getDashboard: () => api.get('/committee-meetings/dashboard'),
  getMeetings: (params) => api.get('/committee-meetings', { params }),
  getMeetingById: (id) => api.get(`/committee-meetings/${id}`),
  createMeeting: (formData) => api.post('/committee-meetings', formData),
  updateMeeting: (id, formData) => api.put(`/committee-meetings/${id}`, formData),
  deleteMeeting: (id) => api.delete(`/committee-meetings/${id}`),
  uploadPhotographs: (id, formData) => api.post(`/committee-meetings/${id}/photographs`, formData),
  updateAttendance: (id, attendance) => api.patch(`/committee-meetings/${id}/attendance`, { attendance }),
  getActions: (params) => api.get('/committee-meetings/actions', { params }),
  updateActionStatus: (actionId, formData) => api.patch(`/committee-meetings/actions/${actionId}`, formData),
  getReport: (reportType, params) => api.get(`/committee-meetings/reports/${reportType}`, { params }),
};

export const MEETING_STATUS_STYLES = {
  Scheduled: 'bg-blue-50 text-blue-700 border-blue-200',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const ACTION_STATUS_STYLES = {
  Open: 'bg-slate-100 text-slate-700 border-slate-200',
  'In Progress': 'bg-amber-50 text-amber-700 border-amber-200',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Overdue: 'bg-rose-50 text-rose-700 border-rose-200',
};

/**
 * Generate a professional corporate Individual Committee Meeting PDF report
 * including Meeting Photographs, Participants, Agenda, Discussions, Decisions, and Action Items.
 */
export function generateIndividualMeetingPdf(meeting, actions = [], organizationName = 'Compliance Management Organization') {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Banner
  doc.setFillColor(30, 41, 59);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(organizationName.toUpperCase(), 14, 11);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Committee Meeting Minutes & Compliance Report — ${meeting.meetingId}`, 14, 19);

  doc.setTextColor(15, 23, 42);
  let y = 34;

  // 1. Meeting Information
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('1. Meeting Information', 14, y);
  y += 2;

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42] },
    body: [
      ['Committee Name', meeting.committeeName, 'Meeting Title', meeting.meetingTitle],
      ['Meeting Date', new Date(meeting.meetingDate).toLocaleDateString(), 'Time', `${meeting.startTime}${meeting.endTime ? ` - ${meeting.endTime}` : ''}`],
      ['Location', meeting.location, 'Coordinator', meeting.coordinatorName],
      ['Department', meeting.department, 'Status', meeting.status],
      ['Meeting Type', meeting.meetingType || 'Regular Review', 'Reference No.', meeting.referenceNumber || 'N/A'],
    ],
  });
  y = doc.lastAutoTable.finalY + 8;

  // 2. Participants & Attendance
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('2. Participants & Attendance', 14, y);
  y += 2;
  autoTable(doc, {
    startY: y,
    styles: { fontSize: 8 },
    headStyles: { fillColor: [79, 70, 229] },
    head: [['Employee Name', 'Employee ID', 'Department', 'Designation', 'Attendance']],
    body: (meeting.participants || []).length
      ? meeting.participants.map((p) => [p.employeeName, p.employeeId || '-', p.department || '-', p.designation || '-', p.attendanceStatus])
      : [['No participants recorded', '', '', '', '']],
  });
  y = doc.lastAutoTable.finalY + 8;

  // 3. Agenda
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('3. Meeting Agenda', 14, y);
  y += 2;
  autoTable(doc, {
    startY: y,
    styles: { fontSize: 8 },
    headStyles: { fillColor: [79, 70, 229] },
    head: [['Agenda Title', 'Description', 'Presented By', 'Notes']],
    body: (meeting.agenda || []).length
      ? meeting.agenda.map((a) => [a.title, a.description || '-', a.presentedBy || '-', a.discussionNotes || '-'])
      : [['No agenda items recorded', '', '', '']],
  });
  y = doc.lastAutoTable.finalY + 8;

  // 4. Discussion & Decisions
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('4. Discussions & Decisions Taken', 14, y);
  y += 2;
  autoTable(doc, {
    startY: y,
    styles: { fontSize: 8 },
    headStyles: { fillColor: [79, 70, 229] },
    head: [['Topic', 'Key Discussion Details', 'Decision Taken', 'Responsible Dept / Person']],
    body: (meeting.discussionsAndDecisions || []).length
      ? meeting.discussionsAndDecisions.map((d) => [
          d.topic,
          d.keyDetails || '-',
          d.decisionTaken,
          `${d.responsibleDepartment || '-'} / ${d.responsiblePerson || '-'}`,
        ])
      : [['No discussions/decisions recorded', '', '', '']],
  });
  y = doc.lastAutoTable.finalY + 8;

  // 5. Action Items
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('5. Action Plan & Follow-up', 14, y);
  y += 2;
  autoTable(doc, {
    startY: y,
    styles: { fontSize: 8 },
    headStyles: { fillColor: [16, 185, 129] },
    head: [['Action Description', 'Assigned Dept', 'Responsible Person', 'Target Date', 'Priority', 'Status']],
    body: actions.length
      ? actions.map((a) => [
          a.actionDescription,
          a.assignedDepartment,
          a.assignedPerson,
          new Date(a.targetCompletionDate).toLocaleDateString(),
          a.priority,
          a.effectiveStatus || a.actionStatus,
        ])
      : [['No action items linked to this meeting', '', '', '', '', '']],
  });
  y = doc.lastAutoTable.finalY + 10;

  // 6. Meeting Photographs
  if (meeting.photographs && meeting.photographs.length > 0) {
    if (y > 230) {
      doc.addPage();
      y = 18;
    }
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('6. Meeting Photographs', 14, y);
    y += 5;

    let x = 14;
    const imgW = 85;
    const imgH = 55;
    meeting.photographs.forEach((photo, idx) => {
      if (y + imgH + 14 > 285) {
        doc.addPage();
        y = 18;
        x = 14;
      }
      try {
        const format = (photo.mimeType || '').includes('png') ? 'PNG' : 'JPEG';
        doc.addImage(photo.dataUrl, format, x, y, imgW, imgH);
      } catch (_) {
        doc.rect(x, y, imgW, imgH);
        doc.setFontSize(7);
        doc.text('Image preview unavailable', x + 10, y + 25);
      }
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.text(photo.caption || `Photograph ${idx + 1}`, x, y + imgH + 4, { maxWidth: imgW });

      if (x === 14) {
        x = 110;
      } else {
        x = 14;
        y += imgH + 12;
      }
    });
  }

  doc.save(`${meeting.meetingId}_Meeting_Report.pdf`);
}

export function generateSummaryReportPdf(title, columns, rows, organizationName = 'Compliance Management Organization') {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(`${organizationName} — ${title}`, 14, 15);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 21);

  autoTable(doc, {
    startY: 26,
    head: [columns],
    body: rows,
    styles: { fontSize: 8 },
    headStyles: { fillColor: [30, 41, 59] },
  });

  doc.save(`${title.replace(/\s+/g, '_')}_${Date.now()}.pdf`);
}
