/* =========================================================
   shared.js — Physics Learning Space
   Single script used by ALL pages.
   ========================================================= */

/* ---------------------------------------------------------
   1. CONFIGURATION
   --------------------------------------------------------- */
const firebaseConfig = {
    apiKey: "AIzaSyAcXgj5QdroAULf3an5EpB2lz2IV5EIDH0",
    authDomain: "numberonephysicslearningspace.firebaseapp.com",
    projectId: "numberonephysicslearningspace",
    storageBucket: "numberonephysicslearningspace.firebasestorage.app",
    messagingSenderId: "419651034908",
    appId: "1:419651034908:web:63b41cbb435f15359164d9",
    measurementId: "G-ZZLVL3Q326"
};

const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbzgsk-8tLfMRmllVkzLlia1k9XOGL3phupnwxoSQktAYrPGEc9QWtp7i6AaxZdK0Add/exec";

const SITE_SETTINGS = {
    minAttendance: 75,           // % target shown to students on the attendance page
    lateCountsAsPresent: false   // set to true if "Late" should count towards attendance %
};

/* ---------------------------------------------------------
   2. FIREBASE INITIALISATION
   --------------------------------------------------------- */
let db = null;
let auth = null;

if (typeof firebase !== 'undefined') {
    if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
    db = firebase.firestore();
    if (firebase.auth) auth = firebase.auth();
}

const serverTime = () => firebase.firestore.FieldValue.serverTimestamp();

/* ---------------------------------------------------------
   2b. SEMESTER RULES
   Class 11 → 1,2    Class 12 → 3,4    BSc → 1..8
   --------------------------------------------------------- */
function getSemesterRange(classValue) {
    if (classValue === '11') return [1, 2];
    if (classValue === '12') return [3, 4];
    if (classValue === 'BSc') return [1, 2, 3, 4, 5, 6, 7, 8];
    return [];
}

function isValidSemester(classValue, sem) {
    return getSemesterRange(classValue).includes(Number(sem));
}

function populateSemesterSelect(selectEl, classValue, placeholder) {
    if (!selectEl) return;
    selectEl.innerHTML = '';
    if (placeholder) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = placeholder;
        selectEl.appendChild(opt);
    }
    getSemesterRange(classValue).forEach(sem => {
        const opt = document.createElement('option');
        opt.value = sem;
        opt.textContent = `Semester ${sem}`;
        selectEl.appendChild(opt);
    });
}

/* ---------------------------------------------------------
   3. SHARED UTILITIES
   --------------------------------------------------------- */

/* Escape text before putting it into innerHTML (prevents XSS) */
function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
const esc = escapeHTML;

/* Only allow http(s) links (blocks javascript: URLs) */
function safeUrl(url) {
    const u = String(url || '').trim();
    return /^https?:\/\//i.test(u) ? u : '#';
}

function formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function toBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
    });
}

/* CSV helpers — every cell is quoted so commas/quotes/newlines never break columns */
function csvCell(v) { return `"${String(v ?? '').replace(/"/g, '""')}"`; }
function toCSV(rows) { return rows.map(r => r.map(csvCell).join(',')).join('\r\n'); }

function downloadCSV(csv, filename) {
    // BOM so Excel opens UTF-8 text (names, emoji) correctly
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* Dates — "YYYY-MM-DD" strings are treated as LOCAL dates (not UTC) */
const pad2 = n => String(n).padStart(2, '0');
function todayISO(d = new Date()) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function parseDate(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v.toDate === 'function') {
        const d = v.toDate();
        return isNaN(d) ? null : d;
    }
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
        const [y, m, d] = v.split('-').map(Number);
        return new Date(y, m - 1, d);
    }
    const d = new Date(v);
    return isNaN(d) ? null : d;
}

function formatDate(v, fallback = '—') {
    const d = parseDate(v);
    return d ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : fallback;
}

function sortByName(arr) {
    return arr.sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }));
}

/* Deadline status — an assignment is due until the END of its deadline day */
function deadlineInfo(deadline) {
    const d = parseDate(deadline);
    if (!d) return { date: null, overdue: false, label: 'No deadline', cls: '' };
    const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startDue = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const days = Math.round((startDue - startToday) / 86400000);
    if (now > end) return { date: d, overdue: true, label: `Overdue by ${-days} day${days === -1 ? '' : 's'}`, cls: 'overdue' };
    if (days === 0) return { date: d, overdue: false, label: 'Due today', cls: 'today' };
    if (days === 1) return { date: d, overdue: false, label: 'Due tomorrow', cls: 'soon' };
    return { date: d, overdue: false, label: `${days} days left`, cls: days <= 3 ? 'soon' : '' };
}

const isGraded = s => s && s.marks !== null && s.marks !== undefined && s.marks !== '';

/* ---------- Attendance maths ---------- */

/* Older versions saved a new record every time a register was re-saved,
   so keep only the most recent record for each date. */
function dedupeAttendance(records) {
    const byDate = new Map();
    const t = r => (r.markedAt && typeof r.markedAt.toMillis === 'function') ? r.markedAt.toMillis() : 0;
    records.forEach(r => {
        if (!r.date) return;
        const prev = byDate.get(r.date);
        if (!prev || t(r) >= t(prev)) byDate.set(r.date, r);
    });
    return [...byDate.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

function summarizeAttendance(records) {
    let present = 0, absent = 0, late = 0;
    records.forEach(r => {
        if (r.status === 'present') present++;
        else if (r.status === 'absent') absent++;
        else if (r.status === 'late') late++;
    });
    const totalClasses = present + absent + late;
    const attended = present + (SITE_SETTINGS.lateCountsAsPresent ? late : 0);
    const percentage = totalClasses ? Math.round((attended / totalClasses) * 1000) / 10 : 0;
    return { totalClasses, present, absent, late, attended, percentage };
}

function attendanceColor(pct) {
    if (pct >= SITE_SETTINGS.minAttendance) return '#27ae60';
    if (pct >= SITE_SETTINGS.minAttendance - 10) return '#f39c12';
    return '#e74c3c';
}

/* "You can miss N more" / "Attend the next N" against the target % */
function attendanceAdvice(s) {
    if (!s.totalClasses) return { ok: true, text: '' };
    const min = SITE_SETTINGS.minAttendance / 100;
    const target = SITE_SETTINGS.minAttendance;
    if (s.attended / s.totalClasses >= min - 1e-9) {
        const canMiss = Math.floor(s.attended / min - s.totalClasses + 1e-9);
        return {
            ok: true,
            text: canMiss > 0
                ? `On track. You can miss ${canMiss} more class${canMiss === 1 ? '' : 'es'} and still stay at or above ${target}%.`
                : `On track, but missing the next class would take you below ${target}%.`
        };
    }
    const need = Math.ceil((min * s.totalClasses - s.attended) / (1 - min) - 1e-9);
    return { ok: false, text: `Below ${target}%. Attend the next ${need} class${need === 1 ? '' : 'es'} in a row to get back to ${target}%.` };
}

async function fetchStudentAttendance(student) {
    const snap = await db.collection('attendance')
        .where('class', '==', student.class)
        .where('semester', '==', String(student.semester))
        .where('studentName', '==', student.name)
        .get();
    return dedupeAttendance(snap.docs.map(d => ({ id: d.id, ...d.data() })));
}

/* Group a whole attendance collection snapshot per student (name|class|sem) */
function groupAttendance(snap) {
    const groups = new Map();
    snap.forEach(doc => {
        const r = doc.data();
        const key = `${r.studentName}|${r.class}|${r.semester}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(r);
    });
    const out = new Map();
    groups.forEach((recs, key) => out.set(key, summarizeAttendance(dedupeAttendance(recs))));
    return out;
}

/* Cached map: assignmentId → assignment data (titles, total marks) */
let _assignmentMap = null;
async function getAssignmentMap() {
    if (_assignmentMap) return _assignmentMap;
    const snap = await db.collection('assignments').get();
    const m = new Map();
    snap.forEach(d => m.set(d.id, d.data()));
    _assignmentMap = m;
    return m;
}

/* Firestore batches are limited to 500 operations — commit in chunks */
async function commitInChunks(ops, size = 450) {
    for (let i = 0; i < ops.length; i += size) {
        const batch = db.batch();
        ops.slice(i, i + size).forEach(op => op(batch));
        await batch.commit();
    }
}

/* ---------- UI helpers ---------- */
function closeAllModals() {
    document.querySelectorAll('.modal').forEach(m => (m.style.display = 'none'));
}
window.closeModal = closeAllModals;

function ensureNotificationStyles() {
    if (document.getElementById('notif-styles')) return;
    const st = document.createElement('style');
    st.id = 'notif-styles';
    st.textContent = `
#notificationContainer{position:fixed;top:20px;right:20px;z-index:9999;display:flex;flex-direction:column;gap:.5rem;max-width:calc(100vw - 40px)}
.notification{background:#fff;color:#333;padding:1rem 1.25rem;border-radius:8px;box-shadow:0 3px 10px rgba(0,0,0,.2);display:flex;align-items:center;gap:.75rem;min-width:260px;font-size:.95rem}
.notification.success{background:#d4edda;color:#155724;border-left:4px solid #28a745}
.notification.error{background:#f8d7da;color:#721c24;border-left:4px solid #dc3545}
.notification.info{background:#cce5ff;color:#004085;border-left:4px solid #007bff}
@keyframes slideOutRight{to{transform:translateX(110%);opacity:0}}`;
    document.head.appendChild(st);
}

function showNotification(message, type = 'info') {
    ensureNotificationStyles();
    let container = document.getElementById('notificationContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'notificationContainer';
        document.body.appendChild(container);
    }
    const note = document.createElement('div');
    note.className = `notification ${type}`;
    note.setAttribute('role', type === 'error' ? 'alert' : 'status');
    const icons = { success: 'fa-check-circle', error: 'fa-exclamation-circle', info: 'fa-info-circle' };
    note.innerHTML = `<i class="fas ${icons[type] || icons.info}"></i> <span>${esc(message)}</span>`;
    container.appendChild(note);
    setTimeout(() => {
        note.style.animation = 'slideOutRight 0.3s ease forwards';
        setTimeout(() => note.remove(), 300);
    }, type === 'error' ? 6000 : 4000);
}

function setBusy(btn, busy, busyHTML = '<i class="fas fa-circle-notch fa-spin"></i> Please wait...') {
    if (!btn) return;
    if (busy) {
        btn.dataset.origHtml = btn.innerHTML;
        btn.innerHTML = busyHTML;
        btn.disabled = true;
    } else {
        if (btn.dataset.origHtml) btn.innerHTML = btn.dataset.origHtml;
        btn.disabled = false;
    }
}

function setupMobileMenu() {
    const hamburger = document.getElementById('hamburger');
    const navMenu = document.getElementById('nav-menu');
    if (hamburger && navMenu) {
        hamburger.addEventListener('click', () => navMenu.classList.toggle('active'));
        navMenu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => navMenu.classList.remove('active')));
    }
}

function setupFooterYear() {
    document.querySelectorAll('.footer-bottom p').forEach(p => {
        p.textContent = p.textContent.replace(/©\s*\d{4}/, '© ' + new Date().getFullYear());
    });
}

/* ---------------------------------------------------------
   4. HOME PAGE
   --------------------------------------------------------- */
function initHomePage() {
    loadHomeStats();
}

async function loadHomeStats() {
    if (!db) { updateStatsDisplay(150, 45, 200, 92); return; }
    try {
        const [studentsSnap, assignmentsSnap, attendanceSnap] = await Promise.all([
            db.collection('students').get(),
            db.collection('assignments').where('status', '==', 'active').get(),
            db.collection('attendance').get()
        ]);

        // "Classes conducted" = distinct (date, class, semester) sessions,
        // not the number of individual attendance marks.
        const sessions = new Set();
        const latest = new Map();
        attendanceSnap.forEach(doc => {
            const r = doc.data();
            if (!r.date) return;
            sessions.add(`${r.date}|${r.class}|${r.semester}`);
            latest.set(`${r.date}|${r.class}|${r.semester}|${r.studentName}`, r.status);
        });
        let total = 0, attended = 0;
        latest.forEach(st => {
            total++;
            if (st === 'present' || (st === 'late' && SITE_SETTINGS.lateCountsAsPresent)) attended++;
        });
        const avg = total ? Math.round((attended / total) * 100) : 92;

        updateStatsDisplay(studentsSnap.size, assignmentsSnap.size, sessions.size, avg);
    } catch (e) {
        console.error('Stats error:', e);
        updateStatsDisplay(150, 45, 200, 92);
    }
}

function updateStatsDisplay(s, a, c, at) {
    const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    set('totalStudents', s + '+');
    set('totalAssignments', a + '+');
    set('totalClasses', c + '+');
    set('avgAttendance', at + '%');
}

/* ---------------------------------------------------------
   4b. FEEDBACK PAGE  (anonymous)
   --------------------------------------------------------- */
function initFeedbackPage() {
    setupStarRating();
    setupCharCounters();
    document.getElementById('anonymousFeedbackForm')?.addEventListener('submit', handleAnonymousFeedback);
}

function setupStarRating() {
    const stars = document.querySelectorAll('.star-rating i');
    const ratingInput = document.getElementById('fbRating');
    if (!stars.length || !ratingInput) return;

    const highlight = (rating) => {
        stars.forEach(s => {
            const r = parseInt(s.dataset.rating);
            s.classList.toggle('fas', r <= rating);
            s.classList.toggle('far', r > rating);
            s.classList.toggle('active', r <= rating);
        });
    };

    stars.forEach(star => {
        // keyboard accessible: Tab to a star, Enter/Space to choose
        star.setAttribute('tabindex', '0');
        star.setAttribute('role', 'button');
        star.setAttribute('aria-label', `${star.dataset.rating} star${star.dataset.rating === '1' ? '' : 's'}`);
        const choose = () => {
            const r = parseInt(star.dataset.rating);
            ratingInput.value = r;
            highlight(r);
        };
        star.addEventListener('mouseenter', () => highlight(parseInt(star.dataset.rating)));
        star.addEventListener('mouseleave', () => highlight(parseInt(ratingInput.value) || 0));
        star.addEventListener('click', choose);
        star.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); } });
    });
}

function setupCharCounters() {
    document.querySelectorAll('textarea[data-max]').forEach(ta => {
        const max = parseInt(ta.dataset.max);
        ta.setAttribute('maxlength', max);
        const counter = document.getElementById(ta.id + 'Count');
        const update = () => { if (counter) counter.textContent = `${ta.value.length}/${max}`; };
        ta.addEventListener('input', () => {
            if (ta.value.length > max) ta.value = ta.value.substring(0, max);
            update();
        });
        update();
    });
}

async function handleAnonymousFeedback(e) {
    e.preventDefault();

    const payload = {
        rating: parseInt(document.getElementById('fbRating').value) || 0,
        materials: document.getElementById('fbMaterials').value,
        explanations: document.getElementById('fbExplanations').value,
        assignments: document.getElementById('fbAssignments').value,
        attendanceSystem: document.getElementById('fbAttendance').value,
        overall: document.getElementById('fbOverall').value,
        liked: document.getElementById('fbLiked').value.trim(),
        improvements: document.getElementById('fbImprovements').value.trim(),
        topics: document.getElementById('fbTopics').value.trim(),
        recommend: document.getElementById('fbRecommend').value
    };

    const checks = [
        [payload.rating, 'Please give an overall star rating.', '#overallStarRating'],
        [payload.materials, 'Please rate the study materials.', 'input[name="materials"]'],
        [payload.explanations, 'Please rate the explanations clarity.', 'input[name="explanations"]'],
        [payload.assignments, 'Please rate the assignments.', 'input[name="assignments"]'],
        [payload.attendanceSystem, 'Please rate the attendance system.', 'input[name="attendance"]'],
        [payload.overall, 'Please give your overall experience.', 'input[name="overall"]'],
        [payload.recommend, 'Please answer the recommendation question.', 'input[name="recommend"]']
    ];
    for (const [val, msg, sel] of checks) {
        if (!val) {
            showFeedbackMsg(msg, 'error');
            document.querySelector(sel)?.closest('.question')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }
    }

    const btn = document.getElementById('feedbackSubmitBtn');
    setBusy(btn, true, '<i class="fas fa-spinner fa-spin"></i> Submitting...');

    try {
        let saved = false, sent = false;

        if (db) {
            try {
                await db.collection('feedback').add({ ...payload, submittedAt: serverTime(), anonymous: true });
                saved = true;
            } catch (err) {
                console.warn('Firebase feedback failed:', err);
            }
        }

        // Apps Script backup copy
        try {
            const fd = new FormData();
            Object.entries(payload).forEach(([k, v]) => fd.append(k, v ?? ''));
            fd.append('anonymous', 'true');
            fd.append('submittedAt', new Date().toISOString());
            await fetch(APPS_SCRIPT_URL, { method: 'POST', body: fd, mode: 'no-cors' });
            sent = true;
        } catch (err) {
            console.warn('Apps Script feedback failed:', err);
        }

        if (!saved && !sent) throw new Error('Both save attempts failed');

        document.getElementById('anonymousFeedbackForm').style.display = 'none';
        document.getElementById('feedbackSuccess').style.display = 'block';
        window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
        console.error('Feedback error:', err);
        showFeedbackMsg('Could not send your feedback. Please check your internet connection and try again.', 'error');
    } finally {
        setBusy(btn, false);
    }
}

function showFeedbackMsg(message, type) {
    const div = document.getElementById('feedbackFormMessage');
    if (!div) return;
    div.textContent = message;
    div.className = `form-message ${type}`;
    div.style.display = 'block';
    clearTimeout(div._t);
    div._t = setTimeout(() => { div.style.display = 'none'; }, 5000);
}

window.resetFeedbackForm = function () {
    const form = document.getElementById('anonymousFeedbackForm');
    const success = document.getElementById('feedbackSuccess');
    if (form) { form.reset(); form.style.display = 'block'; }
    if (success) success.style.display = 'none';
    document.getElementById('fbRating').value = '0';
    document.querySelectorAll('.star-rating i').forEach(s => {
        s.classList.remove('fas', 'active'); s.classList.add('far');
    });
    document.querySelectorAll('textarea[data-max]').forEach(ta => {
        const counter = document.getElementById(ta.id + 'Count');
        if (counter) counter.textContent = `0/${ta.dataset.max}`;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
};

/* ---------------------------------------------------------
   5. SEMESTER PAGE
   --------------------------------------------------------- */
let allStudents = [];

function initSemesterPage() {
    const params = new URLSearchParams(window.location.search);
    const className = params.get('class');
    const semester = params.get('sem');

    if (!className || !semester || !isValidSemester(className, semester)) {
        window.location.href = 'index.html';
        return;
    }

    const cVal = document.getElementById('classValue');
    const sVal = document.getElementById('semesterValue');
    if (cVal) cVal.textContent = className;
    if (sVal) sVal.textContent = semester;
    document.title = `Class ${className} - Semester ${semester} | Physics Learning Space`;

    loadSemesterStudents(className, semester);

    document.getElementById('searchStudent')?.addEventListener('input', e => filterStudents(e.target.value));
    document.getElementById('downloadList')?.addEventListener('click', e => {
        e.preventDefault();
        downloadStudentList();
    });

    document.querySelectorAll('.close-modal').forEach(b => b.addEventListener('click', closeAllModals));
    window.addEventListener('click', e => { if (e.target.classList.contains('modal')) closeAllModals(); });
}

async function loadSemesterStudents(className, semester) {
    const grid = document.getElementById('studentsGrid');
    const noStudents = document.getElementById('noStudents');
    const totalSpan = document.getElementById('totalStudents');
    if (!grid) return;

    try {
        // Sorted in the browser, so no composite Firestore index is needed
        const snap = await db.collection('students')
            .where('class', '==', className)
            .where('semester', '==', semester)
            .get();

        allStudents = sortByName(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));

        if (!allStudents.length) {
            grid.style.display = 'none';
            if (noStudents) noStudents.style.display = 'block';
            if (totalSpan) totalSpan.textContent = '0';
            return;
        }

        grid.innerHTML = '';
        grid.style.display = 'grid';
        if (noStudents) noStudents.style.display = 'none';
        allStudents.forEach(s => grid.appendChild(createStudentCard(s)));
        if (totalSpan) totalSpan.textContent = allStudents.length;
    } catch (err) {
        console.error('Load students error:', err);
        grid.innerHTML = '<p class="error">Error loading students. Please refresh the page.</p>';
    }
}

function createStudentCard(student) {
    const card = document.createElement('div');
    card.className = 'student-card';
    card.dataset.studentName = (student.name || '').toLowerCase();

    const initials = (student.name || '?').trim().split(/\s+/).map(w => w[0]).join('').toUpperCase().substring(0, 2);

    card.innerHTML = `
        <div class="student-avatar">${esc(initials)}</div>
        <h3>${esc(student.name)}</h3>
        <p class="student-details">
            <span><i class="fas fa-envelope"></i> ${esc(student.email) || 'No email'}</span>
            <span><i class="fas fa-phone"></i> ${esc(student.phone) || 'No phone'}</span>
        </p>
        <button class="btn-view" data-id="${esc(student.id)}">
            <i class="fas fa-chart-line"></i> View Dashboard
        </button>`;
    card.querySelector('.btn-view').addEventListener('click', () => viewStudentDashboard(student.id));
    return card;
}

function filterStudents(term) {
    const q = term.trim().toLowerCase();
    let visible = 0;
    document.querySelectorAll('.student-card').forEach(c => {
        const show = c.dataset.studentName.includes(q);
        c.style.display = show ? 'block' : 'none';
        if (show) visible++;
    });
    const grid = document.getElementById('studentsGrid');
    let msg = document.getElementById('noSearchMatch');
    if (!visible && allStudents.length) {
        if (!msg && grid) {
            msg = document.createElement('p');
            msg.id = 'noSearchMatch';
            msg.className = 'no-students';
            grid.appendChild(msg);
        }
        if (msg) { msg.textContent = `No student matches "${term}".`; msg.style.display = 'block'; }
    } else if (msg) {
        msg.style.display = 'none';
    }
}

window.viewStudentDashboard = async function (studentId) {
    const student = allStudents.find(s => s.id === studentId);
    if (!student) return;
    const modal = document.getElementById('studentModal');
    const dash = document.getElementById('studentDashboard');
    if (!modal || !dash) return;
    modal.style.display = 'block';
    dash.innerHTML = '<div class="loading-spinner"><i class="fas fa-circle-notch fa-spin"></i> Loading...</div>';

    try {
        const [records, subSnap, aMap] = await Promise.all([
            fetchStudentAttendance(student),
            db.collection('submissions')
                .where('studentName', '==', student.name)
                .where('studentClass', '==', student.class)
                .where('studentSemester', '==', student.semester)
                .get(),
            getAssignmentMap().catch(() => new Map())
        ]);

        const s = summarizeAttendance(records);
        const color = attendanceColor(s.percentage);

        const submissions = subSnap.docs.map(d => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (parseDate(b.submittedAt) || 0) - (parseDate(a.submittedAt) || 0));

        const totalOf = sub => Number(sub.totalMarks ?? aMap.get(sub.assignmentId)?.totalMarks) || 0;
        const graded = submissions.filter(isGraded);
        const pcts = graded.filter(x => totalOf(x) > 0).map(x => (x.marks / totalOf(x)) * 100);
        let avgScore = 'N/A';
        if (pcts.length) avgScore = (pcts.reduce((a, b) => a + b, 0) / pcts.length).toFixed(1) + '%';
        else if (graded.length) avgScore = (graded.reduce((a, x) => a + Number(x.marks), 0) / graded.length).toFixed(1);

        const titleOf = sub => sub.assignmentTitle || aMap.get(sub.assignmentId)?.title || 'Assignment';

        dash.innerHTML = `
            <div class="dashboard-header">
                <h2>${esc(student.name)}'s Dashboard</h2>
                <p>Class ${esc(student.class)} - Semester ${esc(student.semester)}</p>
            </div>
            <div class="dashboard-stats">
                <div class="stat-item"><i class="fas fa-calendar-check"></i>
                    <div><span class="stat-value" style="color:${color}">${s.percentage}%</span><span class="stat-label">Attendance</span></div>
                </div>
                <div class="stat-item"><i class="fas fa-tasks"></i>
                    <div><span class="stat-value">${submissions.length}</span><span class="stat-label">Submissions</span></div>
                </div>
                <div class="stat-item"><i class="fas fa-star"></i>
                    <div><span class="stat-value">${avgScore}</span><span class="stat-label">Avg Score</span></div>
                </div>
            </div>
            <div class="recent-submissions">
                <h3>Recent Submissions</h3>
                ${submissions.length ? submissions.slice(0, 5).map(sub => {
                    const tot = totalOf(sub);
                    const status = isGraded(sub)
                        ? `<span class="submission-status graded">Marks: ${esc(sub.marks)}${tot ? ' / ' + tot : ''}</span>`
                        : '<span class="submission-status pending">Pending</span>';
                    return `<div class="submission-item">
                        <div class="submission-info">
                            <strong>${esc(titleOf(sub))}</strong><br>
                            <small>${formatDate(sub.submittedAt)}</small>
                        </div>
                        ${status}
                    </div>`;
                }).join('') : '<p>No submissions yet</p>'}
            </div>
            <div class="attendance-detail">
                <h3>Attendance Details</h3>
                <div class="attendance-grid">
                    <div class="detail-item"><span class="label">Total Classes:</span><span class="value">${s.totalClasses}</span></div>
                    <div class="detail-item"><span class="label">Present:</span><span class="value present">${s.present}</span></div>
                    <div class="detail-item"><span class="label">Absent:</span><span class="value absent">${s.absent}</span></div>
                    <div class="detail-item"><span class="label">Late:</span><span class="value late">${s.late}</span></div>
                </div>
                <div style="margin-top:10px;padding:8px;background:#e8f4fd;border-radius:4px;text-align:center;">
                    <strong>Attendance: ${s.percentage}%</strong>
                    ${s.totalClasses ? `<br><small>${esc(attendanceAdvice(s).text)}</small>` : ''}
                </div>
            </div>
            <div class="modal-actions">
                <button class="btn btn-primary" onclick="closeModal()">Close</button>
            </div>`;
    } catch (err) {
        console.error(err);
        dash.innerHTML = '<p class="error">Error loading student data</p>';
    }
};

function downloadStudentList() {
    if (!allStudents.length) { showNotification('No students to download', 'info'); return; }
    const cls = document.getElementById('classValue')?.textContent || '';
    const sem = document.getElementById('semesterValue')?.textContent || '';
    const rows = [['Name', 'Email', 'Phone', 'Class', 'Semester']];
    allStudents.forEach(s => rows.push([s.name, s.email || '', s.phone || '', s.class, s.semester]));
    downloadCSV(toCSV(rows), `class-${cls}-sem-${sem}-students.csv`);
}

/* ---------------------------------------------------------
   6. HOMEWORK PAGE
   --------------------------------------------------------- */
let allAssignments = [];
let selectedFile = null;

function initHomeworkPage() {
    loadAssignments();
    document.getElementById('classFilter')?.addEventListener('change', () => { updateHomeworkSemesterOptions(); filterAssignments(); });
    document.getElementById('semesterFilter')?.addEventListener('change', filterAssignments);
    document.getElementById('applyFilters')?.addEventListener('click', filterAssignments);
    setupFileUpload();
    document.getElementById('submissionForm')?.addEventListener('submit', handleSubmission);
    document.querySelectorAll('.close-modal').forEach(b => b.addEventListener('click', closeAllModals));
    window.addEventListener('click', e => { if (e.target.classList.contains('modal')) closeAllModals(); });
    document.getElementById('studentSelect')?.addEventListener('change', validateSubmissionForm);
}

async function loadAssignments() {
    const grid = document.getElementById('assignmentsGrid');
    if (!grid) return;
    try {
        const snap = await db.collection('assignments').where('status', '==', 'active').get();
        allAssignments = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        // Upcoming first (soonest deadline on top), overdue ones after (most recent first)
        allAssignments.sort((a, b) => {
            const A = deadlineInfo(a.deadline), B = deadlineInfo(b.deadline);
            if (A.overdue !== B.overdue) return A.overdue ? 1 : -1;
            const ta = A.date ? A.date.getTime() : Infinity;
            const tb = B.date ? B.date.getTime() : Infinity;
            if (ta === tb) return 0;
            return A.overdue ? (tb > ta ? 1 : -1) : (ta > tb ? 1 : -1);
        });

        updateHomeworkSemesterOptions();
        renderAssignments(allAssignments, 'No assignments available right now.');
    } catch (err) {
        console.error(err);
        grid.innerHTML = '<p class="error">Error loading assignments. Please refresh the page.</p>';
    }
}

function renderAssignments(list, emptyMsg) {
    const grid = document.getElementById('assignmentsGrid');
    if (!grid) return;
    grid.innerHTML = list.length ? '' : `<p class="no-data">${esc(emptyMsg)}</p>`;
    list.forEach(a => grid.appendChild(createAssignmentCard(a)));
}

function createAssignmentCard(a) {
    const card = document.createElement('div');
    const dl = deadlineInfo(a.deadline);
    card.className = 'assignment-card' + (dl.overdue ? ' is-overdue' : '');

    card.innerHTML = `
        <div class="assignment-header">
            <h3>${esc(a.title || 'Untitled')}</h3>
            <span class="class-badge">Class ${esc(a.class)} - Sem ${esc(a.semester)}</span>
        </div>
        <p>${esc(a.description)}</p>
        <div class="assignment-meta">
            <span><i class="fas fa-calendar-alt"></i> Deadline: ${formatDate(a.deadline)}</span>
            <span class="deadline-badge ${dl.cls}"><i class="fas fa-clock"></i> ${esc(dl.label)}</span>
            ${a.totalMarks ? `<span><i class="fas fa-star"></i> ${esc(a.totalMarks)} marks</span>` : ''}
        </div>
        <div class="assignment-actions">
            <a href="${esc(safeUrl(a.driveLink))}" target="_blank" rel="noopener" class="btn btn-secondary"><i class="fas fa-download"></i> Download</a>
            <button class="btn btn-primary"><i class="fas fa-upload"></i> Submit</button>
        </div>`;
    card.querySelector('.btn-primary').addEventListener('click', () => openSubmissionModal(a.id));
    return card;
}

function updateHomeworkSemesterOptions() {
    const cls = document.getElementById('classFilter')?.value;
    const sel = document.getElementById('semesterFilter');
    if (!sel) return;
    populateSemesterSelect(sel, cls, 'All Semesters');
}

function filterAssignments() {
    const c = document.getElementById('classFilter')?.value;
    const s = document.getElementById('semesterFilter')?.value;
    const filtered = allAssignments.filter(a => (!c || a.class === c) && (!s || String(a.semester) === String(s)));
    renderAssignments(filtered, 'No assignments match these filters.');
}

window.openSubmissionModal = async function (id) {
    const modal = document.getElementById('submissionModal');
    const a = allAssignments.find(x => x.id === id);
    if (!modal || !a) return;

    resetSubmissionForm();

    const dl = deadlineInfo(a.deadline);
    document.getElementById('assignmentId').value = id;
    document.getElementById('assignmentClass').value = a.class;
    document.getElementById('assignmentSemester').value = a.semester;
    document.getElementById('assignmentDetails').innerHTML = `
        <h3>${esc(a.title)}</h3>
        <p><strong>Class:</strong> ${esc(a.class)} - Semester ${esc(a.semester)}</p>
        <p><strong>Deadline:</strong> ${formatDate(a.deadline)} (${esc(dl.label)})</p>
        ${dl.overdue ? '<p class="late-warning"><i class="fas fa-exclamation-triangle"></i> The deadline has passed. You can still submit, but it will be marked as late.</p>' : ''}`;

    const sel = document.getElementById('studentSelect');
    sel.innerHTML = '<option value="">Loading...</option>';
    sel.disabled = true;
    modal.style.display = 'block';

    try {
        const snap = await db.collection('students')
            .where('class', '==', a.class)
            .where('semester', '==', a.semester)
            .get();
        const students = sortByName(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        sel.innerHTML = students.length
            ? '<option value="">-- Select your name --</option>' +
              students.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')
            : '<option value="">No students found</option>';
    } catch (err) {
        console.error(err);
        sel.innerHTML = '<option value="">Error loading students</option>';
    }
    sel.disabled = false;
    validateSubmissionForm();
};

function setupFileUpload() {
    const area = document.getElementById('fileUploadArea');
    const input = document.getElementById('fileUpload');
    const removeBtn = document.getElementById('removeFile');
    if (!area || !input) return;

    area.addEventListener('click', () => input.click());
    area.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
    input.addEventListener('change', e => { if (e.target.files[0]) validateAndSelectFile(e.target.files[0]); });

    // Drag & drop (the box already said "drag and drop" — now it works)
    ['dragenter', 'dragover'].forEach(ev => area.addEventListener(ev, e => {
        e.preventDefault(); area.classList.add('dragover');
    }));
    ['dragleave', 'drop'].forEach(ev => area.addEventListener(ev, e => {
        e.preventDefault(); area.classList.remove('dragover');
    }));
    area.addEventListener('drop', e => {
        const f = e.dataTransfer?.files?.[0];
        if (f) validateAndSelectFile(f);
    });

    removeBtn?.addEventListener('click', () => {
        selectedFile = null;
        input.value = '';
        document.getElementById('fileInfo').style.display = 'none';
        area.style.display = 'block';
        validateSubmissionForm();
    });
}

function validateAndSelectFile(file) {
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (!isPdf) { showNotification('Please select a PDF file only.', 'error'); return; }
    if (file.size > 10 * 1024 * 1024) { showNotification(`File is ${formatBytes(file.size)} — it must be under 10 MB.`, 'error'); return; }
    selectedFile = file;
    document.getElementById('fileName').textContent = file.name;
    document.getElementById('fileSize').textContent = formatBytes(file.size);
    document.getElementById('fileInfo').style.display = 'flex';
    document.getElementById('fileUploadArea').style.display = 'none';
    validateSubmissionForm();
}

function validateSubmissionForm() {
    const s = document.getElementById('studentSelect')?.value;
    const btn = document.getElementById('submitBtn');
    if (btn) btn.disabled = !(s && selectedFile);
}

async function handleSubmission(e) {
    e.preventDefault();
    const studentId = document.getElementById('studentSelect').value;
    const assignmentId = document.getElementById('assignmentId').value;
    const comments = document.getElementById('comments').value.trim();
    const assignment = allAssignments.find(a => a.id === assignmentId) || {};

    if (!studentId || !selectedFile) { showNotification('Please select your name and a PDF file', 'error'); return; }

    const btn = document.getElementById('submitBtn');
    const bar = document.getElementById('progressBar');
    const fill = document.getElementById('progressFill');
    setBusy(btn, true, '<i class="fas fa-circle-notch fa-spin"></i> Uploading...');
    bar.style.display = 'block';

    try {
        const studentDoc = await db.collection('students').doc(studentId).get();
        if (!studentDoc.exists) throw new Error('Student record not found');
        const student = studentDoc.data();
        fill.style.width = '30%'; fill.textContent = 'Preparing...';

        const base64 = await toBase64(selectedFile);
        fill.style.width = '60%'; fill.textContent = 'Uploading...';

        // Raw JSON body with Content-Type text/plain keeps it a "simple request"
        // (no CORS preflight); Apps Script reads it from e.postData.contents.
        await fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
                file: base64.split(',')[1],
                fileName: selectedFile.name,
                contentType: selectedFile.type || 'application/pdf',
                assignmentId: assignmentId,
                studentName: student.name,
                studentClass: student.class,
                studentSemester: student.semester,
                comments: comments || ''
            })
        });
        fill.style.width = '85%'; fill.textContent = 'Saving...';

        const late = deadlineInfo(assignment.deadline).overdue;
        try {
            await db.collection('submissions').add({
                assignmentId,
                assignmentTitle: assignment.title || '',
                totalMarks: assignment.totalMarks ?? null,
                studentId,
                studentName: student.name,
                studentClass: student.class,
                studentSemester: student.semester,
                fileName: selectedFile.name,
                comments: comments || '',
                late,
                status: 'submitted',
                marks: null,
                submittedAt: serverTime()
            });
        } catch (fsErr) {
            console.warn('Firestore submission log failed:', fsErr);
        }

        fill.style.width = '100%'; fill.textContent = 'Done';
        document.getElementById('submissionForm').style.display = 'none';
        document.getElementById('submissionSuccess').style.display = 'block';
    } catch (err) {
        showNotification('Upload failed: ' + err.message, 'error');
        bar.style.display = 'none';
    } finally {
        setBusy(btn, false);
        validateSubmissionForm();
    }
}

function resetSubmissionForm() {
    const f = document.getElementById('submissionForm');
    if (f) { f.reset(); f.style.display = 'block'; }
    selectedFile = null;
    document.getElementById('submissionSuccess').style.display = 'none';
    document.getElementById('fileInfo').style.display = 'none';
    document.getElementById('fileUploadArea').style.display = 'block';
    document.getElementById('progressBar').style.display = 'none';
    const fill = document.getElementById('progressFill');
    if (fill) { fill.style.width = '0%'; fill.textContent = '0%'; }
    const btn = document.getElementById('submitBtn');
    if (btn) {
        btn.innerHTML = '<i class="fas fa-upload"></i> Submit Assignment';
        btn.disabled = true;
    }
}

/* ---------------------------------------------------------
   7. ATTENDANCE PAGE
   --------------------------------------------------------- */
let attendanceChart = null;
let currentAttendance = null;

function initAttendancePage() {
    document.getElementById('checkClass')?.addEventListener('change', updateAttendanceSemesters);
    document.getElementById('checkSemester')?.addEventListener('change', updateAttendanceStudents);
    document.getElementById('attendanceForm')?.addEventListener('submit', handleAttendanceCheck);
    document.getElementById('downloadAttendance')?.addEventListener('click', downloadAttendanceReport);
}

function updateAttendanceSemesters() {
    const cls = document.getElementById('checkClass')?.value;
    const semSel = document.getElementById('checkSemester');
    const studSel = document.getElementById('checkStudent');
    populateSemesterSelect(semSel, cls, 'Select Semester');
    if (studSel) studSel.innerHTML = '<option value="">Select Student</option>';
}

async function updateAttendanceStudents() {
    const cls = document.getElementById('checkClass')?.value;
    const sem = document.getElementById('checkSemester')?.value;
    const sel = document.getElementById('checkStudent');
    if (!sel) return;
    sel.innerHTML = '<option value="">Select Student</option>';
    if (!cls || !sem) return;
    sel.innerHTML = '<option value="">Loading...</option>';
    try {
        const snap = await db.collection('students')
            .where('class', '==', cls).where('semester', '==', sem).get();
        const students = sortByName(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        sel.innerHTML = students.length
            ? '<option value="">Select Student</option>' +
              students.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')
            : '<option value="">No students found</option>';
    } catch (err) {
        console.error(err);
        sel.innerHTML = '<option value="">Error loading</option>';
    }
}

async function handleAttendanceCheck(e) {
    e.preventDefault();
    const sel = document.getElementById('checkStudent');
    const studentId = sel.value;
    const studentName = sel.selectedOptions[0]?.textContent || '';
    const cls = document.getElementById('checkClass').value;
    const sem = document.getElementById('checkSemester').value;
    if (!studentId) return;

    const res = document.getElementById('attendanceResults');
    const noData = document.getElementById('noData');
    const btn = document.getElementById('viewAttendanceBtn');
    res.style.display = 'none';
    noData.style.display = 'none';
    setBusy(btn, true, '<i class="fas fa-circle-notch fa-spin"></i> Loading...');

    try {
        const student = { id: studentId, name: studentName, class: cls, semester: sem };
        const records = await fetchStudentAttendance(student);
        document.getElementById('studentNameDisplay').textContent = studentName;

        if (!records.length) {
            noData.style.display = 'block';
            currentAttendance = null;
            return;
        }

        const s = summarizeAttendance(records);
        currentAttendance = { student, records, summary: s };

        document.getElementById('totalClasses').textContent = s.totalClasses;
        document.getElementById('presentCount').textContent = s.present;
        document.getElementById('absentCount').textContent = s.absent;
        document.getElementById('lateCount').textContent = s.late;

        const color = attendanceColor(s.percentage);
        const pctEl = document.getElementById('attendancePercent');
        pctEl.textContent = s.percentage + '%';
        pctEl.style.color = color;
        const ring = document.getElementById('attendanceRing');
        if (ring) ring.style.background = `conic-gradient(${color} ${s.percentage * 3.6}deg, #e6e9ee 0deg)`;

        const adviceEl = document.getElementById('attendanceAdvice');
        if (adviceEl) {
            const adv = attendanceAdvice(s);
            adviceEl.className = 'attendance-advice ' + (adv.ok ? 'ok' : 'warn');
            adviceEl.innerHTML = `<i class="fas ${adv.ok ? 'fa-check-circle' : 'fa-exclamation-triangle'}"></i> ${esc(adv.text)}` +
                (SITE_SETTINGS.lateCountsAsPresent ? '' : ' <small>(Late is not counted as present.)</small>');
        }

        renderAttendanceHistory(records);
        res.style.display = 'block';          // show first so the chart can size itself
        renderAttendanceChart(records);
        res.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
        console.error(err);
        showNotification('Error loading attendance. Please try again.', 'error');
    } finally {
        setBusy(btn, false);
    }
}

function renderAttendanceHistory(records) {
    const tbody = document.getElementById('attendanceHistory');
    if (!tbody) return;
    const known = ['present', 'absent', 'late'];
    tbody.innerHTML = records.slice(0, 60).map(r => {
        const st = known.includes(r.status) ? r.status : '';
        return `<tr><td>${formatDate(r.date)}</td><td><span class="status-badge ${st}">${esc(r.status || '—')}</span></td></tr>`;
    }).join('') || '<tr><td colspan="2">No records</td></tr>';
}

function renderAttendanceChart(records) {
    const ctx = document.getElementById('attendanceChart');
    if (!ctx || typeof Chart === 'undefined') return;

    // Last 6 calendar months (built from the 1st of each month to avoid day overflow)
    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        months.push({
            key: `${d.getFullYear()}-${d.getMonth()}`,
            label: d.toLocaleString('en-IN', { month: 'short', year: '2-digit' }),
            attended: 0, total: 0
        });
    }
    records.forEach(r => {
        const d = parseDate(r.date);
        if (!d) return;
        const m = months.find(x => x.key === `${d.getFullYear()}-${d.getMonth()}`);
        if (!m) return;
        m.total++;
        if (r.status === 'present' || (r.status === 'late' && SITE_SETTINGS.lateCountsAsPresent)) m.attended++;
    });

    // Months with no classes are left as gaps rather than shown as 0%
    const data = months.map(m => m.total ? Math.round((m.attended / m.total) * 1000) / 10 : null);
    if (attendanceChart) attendanceChart.destroy();

    attendanceChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: months.map(m => m.label),
            datasets: [
                {
                    label: 'Attendance %', data,
                    borderColor: '#3498db',
                    backgroundColor: 'rgba(52,152,219,0.1)',
                    tension: 0.3, fill: true, spanGaps: true, pointRadius: 4
                },
                {
                    label: `Target (${SITE_SETTINGS.minAttendance}%)`,
                    data: months.map(() => SITE_SETTINGS.minAttendance),
                    borderColor: '#e74c3c', borderDash: [6, 4], borderWidth: 1.5,
                    pointRadius: 0, fill: false
                }
            ]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            scales: { y: { beginAtZero: true, max: 100, ticks: { callback: v => v + '%' } } },
            plugins: {
                tooltip: {
                    callbacks: {
                        afterLabel: c => c.datasetIndex === 0
                            ? `${months[c.dataIndex].attended} of ${months[c.dataIndex].total} classes`
                            : ''
                    }
                }
            }
        }
    });
}

function downloadAttendanceReport() {
    if (!currentAttendance) { showNotification('No data to download', 'info'); return; }
    const { student, records, summary: s } = currentAttendance;
    const rows = [
        ['Student', student.name],
        ['Class', student.class],
        ['Semester', student.semester],
        ['Total classes', s.totalClasses],
        ['Present', s.present], ['Absent', s.absent], ['Late', s.late],
        ['Attendance %', s.percentage],
        [],
        ['Date', 'Status']
    ];
    records.forEach(r => rows.push([r.date, r.status]));
    downloadCSV(toCSV(rows), `${student.name.replace(/\s+/g, '_')}_attendance.csv`);
}

/* ---------------------------------------------------------
   8. ADMIN PAGE
   --------------------------------------------------------- */
let allFeedback = [];
let adminStudents = [];
let attendanceRoster = [];

function initAdminPage() {
    if (!auth) {
        const err = document.getElementById('loginError');
        if (err) { err.textContent = 'Could not load Firebase Auth. Check your internet connection.'; err.style.display = 'block'; }
        return;
    }

    auth.onAuthStateChanged(handleAuthState);

    document.getElementById('loginForm')?.addEventListener('submit', handleLogin);

    document.addEventListener('click', e => {
        if (e.target.closest && e.target.closest('#logoutBtn')) {
            e.preventDefault(); handleLogout();
        }
    });

    document.querySelectorAll('.tab-btn').forEach(btn => btn.addEventListener('click', switchTab));

    document.getElementById('addStudentBtn')?.addEventListener('click', () => openStudentModal());
    document.getElementById('studentForm')?.addEventListener('submit', handleStudentSubmit);
    document.getElementById('studentClass')?.addEventListener('change', updateStudentSemesterOptions);

    document.getElementById('studentSearch')?.addEventListener('input', filterStudentsTable);
    document.getElementById('filterClass')?.addEventListener('change', filterStudentsTable);

    document.getElementById('createAssignmentBtn')?.addEventListener('click', openAssignmentModal);
    document.getElementById('assignmentForm')?.addEventListener('submit', handleAssignmentSubmit);
    document.getElementById('assignmentClass')?.addEventListener('change', updateAssignmentSemesterOptions);

    document.getElementById('attendanceClass')?.addEventListener('change', updateAttendanceAdminSemester);
    document.getElementById('loadStudents')?.addEventListener('click', loadAttendanceStudents);
    document.getElementById('saveAttendance')?.addEventListener('click', saveAttendance);
    document.getElementById('markAllPresent')?.addEventListener('click', markAllPresent);
    document.getElementById('attendanceList')?.addEventListener('change', updateAttendanceTally);

    document.getElementById('filterAssignment')?.addEventListener('change', loadSubmissions);

    document.getElementById('feedbackSearch')?.addEventListener('input', renderFeedbackList);
    document.getElementById('feedbackRatingFilter')?.addEventListener('change', renderFeedbackList);
    document.getElementById('feedbackSort')?.addEventListener('change', renderFeedbackList);
    document.getElementById('exportFeedbackBtn')?.addEventListener('click', exportFeedbackCSV);

    const dateIn = document.getElementById('attendanceDate');
    if (dateIn) { dateIn.value = todayISO(); dateIn.max = todayISO(); }

    document.querySelectorAll('.close-modal').forEach(b => b.addEventListener('click', closeAllModals));
    window.addEventListener('click', e => { if (e.target.classList.contains('modal')) closeAllModals(); });
}

async function handleAuthState(user) {
    const loginSec = document.getElementById('loginSection');
    const dash = document.getElementById('adminDashboard');
    const adminUserDiv = document.querySelector('.admin-user');

    if (user) {
        try {
            const adminDoc = await db.collection('admins').doc(user.uid).get();
            if (adminDoc.exists) {
                loginSec.style.display = 'none';
                dash.style.display = 'block';
                const adminName = adminDoc.data().name;
                if (adminUserDiv) {
                    adminUserDiv.innerHTML = `
                        <span><i class="fas fa-user-shield"></i> ${esc(adminName || user.email)}</span>
                        <span style="margin:0 10px">|</span>
                        <span id="adminEmail">${esc(user.email)}</span>
                        <button id="logoutBtn" class="btn-logout"><i class="fas fa-sign-out-alt"></i> Logout</button>`;
                }
                loadDashboardStats();
                loadStudentsList();
                loadAssignmentsList();
                loadSubmissions();
                const dateDisp = document.getElementById('currentDate');
                if (dateDisp) dateDisp.textContent = new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
            } else {
                await auth.signOut();
                showLoginError('You are not authorized as admin');
            }
        } catch (err) {
            console.error(err);
            await auth.signOut();
            showLoginError('Error verifying admin access');
        }
    } else {
        loginSec.style.display = 'flex';
        dash.style.display = 'none';
        if (adminUserDiv) adminUserDiv.innerHTML = '';
    }
}

async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('email').value.trim();
    const pw = document.getElementById('password').value;
    const errDiv = document.getElementById('loginError');
    const btn = e.target.querySelector('button[type="submit"]');
    if (errDiv) errDiv.style.display = 'none';
    setBusy(btn, true, '<i class="fas fa-circle-notch fa-spin"></i> Logging in...');
    try {
        await auth.signInWithEmailAndPassword(email, pw);
    } catch (err) {
        const badCreds = ['auth/user-not-found', 'auth/wrong-password', 'auth/invalid-credential',
                          'auth/invalid-login-credentials', 'auth/invalid-email'];
        let msg = 'Login failed. Please try again.';
        if (badCreds.includes(err.code)) msg = 'Invalid email or password';
        else if (err.code === 'auth/too-many-requests') msg = 'Too many attempts. Wait a few minutes and try again.';
        else if (err.code === 'auth/network-request-failed') msg = 'Network error. Check your internet connection.';
        showLoginError(msg);
    } finally {
        setBusy(btn, false);
    }
}

async function handleLogout() {
    try { await auth.signOut(); } catch (e) { showNotification('Error logging out', 'error'); }
}

function showLoginError(msg) {
    const d = document.getElementById('loginError');
    if (d) { d.textContent = msg; d.style.display = 'block'; }
}

function switchTab(e) {
    // currentTarget = the button itself, even when the icon inside it was clicked
    const btn = e.currentTarget;
    const tabId = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
    document.getElementById(`${tabId}Tab`)?.classList.add('active');

    if (tabId === 'feedback') loadFeedbackList();
}

/* ---------------------------------------------------------
   8b. FEEDBACK VIEWER (ADMIN)
   --------------------------------------------------------- */
async function loadFeedbackList() {
    const list = document.getElementById('feedbackList');
    if (!list) return;
    list.innerHTML = '<p class="no-data">Loading feedback...</p>';

    try {
        // No orderBy: it would silently drop docs missing the field. Sort client-side.
        const snap = await db.collection('feedback').get();
        allFeedback = snap.docs.map(doc => {
            const f = { id: doc.id, ...doc.data() };
            f._date = parseDate(f.submittedAt ?? f.timestamp ?? f.createdAt ?? f.date);
            return f;
        });
        allFeedback.sort((a, b) => (b._date || 0) - (a._date || 0));
        updateFeedbackSummary();
        renderFeedbackList();
    } catch (err) {
        console.error('Load feedback error:', err);
        list.innerHTML = err.code === 'permission-denied'
            ? '<p class="error">Permission denied — check Firestore rules. You must be logged in as admin.</p>'
            : `<p class="error">Error loading feedback: ${esc(err.message)}</p>`;
    }
}

function updateFeedbackSummary() {
    const total = allFeedback.length;
    const avgEl = document.getElementById('fbAvgRating');
    const totEl = document.getElementById('fbTotalCount');
    const recEl = document.getElementById('fbRecommendPct');

    if (totEl) totEl.textContent = total;
    if (total === 0) {
        if (avgEl) avgEl.textContent = '—';
        if (recEl) recEl.textContent = '—';
        return;
    }
    const rated = allFeedback.filter(f => typeof f.rating === 'number' && f.rating > 0);
    if (avgEl) avgEl.textContent = rated.length ? (rated.reduce((s, f) => s + f.rating, 0) / rated.length).toFixed(1) : '—';
    const recYes = allFeedback.filter(f => f.recommend === 'Yes').length;
    if (recEl) recEl.textContent = Math.round((recYes / total) * 100) + '%';
}

function renderFeedbackList() {
    const list = document.getElementById('feedbackList');
    if (!list) return;

    const search = (document.getElementById('feedbackSearch')?.value || '').toLowerCase();
    const ratingFilter = document.getElementById('feedbackRatingFilter')?.value || '';
    const sort = document.getElementById('feedbackSort')?.value || 'newest';

    let items = allFeedback.filter(f => {
        if (ratingFilter && String(f.rating) !== ratingFilter) return false;
        if (search) {
            const hay = [f.liked, f.improvements, f.topics, f.overall, f.materials, f.explanations]
                .filter(Boolean).join(' ').toLowerCase();
            if (!hay.includes(search)) return false;
        }
        return true;
    });

    items = items.sort((a, b) => {
        if (sort === 'newest') return (b._date || 0) - (a._date || 0);
        if (sort === 'oldest') return (a._date || 0) - (b._date || 0);
        if (sort === 'highest') return (b.rating || 0) - (a.rating || 0);
        if (sort === 'lowest') return (a.rating || 0) - (b.rating || 0);
        return 0;
    });

    list.innerHTML = items.length
        ? items.map(buildFeedbackItemHTML).join('')
        : '<p class="no-data">No feedback matches your filters.</p>';
}

function buildFeedbackItemHTML(f) {
    const dateStr = f._date
        ? f._date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
        : 'Unknown date';
    const rating = Math.max(0, Math.min(5, Number(f.rating) || 0));

    const stars = [1, 2, 3, 4, 5].map(n => `<i class="${n <= rating ? 'fas' : 'far'} fa-star"></i>`).join('');

    let borderClass = '';
    if (rating >= 4) borderClass = 'rating-high';
    else if (rating === 3) borderClass = 'rating-mid';
    else if (rating > 0) borderClass = 'rating-low';

    const goodVals = ['Excellent', 'Very Clear', 'Very Helpful', 'Amazing', 'Yes'];
    const badVals = ['Poor', 'Unclear', 'Not Helpful', 'Needs Improvement', 'No'];
    const chipClass = v => goodVals.includes(v) ? 'fb-chip good' : badVals.includes(v) ? 'fb-chip bad' : 'fb-chip warn';
    // Every value is escaped: feedback comes from a public form, so it is untrusted
    const chip = (icon, v) => v ? `<span class="${chipClass(v)}">${icon} ${esc(v)}</span>` : '';

    const chips = [
        chip('📚', f.materials),
        chip('🎓', f.explanations),
        chip('📝', f.assignments),
        chip('📅', f.attendanceSystem),
        chip('⭐', f.overall),
        chip(f.recommend === 'Yes' ? '👍' : f.recommend === 'No' ? '👎' : '🤔', f.recommend)
    ].join('');

    const block = (label, val) =>
        val ? `<div class="fb-text-block"><strong>${label}</strong><p>${esc(val)}</p></div>` : '';

    return `
        <div class="feedback-item ${borderClass}">
            <div class="fb-item-header">
                <span class="fb-item-stars">${stars} <span style="color:#666;font-size:.85rem;margin-left:.3rem">(${rating}/5)</span></span>
                <span class="fb-item-date"><i class="far fa-clock"></i> ${esc(dateStr)}</span>
            </div>
            ${chips ? `<div class="fb-chips">${chips}</div>` : ''}
            ${block('💚 What they liked', f.liked)}
            ${block('🔧 Could improve', f.improvements)}
            ${block('📖 Topics needing help', f.topics)}
        </div>`;
}

function exportFeedbackCSV() {
    if (!allFeedback.length) { showNotification('No feedback to export', 'info'); return; }
    const rows = [[
        'Date', 'Rating', 'Materials', 'Explanations', 'Assignments',
        'Attendance System', 'Overall', 'Recommend',
        'Liked Most', 'Could Improve', 'Topics Needed'
    ]];
    allFeedback.forEach(f => rows.push([
        f._date ? f._date.toLocaleString('en-IN') : '',
        f.rating || '', f.materials || '', f.explanations || '', f.assignments || '',
        f.attendanceSystem || '', f.overall || '', f.recommend || '',
        f.liked || '', f.improvements || '', f.topics || ''
    ]));
    downloadCSV(toCSV(rows), `feedback-export-${todayISO()}.csv`);
}

/* ---------------------------------------------------------
   8c. DASHBOARD + STUDENTS
   --------------------------------------------------------- */
async function loadDashboardStats() {
    try {
        const [s, a, p, t] = await Promise.all([
            db.collection('students').get(),
            db.collection('assignments').get(),
            db.collection('submissions').where('status', '==', 'submitted').get(),
            db.collection('attendance').where('date', '==', todayISO()).get()
        ]);
        const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        set('totalStudents', s.size);
        set('totalAssignments', a.size);
        set('pendingSubmissions', p.size);
        set('todayClass', t.size);
    } catch (e) { console.error(e); }
}

async function loadStudentsList() {
    const tbody = document.getElementById('studentsList');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="6" class="text-center">Loading...</td></tr>';
    try {
        const snap = await db.collection('students').get();
        adminStudents = sortByName(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        if (!adminStudents.length) { tbody.innerHTML = '<tr><td colspan="6" class="text-center">No students yet. Click "Add Student".</td></tr>'; return; }
        tbody.innerHTML = adminStudents.map(s => `
            <tr data-id="${esc(s.id)}">
                <td>${esc(s.name)}</td>
                <td>${esc(s.class)}</td>
                <td>${esc(s.semester)}</td>
                <td>${esc(s.email) || '-'}</td>
                <td>${esc(s.phone) || '-'}</td>
                <td class="action-btns">
                    <button class="btn-icon edit" title="Edit" onclick="editStudent('${esc(s.id)}')"><i class="fas fa-edit"></i></button>
                    <button class="btn-icon delete" title="Delete" onclick="deleteStudent('${esc(s.id)}')"><i class="fas fa-trash"></i></button>
                </td>
            </tr>`).join('');
        filterStudentsTable();
    } catch (e) {
        console.error(e);
        tbody.innerHTML = '<tr><td colspan="6" class="error">Error loading students</td></tr>';
    }
}

function filterStudentsTable() {
    const q = document.getElementById('studentSearch')?.value.toLowerCase() || '';
    const c = document.getElementById('filterClass')?.value || '';
    document.querySelectorAll('#studentsList tr[data-id]').forEach(r => {
        const name = r.cells[0]?.textContent.toLowerCase() || '';
        const cls = r.cells[1]?.textContent || '';
        r.style.display = (name.includes(q) && (!c || cls === c)) ? '' : 'none';
    });
}

function openStudentModal(data = null) {
    const modal = document.getElementById('studentModal');
    const title = document.getElementById('modalTitle');
    const form = document.getElementById('studentForm');
    if (!modal) return;
    form.reset();
    document.getElementById('studentId').value = '';
    if (data) {
        title.textContent = 'Edit Student';
        document.getElementById('studentId').value = data.id;
        document.getElementById('studentName').value = data.name || '';
        document.getElementById('studentClass').value = data.class || '11';
        updateStudentSemesterOptions();
        document.getElementById('studentSemester').value = data.semester || getSemesterRange(data.class)[0];
        document.getElementById('studentEmail').value = data.email || '';
        document.getElementById('studentPhone').value = data.phone || '';
    } else {
        title.textContent = 'Add Student';
        document.getElementById('studentClass').value = '11';
        updateStudentSemesterOptions();
    }
    modal.style.display = 'block';
    setTimeout(() => document.getElementById('studentName')?.focus(), 50);
}

function updateStudentSemesterOptions() {
    const cls = document.getElementById('studentClass')?.value;
    populateSemesterSelect(document.getElementById('studentSemester'), cls);
}

async function handleStudentSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('studentId').value;
    const name = document.getElementById('studentName').value.trim().replace(/\s+/g, ' ');
    const cls = document.getElementById('studentClass').value;
    const sem = document.getElementById('studentSemester').value;
    const email = document.getElementById('studentEmail').value.trim();
    const phone = document.getElementById('studentPhone').value.trim();
    if (!name || !cls || !sem) { showNotification('Please fill the required fields', 'error'); return; }

    const btn = e.target.querySelector('button[type="submit"]');
    setBusy(btn, true);
    try {
        // Attendance and submissions are matched by name, so names must be unique per class/semester
        const sameClass = await db.collection('students').where('class', '==', cls).where('semester', '==', sem).get();
        const dup = sameClass.docs.find(d => d.id !== id && (d.data().name || '').trim().toLowerCase() === name.toLowerCase());
        if (dup) {
            showNotification('A student with this name already exists in this class and semester. Add a surname or initial to tell them apart.', 'error');
            return;
        }

        let old = null;
        if (id) {
            const od = await db.collection('students').doc(id).get();
            old = od.exists ? od.data() : null;
        }

        const data = { name, class: cls, semester: sem, email, phone, updatedAt: serverTime() };
        if (id) await db.collection('students').doc(id).update(data);
        else { data.createdAt = serverTime(); await db.collection('students').add(data); }

        if (old && old.name !== name) await renameStudentRecords(id, old, name);

        closeAllModals();
        loadStudentsList();
        loadDashboardStats();
        showNotification('Student saved', 'success');
    } catch (err) {
        showNotification('Error: ' + err.message, 'error');
    } finally {
        setBusy(btn, false);
    }
}

/* Keep attendance & submissions linked when a student's name is corrected */
async function renameStudentRecords(studentId, old, newName) {
    try {
        const [att, subs] = await Promise.all([
            db.collection('attendance').where('class', '==', old.class)
                .where('semester', '==', String(old.semester)).where('studentName', '==', old.name).get(),
            db.collection('submissions').where('studentClass', '==', old.class)
                .where('studentSemester', '==', old.semester).where('studentName', '==', old.name).get()
        ]);
        const ops = [];
        att.forEach(d => ops.push(b => b.update(d.ref, { studentName: newName, studentId })));
        subs.forEach(d => ops.push(b => b.update(d.ref, { studentName: newName, studentId })));
        ops.push(b => b.set(db.collection('attendance_summary').doc(studentId), { studentName: newName }, { merge: true }));
        await commitInChunks(ops);
    } catch (err) {
        console.warn('Rename propagation failed:', err);
        showNotification('Name saved, but old attendance/submission records could not be relinked: ' + err.message, 'error');
    }
}

window.editStudent = async function (id) {
    const d = await db.collection('students').doc(id).get();
    if (d.exists) openStudentModal({ id: d.id, ...d.data() });
};

window.deleteStudent = async function (id) {
    const st = adminStudents.find(s => s.id === id);
    if (!confirm(`Delete ${st ? st.name : 'this student'}? Their past attendance and submission records are kept.`)) return;
    try {
        await db.collection('students').doc(id).delete();
        db.collection('attendance_summary').doc(id).delete().catch(() => {});
        loadStudentsList();
        loadDashboardStats();
        showNotification('Student deleted', 'success');
    } catch (e) { showNotification(e.message, 'error'); }
};

/* ---------------------------------------------------------
   8d. ASSIGNMENTS
   --------------------------------------------------------- */
async function loadAssignmentsList() {
    const c = document.getElementById('assignmentsList');
    if (!c) return;
    c.innerHTML = '<div class="loading-spinner"><i class="fas fa-circle-notch fa-spin"></i></div>';
    try {
        const snap = await db.collection('assignments').orderBy('createdAt', 'desc').get();
        if (snap.empty) { c.innerHTML = '<p class="no-data">No assignments yet. Click "Create Assignment".</p>'; updateAssignmentFilter(); return; }
        c.innerHTML = snap.docs.map(doc => {
            const a = doc.data();
            const dl = deadlineInfo(a.deadline);
            return `
                <div class="assignment-card admin">
                    <div class="assignment-header">
                        <h3>${esc(a.title)}</h3>
                        <span class="class-badge">Class ${esc(a.class)} - Sem ${esc(a.semester)}</span>
                    </div>
                    <p>${esc(a.description)}</p>
                    <div class="assignment-meta">
                        <span><i class="fas fa-calendar"></i> ${formatDate(a.deadline, 'N/A')}</span>
                        <span class="status-badge ${dl.overdue ? 'absent' : 'present'}">${esc(dl.label)}</span>
                        <span><i class="fas fa-star"></i> Marks: ${esc(a.totalMarks || 'N/A')}</span>
                    </div>
                    <div class="assignment-actions">
                        <a href="${esc(safeUrl(a.driveLink))}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm" title="Open question paper"><i class="fas fa-external-link-alt"></i></a>
                        <button class="btn btn-danger btn-sm" title="Delete" onclick="deleteAssignment('${esc(doc.id)}')"><i class="fas fa-trash"></i></button>
                    </div>
                </div>`;
        }).join('');
        updateAssignmentFilter();
    } catch (e) { console.error(e); c.innerHTML = '<p class="error">Error loading assignments</p>'; }
}

function openAssignmentModal() {
    const m = document.getElementById('assignmentModal');
    if (!m) return;
    document.getElementById('assignmentForm').reset();
    updateAssignmentSemesterOptions();
    const dl = document.getElementById('assignmentDeadline');
    if (dl) dl.min = todayISO();
    m.style.display = 'block';
}

function updateAssignmentSemesterOptions() {
    const cls = document.getElementById('assignmentClass')?.value || '11';
    populateSemesterSelect(document.getElementById('assignmentSemester'), cls);
}

async function handleAssignmentSubmit(e) {
    e.preventDefault();
    const driveLink = document.getElementById('assignmentDriveLink').value.trim();
    if (safeUrl(driveLink) === '#') { showNotification('The Drive link must start with https://', 'error'); return; }

    const data = {
        title: document.getElementById('assignmentTitle').value.trim(),
        description: document.getElementById('assignmentDesc').value.trim(),
        class: document.getElementById('assignmentClass').value,
        semester: document.getElementById('assignmentSemester').value,
        deadline: document.getElementById('assignmentDeadline').value,
        driveLink,
        totalMarks: parseInt(document.getElementById('totalMarks').value) || null,
        status: 'active',
        createdAt: serverTime()
    };
    const btn = e.target.querySelector('button[type="submit"]');
    setBusy(btn, true);
    try {
        await db.collection('assignments').add(data);
        _assignmentMap = null;
        closeAllModals();
        loadAssignmentsList();
        loadDashboardStats();
        showNotification('Assignment created', 'success');
    } catch (err) {
        showNotification(err.message, 'error');
    } finally {
        setBusy(btn, false);
    }
}

window.deleteAssignment = async function (id) {
    if (!confirm('Delete this assignment? Students will no longer see it. Existing submissions are kept.')) return;
    try {
        await db.collection('assignments').doc(id).delete();
        _assignmentMap = null;
        loadAssignmentsList();
        loadDashboardStats();
        showNotification('Assignment deleted', 'success');
    } catch (e) { showNotification(e.message, 'error'); }
};

/* ---------------------------------------------------------
   8e. ATTENDANCE (ADMIN)
   --------------------------------------------------------- */
function updateAttendanceAdminSemester() {
    const c = document.getElementById('attendanceClass')?.value;
    populateSemesterSelect(document.getElementById('attendanceSemester'), c, 'Select Semester');
}

async function loadAttendanceStudents() {
    const c = document.getElementById('attendanceClass')?.value;
    const s = document.getElementById('attendanceSemester')?.value;
    const d = document.getElementById('attendanceDate')?.value;
    if (!c || !s || !d) { showNotification('Select class, semester and date', 'error'); return; }

    const tbody = document.getElementById('attendanceList');
    const cont = document.getElementById('attendanceTableContainer');
    const note = document.getElementById('attendanceNote');
    tbody.innerHTML = '<tr><td colspan="3" class="text-center">Loading...</td></tr>';
    cont.style.display = 'block';

    try {
        const [studSnap, attSnap] = await Promise.all([
            db.collection('students').where('class', '==', c).where('semester', '==', s).get(),
            db.collection('attendance').where('date', '==', d).where('class', '==', c).where('semester', '==', s).get()
        ]);
        attendanceRoster = sortByName(studSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        if (!attendanceRoster.length) {
            tbody.innerHTML = '<tr><td colspan="3" class="text-center">No students in this class/semester</td></tr>';
            if (note) note.textContent = '';
            updateAttendanceTally();
            return;
        }

        const byId = new Map(), byName = new Map();
        attSnap.forEach(doc => {
            const r = doc.data();
            if (r.studentId) byId.set(r.studentId, r.status);
            byName.set(r.studentName, r.status);
        });

        if (note) {
            note.className = 'att-note ' + (attSnap.empty ? 'new' : 'existing');
            note.innerHTML = attSnap.empty
                ? `<i class="fas fa-info-circle"></i> New register for ${esc(formatDate(d))}. Everyone starts as Present.`
                : `<i class="fas fa-history"></i> Attendance for ${esc(formatDate(d))} was already saved. Saving again updates it (no duplicates).`;
        }

        tbody.innerHTML = attendanceRoster.map(st => {
            const cur = byId.get(st.id) || byName.get(st.name) || 'present';
            return `
                <tr data-student-id="${esc(st.id)}">
                    <td>${esc(st.name)}</td>
                    <td>
                        <select class="attendance-status" aria-label="Status for ${esc(st.name)}">
                            <option value="present" ${cur === 'present' ? 'selected' : ''}>Present</option>
                            <option value="absent" ${cur === 'absent' ? 'selected' : ''}>Absent</option>
                            <option value="late" ${cur === 'late' ? 'selected' : ''}>Late</option>
                        </select>
                    </td>
                    <td>
                        <button class="btn-icon" title="Present" onclick="markSingleAttendance(this,'present')"><i class="fas fa-check-circle" style="color:#27ae60"></i></button>
                        <button class="btn-icon" title="Absent" onclick="markSingleAttendance(this,'absent')"><i class="fas fa-times-circle" style="color:#e74c3c"></i></button>
                        <button class="btn-icon" title="Late" onclick="markSingleAttendance(this,'late')"><i class="fas fa-clock" style="color:#f39c12"></i></button>
                    </td>
                </tr>`;
        }).join('');
        updateAttendanceTally();
    } catch (e) {
        console.error(e);
        tbody.innerHTML = '<tr><td colspan="3" class="error">Error loading students</td></tr>';
    }
}

window.markSingleAttendance = function (btn, status) {
    const sel = btn.closest('tr').querySelector('.attendance-status');
    if (sel) sel.value = status;
    updateAttendanceTally();
};

function markAllPresent() {
    document.querySelectorAll('.attendance-status').forEach(s => (s.value = 'present'));
    updateAttendanceTally();
}

function updateAttendanceTally() {
    const el = document.getElementById('attendanceTally');
    if (!el) return;
    const counts = { present: 0, absent: 0, late: 0 };
    document.querySelectorAll('#attendanceList .attendance-status').forEach(s => { counts[s.value]++; });
    const total = counts.present + counts.absent + counts.late;
    el.innerHTML = total ? `
        <span class="tally-chip present">Present: ${counts.present}</span>
        <span class="tally-chip absent">Absent: ${counts.absent}</span>
        <span class="tally-chip late">Late: ${counts.late}</span>
        <span class="tally-chip">Total: ${total}</span>` : '';
}

async function saveAttendance() {
    const c = document.getElementById('attendanceClass')?.value;
    const s = document.getElementById('attendanceSemester')?.value;
    const d = document.getElementById('attendanceDate')?.value;
    if (!c || !s || !d) { showNotification('Select class, semester and date', 'error'); return; }

    const rows = [...document.querySelectorAll('#attendanceList tr[data-student-id]')];
    if (!rows.length) { showNotification('Load the students first', 'error'); return; }

    const btn = document.getElementById('saveAttendance');
    setBusy(btn, true, '<i class="fas fa-circle-notch fa-spin"></i> Saving...');

    try {
        const ops = [];
        const newIds = new Set();
        const rosterNames = new Set();
        const rosterIds = new Set();

        rows.forEach(r => {
            const sid = r.dataset.studentId;
            const st = attendanceRoster.find(x => x.id === sid);
            if (!st) return;
            rosterIds.add(sid);
            rosterNames.add(st.name);
            // One document per student per date → re-saving updates instead of duplicating
            const docId = `${d}_${sid}`;
            newIds.add(docId);
            const status = r.querySelector('.attendance-status').value;
            ops.push(b => b.set(db.collection('attendance').doc(docId), {
                date: d, class: c, semester: s,
                studentId: sid, studentName: st.name, status,
                markedAt: serverTime()
            }));
        });

        // Remove older duplicate records for these students on this date
        const existing = await db.collection('attendance')
            .where('date', '==', d).where('class', '==', c).where('semester', '==', s).get();
        existing.forEach(doc => {
            const r = doc.data();
            const belongs = (r.studentId && rosterIds.has(r.studentId)) || rosterNames.has(r.studentName);
            if (!newIds.has(doc.id) && belongs) ops.push(b => b.delete(doc.ref));
        });

        await commitInChunks(ops);
        await updateAttendanceSummaries(c, s).catch(err => console.warn('Summary update failed:', err));

        const note = document.getElementById('attendanceNote');
        if (note) {
            note.className = 'att-note existing';
            note.innerHTML = `<i class="fas fa-check-circle"></i> Saved for ${esc(formatDate(d))}. Saving again updates it (no duplicates).`;
        }
        showNotification('Attendance saved', 'success');
        loadDashboardStats();
    } catch (e) {
        console.error(e);
        showNotification('Could not save attendance: ' + e.message, 'error');
    } finally {
        setBusy(btn, false);
    }
}

/* Keep attendance_summary/{studentId} up to date (used by reports & other tools) */
async function updateAttendanceSummaries(cls, sem) {
    const [studSnap, attSnap] = await Promise.all([
        db.collection('students').where('class', '==', cls).where('semester', '==', sem).get(),
        db.collection('attendance').where('class', '==', cls).where('semester', '==', sem).get()
    ]);
    const byName = new Map();
    attSnap.forEach(doc => {
        const r = doc.data();
        if (!byName.has(r.studentName)) byName.set(r.studentName, []);
        byName.get(r.studentName).push(r);
    });
    const ops = [];
    studSnap.forEach(doc => {
        const st = doc.data();
        const sum = summarizeAttendance(dedupeAttendance(byName.get(st.name) || []));
        ops.push(b => b.set(db.collection('attendance_summary').doc(doc.id), {
            studentId: doc.id, studentName: st.name, class: cls, semester: sem,
            ...sum, updatedAt: serverTime()
        }));
    });
    await commitInChunks(ops);
}

/* ---------------------------------------------------------
   8f. SUBMISSIONS & GRADING
   --------------------------------------------------------- */
async function loadSubmissions() {
    const f = document.getElementById('filterAssignment')?.value;
    const g = document.getElementById('submissionsGrid');
    if (!g) return;
    g.innerHTML = '<div class="loading-spinner"><i class="fas fa-circle-notch fa-spin"></i></div>';
    try {
        const base = db.collection('submissions');
        const [snap, aMap] = await Promise.all([
            (f ? base.where('assignmentId', '==', f) : base).get(),
            getAssignmentMap().catch(() => new Map())
        ]);
        const subs = snap.docs.map(d => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (parseDate(b.submittedAt) || 0) - (parseDate(a.submittedAt) || 0));

        if (!subs.length) { g.innerHTML = '<p class="no-data">No submissions yet</p>'; return; }

        g.innerHTML = subs.map(s => {
            const a = aMap.get(s.assignmentId) || {};
            const title = s.assignmentTitle || a.title || s.assignmentId || '';
            const total = s.totalMarks ?? a.totalMarks;
            const marks = isGraded(s) ? `${esc(s.marks)}${total ? ' / ' + esc(total) : ''}` : 'Not graded';
            const link = s.driveLink
                ? `<a href="${esc(safeUrl(s.driveLink))}" target="_blank" rel="noopener" class="submission-link"><i class="fab fa-google-drive"></i> View file</a>`
                : `<span class="submission-link muted"><i class="fab fa-google-drive"></i> ${esc(s.fileName || 'File')} — in the Drive upload folder</span>`;
            return `
                <div class="submission-card">
                    <div class="submission-header">
                        <h3>${esc(s.studentName)}</h3>
                        <span class="status-badge ${s.status === 'graded' ? 'graded' : 'submitted'}">${esc(s.status || 'submitted')}</span>
                    </div>
                    <div class="submission-details">
                        <p><i class="fas fa-book"></i> ${esc(title)}</p>
                        <p><i class="fas fa-users"></i> Class ${esc(s.studentClass)} - Sem ${esc(s.studentSemester)}</p>
                        <p><i class="fas fa-calendar"></i> ${formatDate(s.submittedAt)} ${s.late ? '<span class="status-badge late-sub">Late</span>' : ''}</p>
                        <p><i class="fas fa-star"></i> ${marks}</p>
                        ${s.comments ? `<p><i class="fas fa-comment"></i> ${esc(s.comments)}</p>` : ''}
                    </div>
                    ${link}
                    <div class="submission-actions">
                        <button class="btn btn-primary btn-sm" onclick="openGradeModal('${esc(s.id)}')"><i class="fas fa-star"></i> ${isGraded(s) ? 'Re-grade' : 'Grade'}</button>
                    </div>
                </div>`;
        }).join('');
    } catch (e) { console.error(e); g.innerHTML = '<p class="error">Error loading submissions</p>'; }
}

async function updateAssignmentFilter() {
    const sel = document.getElementById('filterAssignment');
    if (!sel) return;
    const current = sel.value;
    try {
        _assignmentMap = null;
        const aMap = await getAssignmentMap();
        sel.innerHTML = '<option value="">All Assignments</option>' +
            [...aMap.entries()].map(([id, a]) =>
                `<option value="${esc(id)}">${esc(a.title || id)} (Class ${esc(a.class)} - Sem ${esc(a.semester)})</option>`).join('');
        if ([...sel.options].some(o => o.value === current)) sel.value = current;
    } catch (e) { console.error(e); }
}

window.openGradeModal = async function (id) {
    const m = document.getElementById('gradeModal');
    const d = await db.collection('submissions').doc(id).get();
    if (!d.exists) return;
    const s = d.data();
    const aMap = await getAssignmentMap().catch(() => new Map());
    const a = aMap.get(s.assignmentId) || {};
    const total = Number(s.totalMarks ?? a.totalMarks) || null;

    document.getElementById('gradeSubmissionId').value = id;
    const marksIn = document.getElementById('obtainedMarks');
    marksIn.value = isGraded(s) ? s.marks : '';
    if (total) marksIn.max = total; else marksIn.removeAttribute('max');
    const totLabel = document.getElementById('gradeTotalLabel');
    if (totLabel) totLabel.textContent = total ? `(out of ${total})` : '';
    document.getElementById('gradeFeedback').value = s.feedback || '';
    document.getElementById('submissionInfo').innerHTML = `
        <p><strong>Student:</strong> ${esc(s.studentName)} (Class ${esc(s.studentClass)} - Sem ${esc(s.studentSemester)})</p>
        <p><strong>Assignment:</strong> ${esc(s.assignmentTitle || a.title || s.assignmentId)}</p>
        <p><strong>Submitted:</strong> ${formatDate(s.submittedAt)}${s.late ? ' <span class="status-badge late-sub">Late</span>' : ''}</p>
        ${s.comments ? `<p><strong>Student's note:</strong> ${esc(s.comments)}</p>` : ''}`;
    m.style.display = 'block';
    setTimeout(() => marksIn.focus(), 50);

    document.getElementById('gradeForm').onsubmit = async function (e) {
        e.preventDefault();
        const marks = parseFloat(marksIn.value);
        if (isNaN(marks) || marks < 0) { showNotification('Enter valid marks', 'error'); return; }
        if (total && marks > total) { showNotification(`Marks cannot exceed ${total}`, 'error'); return; }
        const fb = document.getElementById('gradeFeedback').value.trim();
        const btn = e.target.querySelector('button[type="submit"]');
        setBusy(btn, true);
        try {
            await db.collection('submissions').doc(id).update({
                marks, feedback: fb, status: 'graded',
                totalMarks: total,
                gradedAt: serverTime()
            });
            closeAllModals();
            loadSubmissions();
            loadDashboardStats();
            showNotification('Grade saved', 'success');
        } catch (err) {
            showNotification(err.message, 'error');
        } finally {
            setBusy(btn, false);
        }
    };
};

/* ---------------------------------------------------------
   8g. REPORTS (computed from the raw records, so always accurate)
   --------------------------------------------------------- */
window.generateReport = async function (type) {
    const btn = (typeof event !== 'undefined' && event?.target?.closest) ? event.target.closest('button') : null;
    setBusy(btn, true, '<i class="fas fa-circle-notch fa-spin"></i> Generating...');
    try {
        if (type === 'attendance') await generateAttendanceReport();
        else if (type === 'marks') await generateMarksReport();
        else if (type === 'performance') await generatePerformanceReport();
        showNotification('Report downloaded', 'success');
    } catch (e) {
        console.error(e);
        showNotification('Could not generate report: ' + e.message, 'error');
    } finally {
        setBusy(btn, false);
    }
};

const classOrder = c => ({ '11': 1, '12': 2, 'BSc': 3 }[c] || 9);
const sortStudentsForReport = arr => arr.sort((a, b) =>
    classOrder(a.class) - classOrder(b.class) || Number(a.semester) - Number(b.semester) ||
    (a.name || '').localeCompare(b.name || ''));

async function generateAttendanceReport() {
    const [studSnap, attSnap] = await Promise.all([
        db.collection('students').get(),
        db.collection('attendance').get()
    ]);
    const att = groupAttendance(attSnap);
    const students = sortStudentsForReport(studSnap.docs.map(d => d.data()));
    const rows = [['Student Name', 'Class', 'Semester', 'Total', 'Present', 'Absent', 'Late', 'Attendance %', `Below ${SITE_SETTINGS.minAttendance}%?`]];
    students.forEach(st => {
        const s = att.get(`${st.name}|${st.class}|${st.semester}`) || summarizeAttendance([]);
        rows.push([st.name, st.class, st.semester, s.totalClasses, s.present, s.absent, s.late, s.percentage,
            s.totalClasses && s.percentage < SITE_SETTINGS.minAttendance ? 'YES' : '']);
    });
    downloadCSV(toCSV(rows), `attendance-report-${todayISO()}.csv`);
}

async function generateMarksReport() {
    const [snap, aMap] = await Promise.all([
        db.collection('submissions').where('status', '==', 'graded').get(),
        getAssignmentMap()
    ]);
    const rows = [['Student', 'Class', 'Semester', 'Assignment', 'Marks', 'Total', 'Percentage', 'Late', 'Feedback', 'Submitted']];
    snap.docs.map(d => d.data())
        .sort((a, b) => (a.studentName || '').localeCompare(b.studentName || ''))
        .forEach(d => {
            const a = aMap.get(d.assignmentId) || {};
            const total = Number(d.totalMarks ?? a.totalMarks) || '';
            rows.push([
                d.studentName, d.studentClass, d.studentSemester,
                d.assignmentTitle || a.title || d.assignmentId,
                d.marks, total, total ? ((d.marks / total) * 100).toFixed(1) : '',
                d.late ? 'Yes' : '', d.feedback || '', formatDate(d.submittedAt, '')
            ]);
        });
    downloadCSV(toCSV(rows), `marks-report-${todayISO()}.csv`);
}

async function generatePerformanceReport() {
    const [studSnap, attSnap, subSnap, aMap] = await Promise.all([
        db.collection('students').get(),
        db.collection('attendance').get(),
        db.collection('submissions').get(),
        getAssignmentMap()
    ]);
    const att = groupAttendance(attSnap);
    const subsByStudent = new Map();
    subSnap.forEach(doc => {
        const s = doc.data();
        const key = `${s.studentName}|${s.studentClass}|${s.studentSemester}`;
        if (!subsByStudent.has(key)) subsByStudent.set(key, []);
        subsByStudent.get(key).push(s);
    });

    const rows = [['Name', 'Class', 'Semester', 'Attendance %', 'Submissions', 'Graded', 'Avg Score %']];
    sortStudentsForReport(studSnap.docs.map(d => d.data())).forEach(st => {
        const key = `${st.name}|${st.class}|${st.semester}`;
        const a = att.get(key) || summarizeAttendance([]);
        const subs = subsByStudent.get(key) || [];
        const pcts = subs.filter(isGraded).map(s => {
            const tot = Number(s.totalMarks ?? aMap.get(s.assignmentId)?.totalMarks);
            return tot > 0 ? (s.marks / tot) * 100 : null;
        }).filter(v => v !== null);
        const avg = pcts.length ? (pcts.reduce((x, y) => x + y, 0) / pcts.length).toFixed(1) : '';
        rows.push([st.name, st.class, st.semester, a.percentage, subs.length, subs.filter(isGraded).length, avg]);
    });
    downloadCSV(toCSV(rows), `performance-report-${todayISO()}.csv`);
}

/* ---------------------------------------------------------
   9. INITIALISATION DISPATCHER
   --------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', () => {
    setupMobileMenu();
    setupFooterYear();
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAllModals(); });

    if (!db) {
        console.error('Firebase did not load — check the internet connection or script tags.');
    }

    const page = document.body.dataset.page;
    switch (page) {
        case 'home':       initHomePage(); break;
        case 'feedback':   initFeedbackPage(); break;
        case 'semester':   initSemesterPage(); break;
        case 'homework':   initHomeworkPage(); break;
        case 'attendance': initAttendancePage(); break;
        case 'admin':      initAdminPage(); break;
        default: console.log('No page init for:', page);
    }
});
