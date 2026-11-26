/* PresentSir AttendAlert - user interface (plain JavaScript, no framework). */
(function () {
  const db = window.store;
  const MENTOR = 'Prof. Dr. Arvind Menon';
  const TABS = [
    ['dashboard', 'Dashboard'],
    ['attendance', 'Attendance Sheet'],
    ['medical', 'Medical Clearances'],
    ['analytics', 'Analytics'],
    ['logs', 'Logs']
  ];

  const state = {
    role: 'mentor',
    tab: 'dashboard',
    search: '',
    tier: 'ALL',
    subject: 'ALL',
    modal: null,              // { type: 'student' | 'intervention' | 'alert', id }
    portalId: 'STU001',
    whatIfMode: 'attend',
    whatIfN: 8,
    sheet: { subjectId: '', date: today(), topic: '', present: {} }
  };

  // ---------- helpers ----------
  function today() { return new Date().toISOString().slice(0, 10); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(sel) { return document.querySelector(sel); }
  function val(id) { const el = document.getElementById(id); return el ? el.value : ''; }
  function pill(tier) { return '<span class="pill ' + tier.toLowerCase() + '">' + tier + '</span>'; }
  function bar(p, tier) {
    return '<div class="bar"><i class="' + tier.toLowerCase() + '" style="width:' + Math.min(100, p) + '%"></i></div>';
  }
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.hidden = true; }, 2600);
  }
  function fmtDate(iso) { return iso ? String(iso).slice(0, 10) : '-'; }

  // ---------- header ----------
  function header() {
    const tabs = state.role === 'mentor'
      ? TABS.map(function (t) {
          return '<button class="tab ' + (state.tab === t[0] ? 'on' : '') + '" data-act="tab" data-v="' + t[0] + '">' + t[1] + '</button>';
        }).join('')
      : '';
    const students = db.getAllStudents();
    const studentPick = state.role === 'student'
      ? '<select id="portalStudent">' + students.map(function (s) {
          return '<option value="' + s.id + '"' + (s.id === state.portalId ? ' selected' : '') + '>' +
            esc(s.name) + ' (' + esc(s.rollNo) + ') - ' + s.overallPercentage + '%</option>';
        }).join('') + '</select>'
      : '';
    const mentorTools = state.role === 'mentor'
      ? '<button class="btn small" data-act="export">Export CSV</button>'
      : '';
    return '<header class="header"><div class="header-in">' +
      '<div class="brand"><b>PresentSir AttendAlert</b><span>Predictive attendance and early-warning engine (75% rule)</span></div>' +
      '<div class="tabs">' + tabs + '</div>' +
      '<div class="tools">' + studentPick +
      '<div class="seg"><button class="' + (state.role === 'mentor' ? 'on' : '') + '" data-act="role" data-v="mentor">Mentor</button>' +
      '<button class="' + (state.role === 'student' ? 'on' : '') + '" data-act="role" data-v="student">Student Portal</button></div>' +
      mentorTools + '<button class="btn small" data-act="reset">Reset Demo</button></div>' +
      '</div></header>';
  }

  // ---------- dashboard ----------
  function dashboard() {
    const o = db.getDashboardOverview();
    const banner = o.criticalCount
      ? '<div class="banner"><b>' + o.criticalCount + ' students in critical shortage (&lt;65%)</b> &mdash; immediate academic detention intervention required.</div>'
      : '';
    const cards = [
      ['Students', o.totalStudents], ['Average attendance', o.avgAttendance + '%'],
      ['Critical', o.criticalCount], ['Warning', o.warningCount], ['Safe', o.safeCount],
      ['Pending medical requests', o.pendingMedicalCount]
    ].map(function (c) {
      return '<div class="card"><div class="n">' + c[1] + '</div><div class="l">' + c[0] + '</div></div>';
    }).join('');
    const subjects = db.data.subjects.map(function (s) {
      return '<option value="' + s.id + '"' + (state.subject === s.id ? ' selected' : '') + '>' + esc(s.code) + ' ' + esc(s.name) + '</option>';
    }).join('');
    const tiers = ['ALL', 'CRITICAL', 'WARNING', 'SAFE'].map(function (t) {
      return '<option value="' + t + '"' + (state.tier === t ? ' selected' : '') + '>' + (t === 'ALL' ? 'All risk tiers' : t) + '</option>';
    }).join('');
    return banner + '<div class="cards">' + cards + '</div>' +
      '<div class="filters"><input id="search" placeholder="Search by name, roll number or email" value="' + esc(state.search) + '">' +
      '<select id="tier">' + tiers + '</select>' +
      '<select id="subject"><option value="ALL">All subjects (overall)</option>' + subjects + '</select></div>' +
      '<div class="panel tw" id="roster">' + rosterTable() + '</div>';
  }

  function statFor(s) {
    if (state.subject === 'ALL') {
      return { pct: s.overallPercentage, tier: s.overallRiskTier, attended: s.totalAttended, total: s.totalClasses, needed: s.overallClassesNeeded, bunk: s.overallBunkAllowance };
    }
    const b = s.subjectBreakdown.find(function (x) { return x.subjectId === state.subject; });
    return { pct: b.percentage, tier: b.riskTier, attended: b.attended, total: b.totalClasses, needed: b.classesNeeded, bunk: b.bunkAllowance };
  }

  function rosterTable() {
    const q = state.search.toLowerCase().trim();
    const rows = db.getAllStudents()
      .map(function (s) { return { s: s, st: statFor(s) }; })
      .filter(function (r) { return state.tier === 'ALL' || r.st.tier === state.tier; })
      .filter(function (r) {
        return !q || r.s.name.toLowerCase().includes(q) || r.s.rollNo.toLowerCase().includes(q) || r.s.email.toLowerCase().includes(q);
      })
      .sort(function (a, b) { return a.st.pct - b.st.pct; });
    if (!rows.length) return '<p class="muted">No students match these filters.</p>';
    return '<table><thead><tr><th>Roll no</th><th>Student</th><th>Attended</th><th>Attendance</th><th></th><th>Tier</th>' +
      '<th>Classes needed</th><th>Can miss</th><th></th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td>' + esc(r.s.rollNo) + '</td><td>' + esc(r.s.name) + '</td>' +
          '<td>' + r.st.attended + ' / ' + r.st.total + '</td><td><b>' + r.st.pct + '%</b></td><td>' + bar(r.st.pct, r.st.tier) + '</td>' +
          '<td>' + pill(r.st.tier) + '</td><td>' + (r.st.needed || '-') + '</td><td>' + (r.st.tier === 'SAFE' ? r.st.bunk : '-') + '</td>' +
          '<td><button class="btn small" data-act="inspect" data-v="' + r.s.id + '">Inspect</button></td></tr>';
      }).join('') + '</tbody></table>';
  }

  // ---------- attendance sheet ----------
  function attendanceSheet() {
    const subjects = db.data.subjects;
    if (!state.sheet.subjectId) state.sheet.subjectId = subjects[0].id;
    const sub = subjects.find(function (s) { return s.id === state.sheet.subjectId; });
    const students = db.getAllStudents();
    students.forEach(function (s) { if (!(s.id in state.sheet.present)) state.sheet.present[s.id] = true; });
    const opts = subjects.map(function (s) {
      return '<option value="' + s.id + '"' + (s.id === sub.id ? ' selected' : '') + '>' + esc(s.code) + ' ' + esc(s.name) + '</option>';
    }).join('');
    return '<div class="panel"><h2 class="title">Faculty attendance sheet</h2>' +
      '<div class="filters"><select id="sheetSubject">' + opts + '</select>' +
      '<input type="date" id="sheetDate" value="' + esc(state.sheet.date) + '" style="flex:0 0 auto;min-width:0">' +
      '<input id="sheetTopic" placeholder="Topic covered" value="' + esc(state.sheet.topic) + '"></div>' +
      '<p class="muted">Faculty: ' + esc(sub.facultyName) + ' &middot; Room ' + esc(sub.room) + '</p>' +
      '<div class="actions" style="margin:0 0 14px"><button class="btn" data-act="markAll" data-v="1">Mark all present</button>' +
      '<button class="btn" data-act="markAll" data-v="0">Mark all absent</button>' +
      '<span id="sheetCount" class="muted" style="align-self:center"></span>' +
      '<button class="btn primary" data-act="submitSheet" style="margin-left:auto">Submit attendance</button></div>' +
      '<div class="tw"><table><thead><tr><th>Present</th><th>Roll no</th><th>Student</th><th>Now</th><th>If saved</th><th>Tier after</th></tr></thead><tbody id="sheetRows">' +
      sheetRows(sub.id) + '</tbody></table></div></div>';
  }

  function sheetRows(subjectId) {
    return db.getAllStudents().map(function (s) {
      const b = s.subjectBreakdown.find(function (x) { return x.subjectId === subjectId; });
      const present = state.sheet.present[s.id];
      const after = Number((((b.attended + (present ? 1 : 0)) / (b.totalClasses + 1)) * 100).toFixed(1));
      return '<tr><td><input type="checkbox" data-act="toggle" data-v="' + s.id + '"' + (present ? ' checked' : '') + '></td>' +
        '<td>' + esc(s.rollNo) + '</td><td>' + esc(s.name) + '</td><td>' + b.percentage + '%</td>' +
        '<td><b>' + after + '%</b></td><td>' + pill(Calc.classifyRisk(after)) + '</td></tr>';
    }).join('');
  }

  function updateSheetCount() {
    const el = $('#sheetCount');
    if (!el) return;
    const all = Object.keys(state.sheet.present);
    const p = all.filter(function (k) { return state.sheet.present[k]; }).length;
    el.textContent = p + ' present, ' + (all.length - p) + ' absent';
  }

  // ---------- medical ----------
  function medical() {
    const list = db.data.medicalExemptions;
    const rows = list.length ? list.map(function (m) {
      const act = m.status === 'PENDING'
        ? '<button class="btn small primary" data-act="review" data-v="' + m.id + '" data-s="APPROVED">Approve and condonate</button> ' +
          '<button class="btn small" data-act="review" data-v="' + m.id + '" data-s="REJECTED">Reject</button>'
        : '<span class="muted">Reviewed by ' + esc(m.reviewedBy) + '</span>';
      return '<tr><td>' + esc(m.studentName) + '<br><span class="muted">' + esc(m.rollNo) + '</span></td>' +
        '<td>' + esc(m.startDate) + ' to ' + esc(m.endDate) + '</td><td style="white-space:normal;min-width:220px">' + esc(m.reason) +
        '<br><span class="muted">' + esc(m.doctorName) + ', ' + esc(m.hospital) + '</span></td>' +
        '<td>' + pill(m.status) + '</td><td>' + act + '</td></tr>';
    }).join('') : '<tr><td colspan="5" class="muted">No requests yet.</td></tr>';
    return '<div class="panel tw"><h2 class="title">Medical leave clearances</h2>' +
      '<p class="muted">Approving a request turns absences inside the leave dates into EXCUSED and recalculates attendance.</p>' +
      '<table><thead><tr><th>Student</th><th>Leave dates</th><th>Reason</th><th>Status</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  // ---------- analytics ----------
  function analytics() {
    const c = db.getCorrelationData();
    const W = 760, H = 420, L = 50, B = 40, T = 16, R = 16;
    const xmin = 40, xmax = 100, ymin = 0, ymax = 100;
    const sx = function (v) { return L + ((v - xmin) / (xmax - xmin)) * (W - L - R); };
    const sy = function (v) { return H - B - ((v - ymin) / (ymax - ymin)) * (H - B - T); };
    const color = { CRITICAL: '#ef4444', WARNING: '#f59e0b', SAFE: '#22c55e' };
    let g = '';
    [40, 50, 60, 70, 80, 90, 100].forEach(function (v) {
      g += '<line x1="' + sx(v) + '" x2="' + sx(v) + '" y1="' + T + '" y2="' + (H - B) + '" stroke="#334155" stroke-width="0.5"/>' +
        '<text x="' + sx(v) + '" y="' + (H - B + 18) + '" text-anchor="middle">' + v + '%</text>';
    });
    [0, 20, 40, 60, 80, 100].forEach(function (v) {
      g += '<line y1="' + sy(v) + '" y2="' + sy(v) + '" x1="' + L + '" x2="' + (W - R) + '" stroke="#334155" stroke-width="0.5"/>' +
        '<text x="' + (L - 8) + '" y="' + (sy(v) + 4) + '" text-anchor="end">' + v + '</text>';
    });
    const dots = c.dataPoints.map(function (d) {
      return '<circle cx="' + sx(Math.max(xmin, d.attendancePercentage)) + '" cy="' + sy(d.totalPercentage) + '" r="5" fill="' + color[d.riskTier] +
        '" fill-opacity="0.75"><title>' + esc(d.studentName) + ' - ' + esc(d.subjectName) + ': ' + d.attendancePercentage + '% attendance, ' + d.totalPercentage + '% marks</title></circle>';
    }).join('');
    return '<div class="panel"><h2 class="title">Attendance vs exam performance</h2>' +
      '<p><span class="big">r = ' + c.correlationCoefficient + '</span> <span class="muted">&nbsp;' + esc(c.interpretation) +
      ' (Pearson, ' + c.dataPoints.length + ' student-subject records)</span></p>' +
      '<div class="tw"><svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="min-width:560px;max-width:' + W + 'px" role="img" aria-label="Scatter plot of attendance against marks">' +
      g + dots +
      '<text x="' + (L + (W - L - R) / 2) + '" y="' + (H - 4) + '" text-anchor="middle">Attendance %</text>' +
      '<text x="14" y="' + (T + (H - B - T) / 2) + '" transform="rotate(-90 14 ' + (T + (H - B - T) / 2) + ')" text-anchor="middle">Total marks %</text></svg></div>' +
      '<p class="muted">Dot colour shows attendance tier: ' + pill('CRITICAL') + ' ' + pill('WARNING') + ' ' + pill('SAFE') + '</p></div>';
  }

  // ---------- logs ----------
  function logs() {
    const ints = db.data.mentoringInterventions.map(function (m) {
      return '<div class="note"><b>' + esc(m.studentName) + '</b> &middot; ' + pill(m.riskTierAtTime) + ' ' + esc(m.interventionType) +
        ' &middot; <span class="muted">' + fmtDate(m.date) + ' &middot; ' + esc(m.status) + '</span><br>' + esc(m.counselingNotes) +
        (m.actionPlan ? '<br><span class="muted">Plan: ' + esc(m.actionPlan) + '</span>' : '') + '</div>';
    }).join('') || '<p class="muted">No interventions logged yet.</p>';
    const alerts = db.data.alertLogs.map(function (a) {
      return '<div class="note"><b>' + esc(a.subject) + '</b><br><span class="muted">To: ' + esc(a.recipientType) + ' (' + esc(a.studentEmail) + ', ' +
        esc(a.parentEmail) + ') &middot; ' + fmtDate(a.sentAt) + ' &middot; ' + esc(a.status) + '</span></div>';
    }).join('') || '<p class="muted">No warning emails sent yet.</p>';
    return '<div class="row2"><div class="panel"><h2 class="title">Mentoring interventions</h2>' + ints + '</div>' +
      '<div class="panel"><h2 class="title">Warning email outbox (simulated)</h2>' + alerts + '</div></div>';
  }

  // ---------- student portal ----------
  function portal() {
    const s = db.getStudentById(state.portalId);
    const n = Number(state.whatIfN);
    const attended = s.totalAttended + (state.whatIfMode === 'attend' ? n : 0);
    const total = s.totalClasses + n;
    const proj = Number(((attended / total) * 100).toFixed(1));
    const subs = s.subjectBreakdown.map(function (b) {
      const hint = b.classesNeeded > 0
        ? 'Attend the next <b>' + b.classesNeeded + '</b> classes in a row to reach 75%.'
        : 'You can miss <b>' + b.bunkAllowance + '</b> more classes and stay at 75% or above.';
      return '<div class="card"><div class="muted">' + esc(b.code) + '</div><h3>' + esc(b.name) + '</h3>' +
        '<p><span class="n" style="font-size:28px;font-weight:700">' + b.percentage + '%</span> ' + pill(b.riskTier) + '</p>' + bar(b.percentage, b.riskTier) +
        '<p class="muted">' + b.attended + ' of ' + b.totalClasses + ' classes</p><p>' + hint + '</p></div>';
    }).join('');
    const myMed = s.medicalLeaves.map(function (m) {
      return '<div class="note">' + esc(m.startDate) + ' to ' + esc(m.endDate) + ' &middot; ' + esc(m.reason) + ' ' + pill(m.status) + '</div>';
    }).join('') || '<p class="muted">No medical leave requests.</p>';
    return '<div class="row2"><div class="panel"><div class="muted">' + esc(s.name) + ' &middot; ' + esc(s.rollNo) + ' &middot; Mentor: ' + esc(s.mentorName) + '</div>' +
      '<p class="big">' + s.overallPercentage + '%</p><p>' + pill(s.overallRiskTier) + ' ' + s.totalAttended + ' of ' + s.totalClasses + ' classes attended</p>' +
      (s.overallClassesNeeded > 0
        ? '<p>You need <b>' + s.overallClassesNeeded + '</b> consecutive classes without a miss to reach 75% overall.</p>'
        : '<p>You are above 75%. You can miss <b>' + s.overallBunkAllowance + '</b> classes and stay eligible.</p>') + '</div>' +
      '<div class="panel"><h2 class="title">What-if simulator</h2><div class="seg"><button class="' + (state.whatIfMode === 'attend' ? 'on' : '') +
      '" data-act="whatMode" data-v="attend">I attend</button><button class="' + (state.whatIfMode === 'miss' ? 'on' : '') + '" data-act="whatMode" data-v="miss">I miss</button></div>' +
      '<p>The next <b id="whatN">' + n + '</b> classes</p><input type="range" class="slider" id="whatSlider" min="0" max="40" value="' + n + '">' +
      '<p>Projected overall attendance: <span class="big" id="whatOut" style="font-size:36px">' + proj + '%</span> <span id="whatTier">' + pill(Calc.classifyRisk(proj)) + '</span></p></div></div>' +
      '<h2 class="title">Subject breakdown</h2><div class="cards" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">' + subs + '</div>' +
      '<div class="row2"><div class="panel"><h2 class="title">Apply for medical leave</h2>' +
      field('Start date', '<input type="date" id="mStart" value="' + today() + '">') + field('End date', '<input type="date" id="mEnd" value="' + today() + '">') +
      field('Reason', '<input id="mReason" placeholder="e.g. Viral fever">') + field('Doctor', '<input id="mDoctor" placeholder="Doctor name">') +
      field('Hospital or clinic', '<input id="mHospital" placeholder="Hospital name">') +
      '<button class="btn primary" data-act="submitMedical">Submit request</button></div>' +
      '<div class="panel"><h2 class="title">My medical requests</h2>' + myMed + '</div></div>';
  }

  function field(label, input) { return '<div class="field"><label>' + label + '</label>' + input + '</div>'; }

  // ---------- modals ----------
  function modal() {
    const m = state.modal;
    if (!m) return '';
    let body = '';
    if (m.type === 'student') body = studentModal(m.id);
    if (m.type === 'intervention') body = interventionModal(m.id);
    if (m.type === 'alert') body = alertModal(m.id);
    return '<div class="overlay" data-act="overlay"><div class="modal">' + body + '</div></div>';
  }

  function studentModal(id) {
    const s = db.getStudentById(id);
    const rows = s.subjectBreakdown.map(function (b) {
      return '<tr><td>' + esc(b.code) + '</td><td>' + esc(b.name) + '</td><td>' + b.attended + ' / ' + b.totalClasses + '</td><td><b>' + b.percentage + '%</b></td>' +
        '<td>' + pill(b.riskTier) + '</td><td>' + (b.classesNeeded || '-') + '</td><td>' + (b.riskTier === 'SAFE' ? b.bunkAllowance : '-') + '</td></tr>';
    }).join('');
    const worst = s.subjectBreakdown.slice().sort(function (a, b) { return a.percentage - b.percentage; })[0];
    const formula = worst.classesNeeded > 0
      ? '<div class="formula"><b>Recovery maths for ' + esc(worst.code) + '</b><br>needed = ceil((0.75 &times; ' + worst.totalClasses + ' &minus; ' + worst.attended + ') &divide; 0.25) = <b>' + worst.classesNeeded +
        '</b><br>Check: (' + worst.attended + ' + ' + worst.classesNeeded + ') &divide; (' + worst.totalClasses + ' + ' + worst.classesNeeded + ') = ' +
        (((worst.attended + worst.classesNeeded) / (worst.totalClasses + worst.classesNeeded)) * 100).toFixed(1) + '%</div>'
      : '';
    const past = s.interventions.map(function (m) {
      return '<div class="note"><span class="muted">' + fmtDate(m.date) + ' &middot; ' + esc(m.interventionType) + ' &middot; ' + esc(m.status) + '</span><br>' + esc(m.counselingNotes) + '</div>';
    }).join('') || '<p class="muted">No interventions yet.</p>';
    return '<div class="modal-head"><div><h2>' + esc(s.name) + '</h2><div class="muted">' + esc(s.rollNo) + ' &middot; ' + esc(s.email) + ' &middot; Parent: ' + esc(s.parentEmail) + '</div></div>' +
      '<button class="btn small" data-act="close">Close</button></div>' +
      '<p><span class="big" style="font-size:44px">' + s.overallPercentage + '%</span> ' + pill(s.overallRiskTier) + ' &nbsp;' + s.totalAttended + ' of ' + s.totalClasses + ' classes</p>' +
      '<div class="tw"><table><thead><tr><th>Code</th><th>Subject</th><th>Attended</th><th>%</th><th>Tier</th><th>Needed</th><th>Can miss</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      formula + '<h3 style="margin:14px 0 8px">Mentoring history</h3>' + past +
      '<div class="actions"><button class="btn primary" data-act="openIntervention" data-v="' + s.id + '">Log mentoring intervention</button>' +
      '<button class="btn danger" data-act="openAlert" data-v="' + s.id + '">Dispatch warning email</button></div>';
  }

  function interventionModal(id) {
    const s = db.getStudentById(id);
    const types = ['One-on-One Counseling', 'Parent Meeting', 'Academic Support Plan', 'Peer Mentoring'].map(function (t) { return '<option>' + t + '</option>'; }).join('');
    const nextWeek = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
    return '<div class="modal-head"><h2>Log intervention: ' + esc(s.name) + '</h2><button class="btn small" data-act="openStudent" data-v="' + s.id + '">Back</button></div>' +
      field('Type', '<select id="iType">' + types + '</select>') +
      field('Root cause and counselling notes', '<textarea id="iNotes" rows="4" placeholder="What did the student say?"></textarea>') +
      field('Action plan', '<textarea id="iPlan" rows="3" placeholder="What will change?"></textarea>') +
      field('Follow-up date', '<input type="date" id="iNext" value="' + nextWeek + '">') +
      field('Status', '<select id="iStatus"><option>In Progress</option><option>Scheduled</option><option>Resolved</option></select>') +
      '<div class="actions"><button class="btn primary" data-act="saveIntervention" data-v="' + s.id + '">Save intervention</button></div>';
  }

  function alertText(s) {
    return {
      subject: 'ACADEMIC DETENTION WARNING: Attendance shortage (' + s.overallPercentage + '%) - ' + s.name + ' (' + s.rollNo + ')',
      body: 'Dear Parent / Guardian, student ' + s.name + ' (Roll No: ' + s.rollNo + ') has an attendance of ' + s.overallPercentage +
        '% (university minimum: 75%). The student must attend ' + s.overallClassesNeeded + ' consecutive upcoming classes without absence to regain exam eligibility. ' +
        'Please contact ' + s.mentorName + ' for counselling.'
    };
  }

  function alertModal(id) {
    const s = db.getStudentById(id);
    const a = alertText(s);
    const lines = s.subjectBreakdown.map(function (b) {
      return '<li>' + esc(b.code) + ' ' + esc(b.name) + ': ' + b.percentage + '% ' + pill(b.riskTier) + (b.classesNeeded ? ' &mdash; needs ' + b.classesNeeded + ' consecutive classes' : ' &mdash; eligible') + '</li>';
    }).join('');
    return '<div class="modal-head"><h2>Warning email preview</h2><button class="btn small" data-act="openStudent" data-v="' + s.id + '">Back</button></div>' +
      '<div class="note"><b>To:</b> ' + esc(s.email) + ', ' + esc(s.parentEmail) + '<br><b>Subject:</b> ' + esc(a.subject) + '</div>' +
      '<div class="note">' + esc(a.body) + '<ul>' + lines + '</ul></div>' +
      '<p class="muted">Delivery is simulated: the email is recorded in the outbox log and nothing is actually sent.</p>' +
      '<div class="actions"><button class="btn danger" data-act="sendAlert" data-v="' + s.id + '">Send simulated email</button></div>';
  }

  // ---------- render ----------
  function render() {
    let view = '';
    if (state.role === 'student') view = portal();
    else if (state.tab === 'dashboard') view = dashboard();
    else if (state.tab === 'attendance') view = attendanceSheet();
    else if (state.tab === 'medical') view = medical();
    else if (state.tab === 'analytics') view = analytics();
    else view = logs();
    $('#app').innerHTML = header() + '<main>' + view + '</main>' + modal();
    updateSheetCount();
  }

  // ---------- actions ----------
  function exportCsv() {
    const students = db.getAllStudents();
    const subjects = db.data.subjects;
    let csv = 'Roll No,Student Name,Email,Overall Attended,Overall Total,Overall Percentage,Risk Tier,Classes Needed,Can Miss';
    subjects.forEach(function (s) { csv += ',' + s.code + ' Attended,' + s.code + ' Total,' + s.code + ' %,' + s.code + ' Risk'; });
    csv += '\n';
    students.forEach(function (s) {
      csv += '"' + s.rollNo + '","' + s.name + '","' + s.email + '",' + s.totalAttended + ',' + s.totalClasses + ',' + s.overallPercentage + '%,' + s.overallRiskTier + ',' + s.overallClassesNeeded + ',' + s.overallBunkAllowance;
      subjects.forEach(function (sub) {
        const b = s.subjectBreakdown.find(function (x) { return x.subjectId === sub.id; });
        csv += ',' + b.attended + ',' + b.totalClasses + ',' + b.percentage + '%,' + b.riskTier;
      });
      csv += '\n';
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'PresentSir_Attendance_Report.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  const actions = {
    tab: function (v) { state.tab = v; render(); },
    role: function (v) { state.role = v; state.modal = null; render(); },
    reset: function () { db.reset(); state.sheet.present = {}; state.modal = null; render(); toast('Demo data reset'); },
    export: exportCsv,
    inspect: function (v) { state.modal = { type: 'student', id: v }; render(); },
    openStudent: function (v) { state.modal = { type: 'student', id: v }; render(); },
    openIntervention: function (v) { state.modal = { type: 'intervention', id: v }; render(); },
    openAlert: function (v) { state.modal = { type: 'alert', id: v }; render(); },
    close: function () { state.modal = null; render(); },
    saveIntervention: function (v) {
      const s = db.getStudentById(v);
      db.logMentoringIntervention({
        studentId: s.id, studentName: s.name, rollNo: s.rollNo, mentorName: MENTOR,
        riskTierAtTime: s.overallRiskTier, currentPercentage: s.overallPercentage,
        classesNeeded: s.overallClassesNeeded, interventionType: val('iType'),
        counselingNotes: val('iNotes'), actionPlan: val('iPlan'), status: val('iStatus'), nextFollowUpDate: val('iNext')
      });
      state.modal = { type: 'student', id: v };
      render();
      toast('Intervention saved');
    },
    sendAlert: function (v) {
      const s = db.getStudentById(v);
      const a = alertText(s);
      db.logAlert({
        studentId: s.id, studentName: s.name, rollNo: s.rollNo, recipientType: 'BOTH',
        studentEmail: s.email, parentEmail: s.parentEmail, riskTier: s.overallRiskTier,
        attendancePercent: s.overallPercentage, consecutiveClassesNeeded: s.overallClassesNeeded,
        subject: a.subject, bodySnippet: a.body, triggeredBy: 'Mentor Action Hub'
      });
      state.modal = { type: 'student', id: v };
      render();
      toast('Warning email logged (simulated)');
    },
    markAll: function (v) {
      Object.keys(state.sheet.present).forEach(function (k) { state.sheet.present[k] = v === '1'; });
      render();
    },
    toggle: function (v, el) {
      state.sheet.present[v] = el.checked;
      $('#sheetRows').innerHTML = sheetRows(state.sheet.subjectId);
      updateSheetCount();
    },
    submitSheet: function () {
      const sub = db.data.subjects.find(function (s) { return s.id === state.sheet.subjectId; });
      const records = db.getAllStudents().map(function (s) {
        return { studentId: s.id, status: state.sheet.present[s.id] ? 'PRESENT' : 'ABSENT' };
      });
      db.markSessionAttendance({
        subjectId: sub.id, date: state.sheet.date, slot: '09:00 - 10:00 AM',
        topic: state.sheet.topic || 'Regular lecture', records: records, facultyName: sub.facultyName
      });
      state.sheet.present = {};
      state.sheet.topic = '';
      render();
      toast('Attendance saved for ' + sub.code + '. Percentages updated.');
    },
    review: function (v, el) {
      db.reviewMedicalExemption(v, { status: el.getAttribute('data-s'), reviewedBy: MENTOR });
      render();
      toast(el.getAttribute('data-s') === 'APPROVED' ? 'Approved. Absences are now excused.' : 'Request rejected');
    },
    whatMode: function (v) { state.whatIfMode = v; render(); },
    submitMedical: function () {
      const s = db.getStudentById(state.portalId);
      if (!val('mReason').trim()) { toast('Please enter a reason'); return; }
      db.submitMedicalExemption({
        studentId: s.id, studentName: s.name, rollNo: s.rollNo, startDate: val('mStart'), endDate: val('mEnd'),
        sessionsAffectedCount: 1, reason: val('mReason'), doctorName: val('mDoctor'), hospital: val('mHospital')
      });
      render();
      toast('Medical leave request submitted');
    },
    overlay: function () {}
  };

  document.addEventListener('click', function (e) {
    const el = e.target.closest('[data-act]');
    if (!el || el.tagName === 'INPUT' && el.type === 'checkbox') return;
    if (el.getAttribute('data-act') === 'overlay') {
      if (e.target === el) actions.close();
      return;
    }
    const fn = actions[el.getAttribute('data-act')];
    if (fn) fn(el.getAttribute('data-v'), el);
  });

  document.addEventListener('change', function (e) {
    const t = e.target;
    if (t.getAttribute && t.getAttribute('data-act') === 'toggle') { actions.toggle(t.getAttribute('data-v'), t); return; }
    if (t.id === 'tier') { state.tier = t.value; $('#roster').innerHTML = rosterTable(); }
    if (t.id === 'subject') { state.subject = t.value; $('#roster').innerHTML = rosterTable(); }
    if (t.id === 'portalStudent') { state.portalId = t.value; render(); }
    if (t.id === 'sheetSubject') { state.sheet.subjectId = t.value; render(); }
    if (t.id === 'sheetDate') state.sheet.date = t.value;
  });

  document.addEventListener('input', function (e) {
    const t = e.target;
    if (t.id === 'search') { state.search = t.value; $('#roster').innerHTML = rosterTable(); }
    if (t.id === 'sheetTopic') state.sheet.topic = t.value;
    if (t.id === 'whatSlider') {
      state.whatIfN = Number(t.value);
      const s = db.getStudentById(state.portalId);
      const n = state.whatIfN;
      const proj = Number((((s.totalAttended + (state.whatIfMode === 'attend' ? n : 0)) / (s.totalClasses + n)) * 100).toFixed(1));
      $('#whatN').textContent = n;
      $('#whatOut').textContent = proj + '%';
      $('#whatTier').innerHTML = pill(Calc.classifyRisk(proj));
    }
  });

  render();
})();
