
/* =====================================================
   BILAL SCHOOL MANAGEMENT SYSTEM
   COMPLETE APP.JS - UPDATED
   PART 1 OF 3
   ===================================================== */

const SUPABASE_URL = "https://twhoqqrhxeyawrkocuck.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_WYcm_P5x2q6oAGK5HNaXwA_3rmOKApS";

const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));

const DATA_KEY = "bilalSchoolData";
const LANG_KEY = "bilalLang";

const GRADES = [
  "KG 1", "KG 2", "KG 3",
  "Grade 1", "Grade 2", "Grade 3",
  "Grade 4", "Grade 5", "Grade 6",
  "Grade 7", "Grade 8", "Grade 9",
  "Grade 10", "Grade 11", "Grade 12"
];

const emptyData = {
  students: [],
  teachers: [],
  attendance: [],
  exams: [],
  fees: [],
  homework: [],
  submissions: []
};

let data = loadData();
let supabaseClient = null;
let currentUser = null;
let currentProfile = null;

function today() {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function makeId(prefix) {
  return prefix + "-" + Date.now().toString(36).toUpperCase() +
    "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
}

function escapeHTML(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#039;"
  })[c]);
}

function loadData() {
  try {
    const saved = JSON.parse(localStorage.getItem(DATA_KEY));
    if (!saved || typeof saved !== "object") {
      return JSON.parse(JSON.stringify(emptyData));
    }
    Object.keys(emptyData).forEach(key => {
      if (!Array.isArray(saved[key])) saved[key] = [];
    });
    return saved;
  } catch (error) {
    return JSON.parse(JSON.stringify(emptyData));
  }
}

function saveData() {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(data));
    updateDashboard();
  } catch (error) {
    alert("Unable to save data. Browser storage may be full.");
  }
}

function showToast(message) {
  const el = $("#toast");
  if (!el) {
    alert(message);
    return;
  }
  el.textContent = message;
  el.classList.add("show");
  if (showToast.timer) clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => el.classList.remove("show"), 3000);
}

function setMessage(selector, message, success) {
  const el = $(selector);
  if (!el) return;
  el.textContent = message;
  el.style.color = success ? "#16834a" : "#c0392b";
}

function getFormData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function formatMoney(amount) {
  return Number(amount || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }) + " ETB";
}

function getStudent(id) {
  return data.students.find(s => s.id === id);
}

function studentName(id) {
  const s = getStudent(id);
  return s ? s.name : "Unknown student";
}

function gradeOptions() {
  return GRADES.map(g =>
    `<option value="${escapeHTML(g)}">${escapeHTML(g)}</option>`
  ).join("");
}

function studentOptions() {
  return data.students.map(s =>
    `<option value="${escapeHTML(s.id)}">${escapeHTML(s.name)} (${escapeHTML(s.grade)})</option>`
  ).join("");
}

/* SUPABASE */

function initializeSupabase() {
  if (!window.supabase || !window.supabase.createClient) {
    setMessage("#loginMessage", "Supabase library did not load.", false);
    return false;
  }

  supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
  );
  return true;
}

/* LOGIN */

function showLogin(message) {
  if ($("#loginScreen")) $("#loginScreen").hidden = false;
  if ($("#appShell")) $("#appShell").hidden = true;
  if (message) setMessage("#loginMessage", message, false);
}

async function loadProfile(user) {
  const result = await supabaseClient
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (result.error || !result.data) {
    throw new Error(result.error?.message || "Profile not found.");
  }

  const status = String(result.data.status || "").trim().toLowerCase();
  if (status !== "approved") {
    throw new Error("Your account is not approved yet.");
  }

  result.data.role = String(result.data.role || "").trim().toLowerCase();
  currentProfile = result.data;
  currentUser = user;
  return result.data;
}

function showApplication(profile) {
  currentProfile = profile;
  $("#loginScreen").hidden = true;
  $("#appShell").hidden = false;

  const name = profile.full_name || profile.email || "User";
  $("#currentUser").textContent = name + " (" + profile.role + ")";

  if ($("#usersMenu")) {
    $("#usersMenu").hidden = profile.role !== "admin";
  }

  initializeApplication();
}

async function handleLogin(event) {
  event.preventDefault();

  if (!supabaseClient) {
    showToast("Supabase connection is not ready.");
    return;
  }

  const email = $("#loginEmail").value.trim();
  const password = $("#loginPassword").value;
  const button = $("#loginForm button[type='submit']");

  button.disabled = true;
  button.textContent = "Please wait...";
  setMessage("#loginMessage", "Checking your account...", true);

  try {
    const result = await supabaseClient.auth.signInWithPassword({
      email,
      password
    });

    if (result.error) throw result.error;

    const profile = await loadProfile(result.data.user);
    showApplication(profile);

  } catch (error) {
    console.error("Login error:", error);
    await supabaseClient.auth.signOut();
    currentUser = null;
    currentProfile = null;
    showLogin(error.message || "Login failed.");
  } finally {
    button.disabled = false;
    button.textContent = "Login";
  }
}

async function handleSignup(event) {
  event.preventDefault();

  const name = $("#signupName").value.trim();
  const email = $("#signupEmail").value.trim();
  const password = $("#signupPassword").value;

  if (password.length < 8) {
    setMessage("#signupMessage", "Password must contain at least 8 characters.", false);
    return;
  }

  const button = $("#signupForm button[type='submit']");
  button.disabled = true;
  button.textContent = "Registering...";

  try {
    const result = await supabaseClient.auth.signUp({
      email,
      password,
      options: { data: { full_name: name } }
    });

    if (result.error) throw result.error;
    if (result.data.session) await supabaseClient.auth.signOut();

    $("#signupForm").reset();
    setMessage(
      "#signupMessage",
      "Registration successful. Wait for administrator approval.",
      true
    );
  } catch (error) {
    setMessage("#signupMessage", error.message || "Registration failed.", false);
  } finally {
    button.disabled = false;
    button.textContent = "Sign Up";
  }
}

async function handleLogout() {
  if (!confirm("Are you sure you want to logout?")) return;

  const result = await supabaseClient.auth.signOut();
  if (result.error) {
    showToast(result.error.message);
    return;
  }

  currentUser = null;
  currentProfile = null;
  $("#appShell").hidden = true;
  $("#loginScreen").hidden = false;
  $("#loginForm").reset();
  $("#signupForm").reset();
  setMessage("#loginMessage", "You have logged out.", true);
}

async function restoreSession() {
  try {
    const result = await supabaseClient.auth.getSession();
    if (result.error) throw result.error;

    if (!result.data.session) {
      showLogin();
      return;
    }

    const profile = await loadProfile(result.data.session.user);
    showApplication(profile);

  } catch (error) {
    console.error("Session error:", error);
    await supabaseClient.auth.signOut();
    currentUser = null;
    currentProfile = null;
    showLogin(error.message);
  }
}

/* INITIALIZATION */

function initializeApplication() {
  if ($("#year")) $("#year").textContent = new Date().getFullYear();

  initializeSelects();
  ensureFeeFields();
  setupNavigation();
  setupForms();
  setupButtons();
  setupSearch();
  setupLanguage();

  applyLanguage();
  renderAll();
  updateDashboard();
  showPage("dashboard");
}

function initializeSelects() {
  const studentGrade = $("#studentGrade");

  if (studentGrade) {
    studentGrade.innerHTML =
      '<option value="">Select grade</option>' + gradeOptions();
  }

  $$(".grade-select").forEach(select => {
    select.innerHTML =
      '<option value="">Select grade</option>' + gradeOptions();
  });

  if ($("#attendanceDate") && !$("#attendanceDate").value) {
    $("#attendanceDate").value = today();
  }

  if ($("#feeDate") && !$("#feeDate").value) {
    $("#feeDate").value = today();
  }

  refreshSelects();
}

function refreshSelects() {
  ["#examStudent", "#submissionStudent", "#feeStudent"].forEach(selector => {
    const select = $(selector);
    if (!select) return;

    const oldValue = select.value;
    select.innerHTML =
      '<option value="">Select student</option>' + studentOptions();
    if (oldValue) select.value = oldValue;
  });

  const homeworkSelect = $("#submissionHomework");

  if (homeworkSelect) {
    const oldValue = homeworkSelect.value;
    homeworkSelect.innerHTML =
      '<option value="">Select homework</option>' +
      data.homework.map(h =>
        `<option value="${escapeHTML(h.id)}">${escapeHTML(h.title)} - ${escapeHTML(h.grade)}</option>`
      ).join("");
    if (oldValue) homeworkSelect.value = oldValue;
  }
}

/* NAVIGATION */

function setupNavigation() {
  $$(".nav").forEach(button => {
    if (button.dataset.bound) return;
    button.dataset.bound = "true";
    button.addEventListener("click", () => showPage(button.dataset.page));
  });

  $$("[data-goto]").forEach(button => {
    if (button.dataset.bound) return;
    button.dataset.bound = "true";
    button.addEventListener("click", () => showPage(button.dataset.goto));
  });
}

function showPage(page) {
  if (page === "users" &&
      (!currentProfile || currentProfile.role !== "admin")) {
    showToast("Only administrators can access User Management.");
    return;
  }

  $$(".page").forEach(section => {
    section.hidden = section.id !== page + "Page";
  });

  $$(".nav").forEach(button => {
    button.classList.toggle("active", button.dataset.page === page);
  });

  const titles = {
    dashboard: "Dashboard",
    students: "Students",
    teachers: "Teachers",
    attendance: "Attendance",
    exams: "Examinations",
    homework: "Homework & Exercises",
    fees: "School Fees",
    reports: "Reports",
    users: "User Management"
  };

  if ($("#pageTitle")) {
    $("#pageTitle").textContent = titles[page] || "Dashboard";
  }

  if (page === "attendance") renderAttendance();
  if (page === "fees") renderFees();
  if (page === "users") loadUsers();

  refreshSelects();
}

/* FORM AND BUTTON SETUP */

function setupForms() {
  const forms = [
    ["#studentForm", addStudent],
    ["#teacherForm", addTeacher],
    ["#examForm", addExam],
    ["#homeworkForm", addHomework],
    ["#submissionForm", addSubmission],
    ["#feeForm", addFee]
  ];

  forms.forEach(([selector, handler]) => {
    const form = $(selector);
    if (!form || form.dataset.bound) return;
    form.dataset.bound = "true";
    form.addEventListener("submit", handler);
  });
}

function bindClick(selector, handler) {
  const element = $(selector);
  if (!element || element.dataset.bound) return;
  element.dataset.bound = "true";
  element.addEventListener("click", handler);
}

function setupButtons() {
  bindClick("#logoutBtn", handleLogout);
  bindClick("#saveAttendance", saveAttendance);
  bindClick("#backupBtn", downloadBackup);
  bindClick("#reportStudents", exportStudents);
  bindClick("#reportFees", exportFees);
  bindClick("#reportExams", exportExams);
  bindClick("#exportStudents", exportStudents);

  const restore = $("#restoreFile");
  if (restore && !restore.dataset.bound) {
    restore.dataset.bound = "true";
    restore.addEventListener("change", restoreBackup);
  }

  const usersTable = $("#usersTable");

  if (usersTable && !usersTable.dataset.bound) {
    usersTable.dataset.bound = "true";

    usersTable.addEventListener("click", event => {
      const button = event.target.closest("[data-user-action]");
      if (button) updateUser(button.dataset.userId, button.dataset.userAction);
    });

    usersTable.addEventListener("change", event => {
      const select = event.target.closest("[data-user-role]");
      if (select) changeUserRole(select.dataset.userId, select.value);
    });
  }

  const language = $("#language");
  if (language && !language.dataset.bound) {
    language.dataset.bound = "true";
    language.addEventListener("change", applyLanguage);
  }

  [$("#attendanceGrade"), $("#attendanceDate")].forEach(element => {
    if (!element || element.dataset.bound) return;
    element.dataset.bound = "true";
    element.addEventListener("change", renderAttendance);
  });

  if (!document.documentElement.dataset.deleteBound) {
    document.documentElement.dataset.deleteBound = "true";

    document.addEventListener("click", event => {
      const student = event.target.closest("[data-delete-student]");
      const teacher = event.target.closest("[data-delete-teacher]");
      const exam = event.target.closest("[data-delete-exam]");
      const homework = event.target.closest("[data-delete-homework]");
      const fee = event.target.closest("[data-delete-fee]");

      if (student) deleteStudent(student.dataset.deleteStudent);
      if (teacher) deleteTeacher(teacher.dataset.deleteTeacher);
      if (exam) deleteExam(exam.dataset.deleteExam);
      if (homework) deleteHomework(homework.dataset.deleteHomework);
      if (fee) deleteFee(fee.dataset.deleteFee);
    });
  }
}

function setupSearch() {
  const search = $("#studentSearch");
  if (search && !search.dataset.bound) {
    search.dataset.bound = "true";
    search.addEventListener("input", () => renderStudents(search.value));
  }
}

/* STUDENTS */

function addStudent(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const values = getFormData(form);
  const id = (values.studentId || "").trim() || makeId("BIL");

  if (data.students.some(s => s.id.toLowerCase() === id.toLowerCase())) {
    showToast("This Student ID already exists.");
    return;
  }

  data.students.push({
    id,
    name: values.name.trim(),
    grade: values.grade,
    gender: values.gender,
    phone: (values.phone || "").trim(),
    createdAt: today()
  });

  saveData();
  form.reset();
  initializeSelects();
  renderAll();
  showToast("Student added successfully.");
}

function renderStudents(search = "") {
  const container = $("#studentsTable");
  if (!container) return;

  const term = search.toLowerCase();

  const students = data.students.filter(student =>
    student.name.toLowerCase().includes(term) ||
    student.id.toLowerCase().includes(term) ||
    student.grade.toLowerCase().includes(term)
  );

  if (!students.length) {
    container.innerHTML = '<p class="muted">No students found.</p>';
    return;
  }

  container.innerHTML = `
    <table>
      <thead>
        <tr><th>Student ID</th><th>Name</th><th>Grade</th>
        <th>Gender</th><th>Phone</th><th>Action</th></tr>
      </thead>
      <tbody>
        ${students.map(s => `
          <tr>
            <td>${escapeHTML(s.id)}</td>
            <td>${escapeHTML(s.name)}</td>
            <td>${escapeHTML(s.grade)}</td>
            <td>${escapeHTML(s.gender)}</td>
            <td>${escapeHTML(s.phone)}</td>
            <td>
              <button class="btn danger small"
                data-delete-student="${escapeHTML(s.id)}">Delete</button>
            </td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

function deleteStudent(id) {
  if (!confirm("Delete this student and related records?")) return;

  data.students = data.students.filter(s => s.id !== id);
  data.attendance = data.attendance.filter(a => a.studentId !== id);
  data.exams = data.exams.filter(e => e.studentId !== id);
  data.fees = data.fees.filter(f => f.studentId !== id);
  data.submissions = data.submissions.filter(s => s.studentId !== id);

  saveData();
  renderAll();
  refreshSelects();
  showToast("Student deleted successfully.");
}

/* =====================================================
   END PART 1
   ===================================================== */

/* =====================================================
   PART 2 — TEACHERS, ATTENDANCE, EXAMS, HOMEWORK,
   SUBMISSIONS AND MONTHLY FINANCE
   ===================================================== */

/* TEACHERS */

function addTeacher(form) {
  const data = Object.fromEntries(new FormData(form).entries());

  const name = String(data.name || "").trim();
  if (!name) {
    alert("Please enter teacher name.");
    return;
  }

  const teacher = {
    id: "T-" + Date.now(),
    name,
    email: String(data.email || "").trim(),
    phone: String(data.phone || "").trim(),
    subject: String(data.subject || "").trim(),
    className: String(data.className || "").trim(),
    createdAt: today()
  };

  db.teachers.push(teacher);
  saveData();
  form.reset();
  renderTeachers();
  initializeSelects();
  alert("Teacher added successfully.");
}

function renderTeachers() {
  const tbody = $("#teacherTableBody");
  if (!tbody) return;

  tbody.innerHTML = db.teachers.map(t => `
    <tr>
      <td>${escapeHTML(t.id)}</td>
      <td>${escapeHTML(t.name)}</td>
      <td>${escapeHTML(t.subject || "-")}</td>
      <td>${escapeHTML(t.className || "-")}</td>
      <td>${escapeHTML(t.phone || "-")}</td>
      <td>${escapeHTML(t.email || "-")}</td>
      <td>
        <button type="button" class="btn-danger"
          data-delete-teacher="${escapeHTML(t.id)}">Delete</button>
      </td>
    </tr>
  `).join("");

  const count = $("#teacherCount");
  if (count) count.textContent = db.teachers.length;
}

function deleteTeacher(id) {
  if (!confirm("Delete this teacher?")) return;

  db.teachers = db.teachers.filter(t => t.id !== id);
  saveData();
  renderTeachers();
  initializeSelects();
}

/* ATTENDANCE */

function addAttendance(form) {
  const data = Object.fromEntries(new FormData(form).entries());

  const studentId = data.studentId;
  const date = data.date || today();
  const status = data.status || "Present";

  if (!studentId) {
    alert("Please select a student.");
    return;
  }

  const existing = db.attendance.find(a =>
    a.studentId === studentId && a.date === date
  );

  if (existing) {
    existing.status = status;
    existing.remark = String(data.remark || "");
    alert("Attendance updated.");
  } else {
    db.attendance.push({
      id: "A-" + Date.now(),
      studentId,
      date,
      status,
      remark: String(data.remark || "")
    });
    alert("Attendance saved.");
  }

  saveData();
  form.reset();
  initializeSelects();
  renderAttendance();
  updateDashboard();
}

function renderAttendance() {
  const tbody = $("#attendanceTableBody");
  if (!tbody) return;

  tbody.innerHTML = db.attendance.slice().reverse().map(a => {
    const student = db.students.find(s => s.id === a.studentId);

    return `
      <tr>
        <td>${escapeHTML(student ? student.name : "Unknown")}</td>
        <td>${escapeHTML(a.date || "-")}</td>
        <td>${escapeHTML(a.status || "-")}</td>
        <td>${escapeHTML(a.remark || "-")}</td>
        <td>
          <button type="button" class="btn-danger"
            data-delete-attendance="${escapeHTML(a.id)}">Delete</button>
        </td>
      </tr>
    `;
  }).join("");

  const present = db.attendance.filter(a => a.status === "Present").length;
  const absent = db.attendance.filter(a => a.status === "Absent").length;
  const late = db.attendance.filter(a => a.status === "Late").length;

  if ($("#presentCount")) $("#presentCount").textContent = present;
  if ($("#absentCount")) $("#absentCount").textContent = absent;
  if ($("#lateCount")) $("#lateCount").textContent = late;
}

function deleteAttendance(id) {
  if (!confirm("Delete this attendance record?")) return;

  db.attendance = db.attendance.filter(a => a.id !== id);
  saveData();
  renderAttendance();
  updateDashboard();
}

/* EXAMINATIONS */

function addExam(form) {
  const data = Object.fromEntries(new FormData(form).entries());

  const studentId = data.studentId;
  const subject = String(data.subject || "").trim();
  const examName = String(data.examName || data.exam || "Semester Exam").trim();
  const score = Number(data.score);
  const semester = String(data.semester || "Semester 1").trim();

  if (!studentId || !subject || data.score === "") {
    alert("Please complete student, subject and score.");
    return;
  }

  if (!Number.isFinite(score) || score < 0 || score > 100) {
    alert("Score must be between 0 and 100.");
    return;
  }

  const exam = {
    id: "E-" + Date.now(),
    studentId,
    subject,
    examName,
    semester,
    score,
    date: data.date || today(),
    remark: String(data.remark || "")
  };

  db.exams.push(exam);
  saveData();
  form.reset();
  renderExams();
  updateDashboard();
  alert("Examination result saved.");
}

function gradeFromScore(score) {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  if (score >= 50) return "E";
  return "F";
}

function renderExams() {
  const tbody = $("#examTableBody");
  if (!tbody) return;

  tbody.innerHTML = db.exams.slice().reverse().map(e => {
    const student = db.students.find(s => s.id === e.studentId);
    const score = Number(e.score) || 0;

    return `
      <tr>
        <td>${escapeHTML(student ? student.name : "Unknown")}</td>
        <td>${escapeHTML(e.subject || "-")}</td>
        <td>${escapeHTML(e.examName || "-")}</td>
        <td>${escapeHTML(e.semester || "-")}</td>
        <td>${score}</td>
        <td>${gradeFromScore(score)}</td>
        <td>
          <button type="button" class="btn-danger"
            data-delete-exam="${escapeHTML(e.id)}">Delete</button>
        </td>
      </tr>
    `;
  }).join("");

  const count = $("#examCount");
  if (count) count.textContent = db.exams.length;
}

function deleteExam(id) {
  if (!confirm("Delete this examination result?")) return;

  db.exams = db.exams.filter(e => e.id !== id);
  saveData();
  renderExams();
  updateDashboard();
}

/* HOMEWORK */

function addHomework(form) {
  const data = Object.fromEntries(new FormData(form).entries());

  const title = String(data.title || "").trim();
  if (!title) {
    alert("Please enter homework title.");
    return;
  }

  const homework = {
    id: "H-" + Date.now(),
    title,
    subject: String(data.subject || "").trim(),
    className: String(data.className || "").trim(),
    type: String(data.type || "Assignment").trim(),
    dueDate: data.dueDate || "",
    instructions: String(data.instructions || ""),
    teacherId: currentProfile ? currentProfile.id : "",
    createdAt: today()
  };

  db.homework.push(homework);
  saveData();
  form.reset();
  renderHomework();
  alert("Homework created successfully.");
}

function renderHomework() {
  const tbody = $("#homeworkTableBody");
  if (!tbody) return;

  tbody.innerHTML = db.homework.slice().reverse().map(h => `
    <tr>
      <td>${escapeHTML(h.title || "-")}</td>
      <td>${escapeHTML(h.subject || "-")}</td>
      <td>${escapeHTML(h.className || "-")}</td>
      <td>${escapeHTML(h.type || "-")}</td>
      <td>${escapeHTML(h.dueDate || "-")}</td>
      <td>
        <button type="button" class="btn-danger"
          data-delete-homework="${escapeHTML(h.id)}">Delete</button>
      </td>
    </tr>
  `).join("");
}

function deleteHomework(id) {
  if (!confirm("Delete this homework?")) return;

  db.homework = db.homework.filter(h => h.id !== id);
  db.submissions = db.submissions.filter(s => s.homeworkId !== id);

  saveData();
  renderHomework();
  renderSubmissions();
}

/* HOMEWORK SUBMISSIONS */

function addSubmission(form) {
  const data = Object.fromEntries(new FormData(form).entries());

  const homeworkId = data.homeworkId;
  const studentId = data.studentId;

  if (!homeworkId || !studentId) {
    alert("Please select homework and student.");
    return;
  }

  const submission = {
    id: "SUB-" + Date.now(),
    homeworkId,
    studentId,
    answer: String(data.answer || data.text || ""),
    fileName: String(data.fileName || ""),
    score: data.score === "" || data.score == null ? null : Number(data.score),
    feedback: String(data.feedback || ""),
    submittedAt: today()
  };

  db.submissions.push(submission);
  saveData();
  form.reset();
  renderSubmissions();
  alert("Submission saved.");
}

function renderSubmissions() {
  const tbody = $("#submissionTableBody");
  if (!tbody) return;

  tbody.innerHTML = db.submissions.slice().reverse().map(s => {
    const student = db.students.find(x => x.id === s.studentId);
    const homework = db.homework.find(x => x.id === s.homeworkId);

    return `
      <tr>
        <td>${escapeHTML(student ? student.name : "Unknown")}</td>
        <td>${escapeHTML(homework ? homework.title : "Deleted homework")}</td>
        <td>${escapeHTML(s.submittedAt || "-")}</td>
        <td>${s.score == null ? "Not graded" : escapeHTML(s.score)}</td>
        <td>${escapeHTML(s.feedback || "-")}</td>
        <td>
          <button type="button" class="btn-danger"
            data-delete-submission="${escapeHTML(s.id)}">Delete</button>
        </td>
      </tr>
    `;
  }).join("");
}

function deleteSubmission(id) {
  if (!confirm("Delete this submission?")) return;

  db.submissions = db.submissions.filter(s => s.id !== id);
  saveData();
  renderSubmissions();
}

/* =====================================================
   MONTHLY FINANCE / SCHOOL FEES
   ===================================================== */

function canManageFees() {
  return !!currentProfile &&
    ["admin", "accountant"].includes(
      String(currentProfile.role || "").toLowerCase()
    );
}

/*
  Add missing monthly fee fields to the existing fee form.
  Existing amount field is treated as the installment amount.
*/

function ensureFeeFields() {
  const form = $("#feeForm");
  if (!form || form.dataset.monthlyFieldsReady === "yes") return;

  const amountInput = form.querySelector(
    '[name="amount"], #feeAmount, input[type="number"]'
  );

  if (amountInput) {
    amountInput.name = "amount";
    amountInput.id = amountInput.id || "feeAmount";
    amountInput.required = true;
    amountInput.min = "0.01";
    amountInput.step = "0.01";
  }

  if (!form.querySelector('[name="feeMonth"]')) {
    const monthLabel = document.createElement("label");
    monthLabel.textContent = "Fee Month";

    const monthInput = document.createElement("input");
    monthInput.type = "month";
    monthInput.name = "feeMonth";
    monthInput.id = "feeMonth";
    monthInput.required = true;
    monthInput.value = today().slice(0, 7);

    monthLabel.appendChild(monthInput);
    form.appendChild(monthLabel);
  }

  if (!form.querySelector('[name="monthlyFee"]')) {
    const feeLabel = document.createElement("label");
    feeLabel.textContent = "Full Monthly Fee (ETB)";

    const feeInput = document.createElement("input");
    feeInput.type = "number";
    feeInput.name = "monthlyFee";
    feeInput.id = "monthlyFee";
    feeInput.min = "0.01";
    feeInput.step = "0.01";
    feeInput.required = true;
    feeInput.placeholder = "Enter full monthly fee";

    feeLabel.appendChild(feeInput);
    form.appendChild(feeLabel);
  }

  form.dataset.monthlyFieldsReady = "yes";
}

/* Get total payment for one student in one month */

function getMonthlyPayments(studentId, month) {
  return db.fees.filter(f =>
    f.studentId === studentId &&
    (f.month || String(f.date || "").slice(0, 7)) === month
  );
}

function getMonthlyFeeAmount(studentId, month) {
  const records = getMonthlyPayments(studentId, month);

  const feeWithAmount = records.find(f => Number(f.monthlyFee) > 0);
  if (feeWithAmount) return Number(feeWithAmount.monthlyFee);

  const earlier = db.fees
    .filter(f => f.studentId === studentId && Number(f.monthlyFee) > 0)
    .sort((a, b) => String(b.month || b.date || "")
      .localeCompare(String(a.month || a.date || "")));

  return earlier.length ? Number(earlier[0].monthlyFee) : 0;
}

function getPaidAmount(studentId, month) {
  return getMonthlyPayments(studentId, month)
    .reduce((sum, f) => sum + (Number(f.amount) || 0), 0);
}

function getMonthlyFeeStatus(studentId, month) {
  const monthlyFee = getMonthlyFeeAmount(studentId, month);
  const paid = getPaidAmount(studentId, month);

  if (!monthlyFee) {
    return {
      status: "Not set",
      monthlyFee: 0,
      paid,
      remaining: 0
    };
  }

  const remaining = Math.max(0, monthlyFee - paid);

  return {
    status: remaining <= 0 ? "Paid" : "Unpaid",
    monthlyFee,
    paid,
    remaining
  };
}

/*
  Count overdue months from student's registration month
  until the previous month. The current month is not overdue.
*/

function getStudentFeeSummary(student) {
  const currentMonth = today().slice(0, 7);
  const startMonth = String(
    student.createdAt || student.admissionDate || today()
  ).slice(0, 7);

  let unpaidMonths = 0;
  let monthsChecked = 0;
  let totalDue = 0;

  const start = new Date(startMonth + "-01T00:00:00");
  const current = new Date(currentMonth + "-01T00:00:00");

  if (isNaN(start.getTime())) {
    return {
      unpaidMonths: 0,
      monthsChecked: 0,
      totalDue: 0,
      status: "Not set"
    };
  }

  const cursor = new Date(start);

  while (cursor < current) {
    const month = cursor.toISOString().slice(0, 7);
    const fee = getMonthlyFeeStatus(student.id, month);

    if (fee.monthlyFee > 0) {
      monthsChecked++;

      if (fee.remaining > 0) {
        unpaidMonths++;
        totalDue += fee.remaining;
      }
    }

    cursor.setMonth(cursor.getMonth() + 1);
  }

  let status = "Regular";

  if (monthsChecked === 0) status = "Not set";
  else if (unpaidMonths === 1) status = "One month unpaid";
  else if (unpaidMonths === 2) status = "Two months unpaid";
  else if (unpaidMonths >= 3) status = "Three or more months unpaid";

  return {
    unpaidMonths,
    monthsChecked,
    totalDue,
    status
  };
}

/* Save an installment payment */

function addFee(form) {
  if (!canManageFees()) {
    alert("Only Admin and Finance/Accountant can record school fees.");
    return;
  }

  const data = Object.fromEntries(new FormData(form).entries());

  const studentId = data.studentId;
  const month = data.feeMonth || today().slice(0, 7);
  const monthlyFee = Number(data.monthlyFee);
  const amount = Number(data.amount);
  const date = data.date || today();

  if (!studentId) {
    alert("Please select a student.");
    return;
  }

  if (!/^\d{4}-\d{2}$/.test(month)) {
    alert("Please select a valid fee month.");
    return;
  }

  if (!Number.isFinite(monthlyFee) || monthlyFee <= 0) {
    alert("Enter the full monthly fee amount.");
    return;
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    alert("Enter a valid payment amount.");
    return;
  }

  const alreadyPaid = getPaidAmount(studentId, month);
  const totalAfterPayment = alreadyPaid + amount;

  if (totalAfterPayment > monthlyFee) {
    alert(
      "Payment exceeds the monthly fee. Already paid: " +
      alreadyPaid + " ETB. Remaining: " +
      Math.max(0, monthlyFee - alreadyPaid) + " ETB."
    );
    return;
  }

  const existingRecords = getMonthlyPayments(studentId, month);
  if (existingRecords.some(f =>
    Number(f.monthlyFee) > 0 &&
    Number(f.monthlyFee) !== monthlyFee
  )) {
    alert("The monthly fee amount for this student and month is different from the previous record. Please check it.");
    return;
  }

  db.fees.push({
    id: "F-" + Date.now(),
    studentId,
    month,
    monthlyFee,
    amount,
    date,
    reference: String(data.reference || ""),
    recordedBy: currentProfile ? currentProfile.id : ""
  });

  saveData();
  form.reset();

  const monthInput = form.querySelector('[name="feeMonth"]');
  if (monthInput) monthInput.value = today().slice(0, 7);

  renderFees();
  updateDashboard();
  alert("Payment recorded successfully.");
}

/* Display finance table */

function renderFees() {
  const tbody = $("#feeTableBody");
  if (!tbody) return;

  tbody.innerHTML = db.fees.slice().reverse().map(f => {
    const student = db.students.find(s => s.id === f.studentId);
    const month = f.month || String(f.date || "").slice(0, 7);
    const monthlyFee = Number(f.monthlyFee) || 0;
    const paid = getPaidAmount(f.studentId, month);
    const remaining = monthlyFee
      ? Math.max(0, monthlyFee - paid)
      : 0;

    const status = !monthlyFee
      ? "Old record"
      : remaining <= 0 ? "Paid" : "Partial / Unpaid";

    return `
      <tr>
        <td>${escapeHTML(student ? student.name : "Unknown")}</td>
        <td>${escapeHTML(month || "-")}</td>
        <td>${monthlyFee.toFixed(2)} ETB</td>
        <td>${(Number(f.amount) || 0).toFixed(2)} ETB</td>
        <td>${remaining.toFixed(2)} ETB</td>
        <td>${escapeHTML(status)}</td>
        <td>${escapeHTML(f.date || "-")}</td>
        <td>${escapeHTML(f.reference || "-")}</td>
        <td>
          ${canManageFees() ? `
            <button type="button" class="btn-danger"
              data-delete-fee="${escapeHTML(f.id)}">Delete</button>
          ` : ""}
        </td>
      </tr>
    `;
  }).join("");

  renderFeeStudentSummary();
}

/* Student fee status and color */

function renderFeeStudentSummary() {
  const tbody = $("#feeStudentSummaryBody");
  if (!tbody) return;

  tbody.innerHTML = db.students.map(student => {
    const summary = getStudentFeeSummary(student);

    let color = "#198653";
    let label = "Regular";

    if (summary.status === "Not set") {
      color = "#777777";
      label = "Fee not set";
    } else if (summary.unpaidMonths === 1) {
      color = "#e58a00";
      label = "1 month unpaid";
    } else if (summary.unpaidMonths === 2) {
      color = "#1677d2";
      label = "2 months unpaid";
    } else if (summary.unpaidMonths >= 3) {
      color = "#d62828";
      label = "3+ months unpaid";
    }

    return `
      <tr>
        <td>${escapeHTML(student.name)}</td>
        <td>${summary.unpaidMonths}</td>
        <td>${summary.totalDue.toFixed(2)} ETB</td>
        <td>
          <span style="
            display:inline-block;
            padding:5px 10px;
            border-radius:6px;
            color:white;
            background:${color};
            font-weight:600;">
            ${escapeHTML(label)}
          </span>
        </td>
      </tr>
    `;
  }).join("");
}

function deleteFee(id) {
  if (!canManageFees()) {
    alert("Only Admin and Finance/Accountant can delete fee records.");
    return;
  }

  if (!confirm("Delete this fee payment record?")) return;

  db.fees = db.fees.filter(f => f.id !== id);
  saveData();
  renderFees();
  updateDashboard();
}

/* FINANCE REPORT TOTALS */

function getTotalFeesCollected() {
  return db.fees.reduce(
    (sum, fee) => sum + (Number(fee.amount) || 0),
    0
  );
}

function getFeesCollectedForMonth(month) {
  return db.fees
    .filter(f => (f.month || String(f.date || "").slice(0, 7)) === month)
    .reduce((sum, fee) => sum + (Number(fee.amount) || 0), 0);
}

/* =====================================================
   PART 3 — USER MANAGEMENT, DASHBOARD, REPORTS,
   BACKUP, RESTORE, LANGUAGE AND APP START
   ===================================================== */

/* USER MANAGEMENT */

async function loadUsers() {
  const tbody = $("#userTableBody");
  if (!tbody) return;

  if (!supabaseClient) {
    tbody.innerHTML = "<tr><td colspan='5'>Supabase is not connected.</td></tr>";
    return;
  }

  const { data, error } = await supabaseClient
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Load users:", error);
    tbody.innerHTML = "<tr><td colspan='5'>Unable to load users.</td></tr>";
    return;
  }

  tbody.innerHTML = (data || []).map(user => `
    <tr>
      <td>${escapeHTML(user.full_name || user.name || "-")}</td>
      <td>${escapeHTML(user.email || "-")}</td>
      <td>${escapeHTML(user.role || "-")}</td>
      <td>${escapeHTML(user.status || "pending")}</td>
      <td>
        <button type="button"
          data-approve-user="${escapeHTML(user.id)}">
          Approve
        </button>
        <button type="button"
          data-user-role="${escapeHTML(user.id)}">
          Change Role
        </button>
      </td>
    </tr>
  `).join("");
}

async function approveUser(id) {
  if (!currentProfile || currentProfile.role !== "admin") {
    alert("Only Admin can approve users.");
    return;
  }

  const { error } = await supabaseClient
    .from("profiles")
    .update({ status: "approved" })
    .eq("id", id);

  if (error) {
    alert("Approval failed: " + error.message);
    return;
  }

  alert("User approved.");
  loadUsers();
}

async function changeUserRole(id) {
  if (!currentProfile || currentProfile.role !== "admin") {
    alert("Only Admin can change user roles.");
    return;
  }

  const role = prompt(
    "Enter role: admin, teacher, accountant"
  );

  if (!role) return;

  const allowedRoles = ["admin", "teacher", "accountant"];
  const selectedRole = role.trim().toLowerCase();

  if (!allowedRoles.includes(selectedRole)) {
    alert("Invalid role.");
    return;
  }

  const { error } = await supabaseClient
    .from("profiles")
    .update({ role: selectedRole })
    .eq("id", id);

  if (error) {
    alert("Role update failed: " + error.message);
    return;
  }

  alert("User role updated.");
  loadUsers();
}

/* DASHBOARD */

function updateDashboard() {
  const students = db.students.length;
  const teachers = db.teachers.length;
  const exams = db.exams.length;
  const homework = db.homework.length;
  const fees = getTotalFeesCollected();

  if ($("#dashboardStudents")) {
    $("#dashboardStudents").textContent = students;
  }

  if ($("#studentCount")) {
    $("#studentCount").textContent = students;
  }

  if ($("#dashboardTeachers")) {
    $("#dashboardTeachers").textContent = teachers;
  }

  if ($("#teacherCount")) {
    $("#teacherCount").textContent = teachers;
  }

  if ($("#dashboardExams")) {
    $("#dashboardExams").textContent = exams;
  }

  if ($("#dashboardHomework")) {
    $("#dashboardHomework").textContent = homework;
  }

  if ($("#dashboardFees")) {
    $("#dashboardFees").textContent =
      fees.toLocaleString() + " ETB";
  }

  if ($("#totalStudents")) {
    $("#totalStudents").textContent = students;
  }

  if ($("#totalTeachers")) {
    $("#totalTeachers").textContent = teachers;
  }

  if ($("#totalFees")) {
    $("#totalFees").textContent =
      fees.toLocaleString() + " ETB";
  }

  const attendanceToday = db.attendance.filter(
    a => a.date === today()
  );

  if ($("#todayAttendance")) {
    $("#todayAttendance").textContent =
      attendanceToday.length;
  }

  const presentToday = attendanceToday.filter(
    a => a.status === "Present"
  ).length;

  if ($("#todayPresent")) {
    $("#todayPresent").textContent = presentToday;
  }

  const pendingSubmissions = db.submissions.filter(
    s => s.score === null || s.score === undefined
  ).length;

  if ($("#pendingSubmissions")) {
    $("#pendingSubmissions").textContent =
      pendingSubmissions;
  }
}

/* REPORTS */

function studentReportData() {
  return db.students.map(student => {
    const studentExams = db.exams.filter(
      e => e.studentId === student.id
    );

    const total = studentExams.reduce(
      (sum, e) => sum + (Number(e.score) || 0),
      0
    );

    const average = studentExams.length
      ? total / studentExams.length
      : 0;

    const feeSummary = getStudentFeeSummary(student);

    return {
      id: student.id,
      name: student.name,
      className: student.className || "",
      exams: studentExams.length,
      average: average.toFixed(2),
      unpaidMonths: feeSummary.unpaidMonths,
      feeDue: feeSummary.totalDue.toFixed(2)
    };
  });
}

function renderReports() {
  const tbody = $("#reportTableBody");
  if (!tbody) return;

  tbody.innerHTML = studentReportData().map(r => `
    <tr>
      <td>${escapeHTML(r.id)}</td>
      <td>${escapeHTML(r.name)}</td>
      <td>${escapeHTML(r.className)}</td>
      <td>${r.exams}</td>
      <td>${r.average}</td>
      <td>${r.unpaidMonths}</td>
      <td>${r.feeDue} ETB</td>
    </tr>
  `).join("");
}

/* CSV EXPORT */

function downloadCSV(filename, rows) {
  if (!rows || !rows.length) {
    alert("There is no data to export.");
    return;
  }

  const headers = Object.keys(rows[0]);

  const csv = [
    headers.join(","),
    ...rows.map(row =>
      headers.map(key => {
        const value = String(row[key] ?? "");
        return '"' + value.replace(/"/g, '""') + '"';
      }).join(",")
    )
  ].join("\n");

  const blob = new Blob(
    ["\uFEFF" + csv],
    { type: "text/csv;charset=utf-8;" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
}

function exportStudents() {
  downloadCSV("bilal-students.csv", db.students);
}

function exportTeachers() {
  downloadCSV("bilal-teachers.csv", db.teachers);
}

function exportAttendance() {
  downloadCSV("bilal-attendance.csv", db.attendance);
}

function exportExams() {
  downloadCSV("bilal-examinations.csv", db.exams);
}

function exportFees() {
  downloadCSV("bilal-monthly-fees.csv", db.fees);
}

function exportReports() {
  downloadCSV("bilal-school-report.csv", studentReportData());
}

/* BACKUP AND RESTORE */

function backupData() {
  const backup = {
    app: "Bilal School Management System",
    version: 1,
    exportedAt: new Date().toISOString(),
    data: db
  };

  const blob = new Blob(
    [JSON.stringify(backup, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "bilal-school-backup.json";

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
}

function restoreData(file) {
  if (!file) return;

  const reader = new FileReader();

  reader.onload = event => {
    try {
      const backup = JSON.parse(event.target.result);
      const restored = backup.data || backup;

      const requiredArrays = [
        "students",
        "teachers",
        "attendance",
        "exams",
        "fees",
        "homework",
        "submissions"
      ];

      for (const key of requiredArrays) {
        if (!Array.isArray(restored[key])) {
          restored[key] = [];
        }
      }

      if (!confirm(
        "Restore backup? Current browser data will be replaced."
      )) return;

      db = restored;
      saveData();
      renderAll();
      updateDashboard();

      alert("Backup restored successfully.");
    } catch (error) {
      console.error(error);
      alert("Invalid backup file.");
    }
  };

  reader.readAsText(file);
}

/* SEARCH */

function searchTable(input, table) {
  if (!input || !table) return;

  const query = input.value.toLowerCase();

  table.querySelectorAll("tbody tr").forEach(row => {
    row.style.display =
      row.textContent.toLowerCase().includes(query)
        ? ""
        : "none";
  });
}

function setupSearch() {
  const searchInputs = [
    ["#studentSearch", "#studentTable"],
    ["#teacherSearch", "#teacherTable"],
    ["#attendanceSearch", "#attendanceTable"],
    ["#examSearch", "#examTable"],
    ["#feeSearch", "#feeTable"],
    ["#homeworkSearch", "#homeworkTable"]
  ];

  searchInputs.forEach(([inputSelector, tableSelector]) => {
    const input = $(inputSelector);
    const table = $(tableSelector);

    if (input && table) {
      input.addEventListener("input", () =>
        searchTable(input, table)
      );
    }
  });
}

/* LANGUAGE */

const translations = {
  en: {
    dashboard: "Dashboard",
    students: "Students",
    teachers: "Teachers",
    attendance: "Attendance",
    examinations: "Examinations",
    fees: "Finance",
    reports: "Reports",
    homework: "Homework",
    submissions: "Submissions",
    users: "User Management",
    logout: "Logout"
  },

  om: {
    dashboard: "Gabatee Waliigalaa",
    students: "Barattoota",
    teachers: "Barsiisota",
    attendance: "Hirmaannaa",
    examinations: "Qormaata",
    fees: "Faayinaansii",
    reports: "Gabaasa",
    homework: "Hojii Manaa",
    submissions: "Hojii Galfame",
    users: "Bulchiinsa Fayyadamtootaa",
    logout: "Ba'i"
  }
};

function getLanguage() {
  return localStorage.getItem("bilalLang") || "en";
}

function setLanguage(language) {
  if (!["en", "om"].includes(language)) return;

  localStorage.setItem("bilalLang", language);
  applyLanguage();
}

function applyLanguage() {
  const language = getLanguage();
  const dictionary = translations[language] || translations.en;

  document.documentElement.lang =
    language === "om" ? "om" : "en";

  document.querySelectorAll("[data-i18n]").forEach(element => {
    const key = element.dataset.i18n;

    if (dictionary[key]) {
      element.textContent = dictionary[key];
    }
  });

  const languageSelect = $("#languageSelect");

  if (languageSelect) {
    languageSelect.value = language;
  }
}

function setupLanguage() {
  const select = $("#languageSelect");

  if (select) {
    select.addEventListener("change", () => {
      setLanguage(select.value);
    });
  }
}

/* RENDER ALL */

function renderAll() {
  renderStudents();
  renderTeachers();
  renderAttendance();
  renderExams();
  renderFees();
  renderHomework();
  renderSubmissions();
  renderReports();
  initializeSelects();
  updateDashboard();
}

/* GLOBAL BUTTON ACTIONS */

function handleGlobalClick(event) {
  const target = event.target.closest("button");
  if (!target) return;

  if (target.dataset.deleteTeacher) {
    deleteTeacher(target.dataset.deleteTeacher);
  }

  if (target.dataset.deleteAttendance) {
    deleteAttendance(target.dataset.deleteAttendance);
  }

  if (target.dataset.deleteExam) {
    deleteExam(target.dataset.deleteExam);
  }

  if (target.dataset.deleteHomework) {
    deleteHomework(target.dataset.deleteHomework);
  }

  if (target.dataset.deleteSubmission) {
    deleteSubmission(target.dataset.deleteSubmission);
  }

  if (target.dataset.deleteFee) {
    deleteFee(target.dataset.deleteFee);
  }

  if (target.dataset.approveUser) {
    approveUser(target.dataset.approveUser);
  }

  if (target.dataset.userRole) {
    changeUserRole(target.dataset.userRole);
  }

  if (target.dataset.exportStudents !== undefined) {
    exportStudents();
  }

  if (target.dataset.exportTeachers !== undefined) {
    exportTeachers();
  }

  if (target.dataset.exportAttendance !== undefined) {
    exportAttendance();
  }

  if (target.dataset.exportExams !== undefined) {
    exportExams();
  }

  if (target.dataset.exportFees !== undefined) {
    exportFees();
  }

  if (target.dataset.exportReports !== undefined) {
    exportReports();
  }

  if (target.dataset.backup !== undefined) {
    backupData();
  }

  if (target.dataset.logout !== undefined) {
    logout();
  }
}

/* START APPLICATION */

document.addEventListener("DOMContentLoaded", async () => {
  try {
    setupLanguage();
    applyLanguage();

    document.addEventListener(
      "click",
      handleGlobalClick
    );

    const restoreInput = $("#restoreFile");

    if (restoreInput) {
      restoreInput.addEventListener("change", event => {
        const file = event.target.files[0];
        restoreData(file);
        event.target.value = "";
      });
    }

    const restoreButton = $("#restoreButton");

    if (restoreButton && restoreInput) {
      restoreButton.addEventListener("click", () => {
        restoreInput.click();
      });
    }

    const exportButtons = document.querySelectorAll(
      "[data-export-students], [data-export-teachers], " +
      "[data-export-attendance], [data-export-exams], " +
      "[data-export-fees], [data-export-reports], [data-backup]"
    );

    console.log("Bilal School Management System initialized.");

  } catch (error) {
    console.error("Application initialization error:", error);
    alert("Application error. Please refresh the page.");
  }
});
