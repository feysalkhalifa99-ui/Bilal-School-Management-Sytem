
/* =====================================================
   BILAL SCHOOL MANAGEMENT SYSTEM
   COMPLETE APP.JS
   PART 1 + PART 2 + PART 3
   ===================================================== */

/* SUPABASE CONFIGURATION */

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

/* BASIC HELPERS */

function today() {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function makeId(prefix) {
  return prefix + "-" +
    Date.now().toString(36).toUpperCase() + "-" +
    Math.random().toString(36).slice(2, 6).toUpperCase();
}

function escapeHTML(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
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

  showToast.timer = setTimeout(() => {
    el.classList.remove("show");
  }, 3000);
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

/* SUPABASE CONNECTION */

function initializeSupabase() {
  if (!window.supabase || !window.supabase.createClient) {
    setMessage(
      "#loginMessage",
      "Supabase library did not load. Check your internet connection.",
      false
    );
    return false;
  }

  supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
  );

  return true;
}

/* LOGIN SCREEN */

function showLogin(message) {
  $("#loginScreen").hidden = false;
  $("#appShell").hidden = true;

  if (message) {
    setMessage("#loginMessage", message, false);
  }
}

/* PROFILE */

async function loadProfile(user) {
  const result = await supabaseClient
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (result.error || !result.data) {
    throw new Error(
      result.error?.message || "Profile not found."
    );
  }

  const status = String(
    result.data.status || ""
  ).trim().toLowerCase();

  if (status !== "approved") {
    throw new Error("Your account is not approved yet.");
  }

  result.data.role = String(
    result.data.role || ""
  ).trim().toLowerCase();

  currentProfile = result.data;
  currentUser = user;

  return result.data;
}

/* SHOW APPLICATION */

function showApplication(profile) {
  currentProfile = profile;

  $("#loginScreen").hidden = true;
  $("#appShell").hidden = false;

  const name = profile.full_name || profile.email || "User";

  $("#currentUser").textContent =
    name + " (" + profile.role + ")";

  $("#usersMenu").hidden = profile.role !== "admin";

  initializeApplication();
}

/* LOGIN */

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

/* SIGN UP */

async function handleSignup(event) {
  event.preventDefault();

  const name = $("#signupName").value.trim();
  const email = $("#signupEmail").value.trim();
  const password = $("#signupPassword").value;

  if (password.length < 8) {
    setMessage(
      "#signupMessage",
      "Password must contain at least 8 characters.",
      false
    );
    return;
  }

  const button = $("#signupForm button[type='submit']");

  button.disabled = true;
  button.textContent = "Registering...";

  try {
    const result = await supabaseClient.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name }
      }
    });

    if (result.error) throw result.error;

    if (result.data.session) {
      await supabaseClient.auth.signOut();
    }

    $("#signupForm").reset();

    setMessage(
      "#signupMessage",
      "Registration successful. Check your email if confirmation is required. Wait for administrator approval.",
      true
    );

  } catch (error) {
    setMessage(
      "#signupMessage",
      error.message || "Registration failed.",
      false
    );
  } finally {
    button.disabled = false;
    button.textContent = "Sign Up";
  }
}

/* LOGOUT */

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

/* RESTORE SESSION */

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

/* =====================================================
   PART 2 - INITIALIZATION AND NAVIGATION
   ===================================================== */

function initializeApplication() {
  const year = $("#year");

  if (year) {
    year.textContent = new Date().getFullYear();
  }

  initializeSelects();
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

  const attendanceDate = $("#attendanceDate");
  const feeDate = $("#feeDate");

  if (attendanceDate && !attendanceDate.value) {
    attendanceDate.value = today();
  }

  if (feeDate && !feeDate.value) {
    feeDate.value = today();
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

    button.addEventListener("click", () => {
      showPage(button.dataset.page);
    });
  });

  $$("[data-goto]").forEach(button => {
    if (button.dataset.bound) return;
    button.dataset.bound = "true";

    button.addEventListener("click", () => {
      showPage(button.dataset.goto);
    });
  });
}

function showPage(page) {
  if (
    page === "users" &&
    (!currentProfile || currentProfile.role !== "admin")
  ) {
    showToast("Only administrators can access User Management.");
    return;
  }

  $$(".page").forEach(section => {
    section.hidden = section.id !== page + "Page";
  });

  $$(".nav").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === page
    );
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

  $("#pageTitle").textContent = titles[page] || "Dashboard";

  if (page === "attendance") renderAttendance();
  if (page === "users") loadUsers();

  refreshSelects();
}

/* FORMS */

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

/* BUTTONS */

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

  bindClick("#restoreFile", () => {});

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
      if (!button) return;

      updateUser(
        button.dataset.userId,
        button.dataset.userAction
      );
    });

    usersTable.addEventListener("change", event => {
      const select = event.target.closest("[data-user-role]");
      if (!select) return;

      changeUserRole(
        select.dataset.userId,
        select.value
      );
    });
  }

  const language = $("#language");

  if (language && !language.dataset.bound) {
    language.dataset.bound = "true";
    language.addEventListener("change", applyLanguage);
  }

  const attendanceGrade = $("#attendanceGrade");
  const attendanceDate = $("#attendanceDate");

  [attendanceGrade, attendanceDate].forEach(element => {
    if (!element || element.dataset.bound) return;

    element.dataset.bound = "true";
    element.addEventListener("change", renderAttendance);
  });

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

/* SEARCH */

function setupSearch() {
  const search = $("#studentSearch");

  if (search && !search.dataset.bound) {
    search.dataset.bound = "true";

    search.addEventListener("input", () => {
      renderStudents(search.value);
    });
  }
}

/* STUDENTS */

function addStudent(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const values = getFormData(form);

  const id = values.studentId.trim() || makeId("BIL");

  if (data.students.some(s =>
    s.id.toLowerCase() === id.toLowerCase()
  )) {
    showToast("This Student ID already exists.");
    return;
  }

  data.students.push({
    id,
    name: values.name.trim(),
    grade: values.grade,
    gender: values.gender,
    phone: values.phone.trim(),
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
        <tr>
          <th>Student ID</th><th>Name</th><th>Grade</th>
          <th>Gender</th><th>Phone</th><th>Action</th>
        </tr>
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

/* TEACHERS */

function addTeacher(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const values = getFormData(form);

  data.teachers.push({
    id: makeId("T"),
    name: values.name.trim(),
    subject: values.subject.trim(),
    phone: values.phone.trim(),
    grade: values.grade,
    createdAt: today()
  });

  saveData();
  form.reset();
  renderTeachers();

  showToast("Teacher added successfully.");
}

function renderTeachers() {
  const container = $("#teachersTable");
  if (!container) return;

  if (!data.teachers.length) {
    container.innerHTML = '<p class="muted">No teachers registered.</p>';
    return;
  }

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Teacher ID</th><th>Name</th><th>Subject</th>
          <th>Grade</th><th>Phone</th><th>Action</th>
        </tr>
      </thead>
      <tbody>
        ${data.teachers.map(t => `
          <tr>
            <td>${escapeHTML(t.id)}</td>
            <td>${escapeHTML(t.name)}</td>
            <td>${escapeHTML(t.subject)}</td>
            <td>${escapeHTML(t.grade)}</td>
            <td>${escapeHTML(t.phone)}</td>
            <td>
              <button class="btn danger small"
                data-delete-teacher="${escapeHTML(t.id)}">Delete</button>
            </td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

function deleteTeacher(id) {
  if (!confirm("Delete this teacher?")) return;

  data.teachers = data.teachers.filter(t => t.id !== id);
  saveData();
  renderTeachers();

  showToast("Teacher deleted.");
}

/* ATTENDANCE */

function renderAttendance() {
  const container = $("#attendanceList");
  if (!container) return;

  const grade = $("#attendanceGrade").value;
  const date = $("#attendanceDate").value || today();

  const students = data.students.filter(s =>
    !grade || s.grade === grade
  );

  if (!students.length) {
    container.innerHTML =
      '<p class="muted">No students found. Select a grade or register students.</p>';
    return;
  }

  container.innerHTML = `
    <table>
      <thead>
        <tr><th>Student</th><th>Student ID</th><th>Status</th></tr>
      </thead>
      <tbody>
        ${students.map(student => {
          const record = data.attendance.find(a =>
            a.studentId === student.id && a.date === date
          );

          const status = record ? record.status : "Present";

          return `
            <tr>
              <td>${escapeHTML(student.name)}</td>
              <td>${escapeHTML(student.id)}</td>
              <td>
                <select data-attendance="${escapeHTML(student.id)}">
                  <option value="Present" ${status === "Present" ? "selected" : ""}>Present</option>
                  <option value="Absent" ${status === "Absent" ? "selected" : ""}>Absent</option>
                  <option value="Late" ${status === "Late" ? "selected" : ""}>Late</option>
                </select>
              </td>
            </tr>
          `;
        }).join("")}
      </tbody>
    </table>
  `;
}

function saveAttendance() {
  const grade = $("#attendanceGrade").value;
  const date = $("#attendanceDate").value || today();

  if (!grade) {
    showToast("Please select a grade first.");
    return;
  }

  $$("[data-attendance]").forEach(select => {
    const studentId = select.dataset.attendance;
    const existing = data.attendance.find(a =>
      a.studentId === studentId && a.date === date
    );

    if (existing) {
      existing.status = select.value;
      existing.grade = grade;
    } else {
      data.attendance.push({
        id: makeId("ATT"),
        studentId,
        grade,
        date,
        status: select.value
      });
    }
  });

  saveData();
  showToast("Attendance saved successfully.");
}

/* EXAMS */

function getLetterGrade(score) {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  return "F";
}

function addExam(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const values = getFormData(form);
  const score = Number(values.score);

  if (score < 0 || score > 100) {
    showToast("Score must be between 0 and 100.");
    return;
  }

  data.exams.push({
    id: makeId("EX"),
    studentId: values.studentId,
    subject: values.subject.trim(),
    exam: values.exam.trim(),
    score,
    grade: getLetterGrade(score),
    date: today()
  });

  saveData();
  form.reset();
  refreshSelects();
  renderExams();

  showToast("Examination mark saved.");
}

function renderExams() {
  const container = $("#examsTable");
  if (!container) return;

  if (!data.exams.length) {
    container.innerHTML = '<p class="muted">No examination marks yet.</p>';
    return;
  }

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Student</th><th>Subject</th><th>Exam</th>
          <th>Score</th><th>Grade</th><th>Date</th><th>Action</th>
        </tr>
      </thead>
      <tbody>
        ${data.exams.map(e => `
          <tr>
            <td>${escapeHTML(studentName(e.studentId))}</td>
            <td>${escapeHTML(e.subject)}</td>
            <td>${escapeHTML(e.exam)}</td>
            <td>${escapeHTML(e.score)}/100</td>
            <td>${escapeHTML(e.grade)}</td>
            <td>${escapeHTML(e.date)}</td>
            <td>
              <button class="btn danger small"
                data-delete-exam="${escapeHTML(e.id)}">Delete</button>
            </td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

function deleteExam(id) {
  if (!confirm("Delete this examination record?")) return;

  data.exams = data.exams.filter(e => e.id !== id);
  saveData();
  renderExams();

  showToast("Examination record deleted.");
}

/* HOMEWORK */

function addHomework(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const values = getFormData(form);

  data.homework.push({
    id: makeId("HW"),
    title: values.title.trim(),
    grade: values.grade,
    subject: values.subject.trim(),
    type: values.type,
    dueDate: values.dueDate,
    instructions: values.instructions.trim(),
    createdAt: today()
  });

  saveData();
  form.reset();
  refreshSelects();
  renderHomework();

  showToast("Homework added successfully.");
}

function renderHomework() {
  const container = $("#homeworkList");
  if (!container) return;

  if (!data.homework.length) {
    container.innerHTML = '<p class="muted">No homework created yet.</p>';
    return;
  }

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Title</th><th>Grade</th><th>Subject</th>
          <th>Type</th><th>Due date</th><th>Instructions</th><th>Action</th>
        </tr>
      </thead>
      <tbody>
        ${data.homework.map(h => `
          <tr>
            <td>${escapeHTML(h.title)}</td>
            <td>${escapeHTML(h.grade)}</td>
            <td>${escapeHTML(h.subject)}</td>
            <td>${escapeHTML(h.type)}</td>
            <td>${escapeHTML(h.dueDate)}</td>
            <td>${escapeHTML(h.instructions)}</td>
            <td>
              <button class="btn danger small"
                data-delete-homework="${escapeHTML(h.id)}">Delete</button>
            </td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

function deleteHomework(id) {
  if (!confirm("Delete this homework?")) return;

  data.homework = data.homework.filter(h => h.id !== id);
  data.submissions = data.submissions.filter(s => s.homeworkId !== id);

  saveData();
  renderAll();
  refreshSelects();

  showToast("Homework deleted.");
}

/* STUDENT SUBMISSIONS */

function addSubmission(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const values = getFormData(form);
  const file = form.querySelector('[name="attachment"]')?.files?.[0];

  data.submissions.push({
    id: makeId("SUB"),
    studentId: values.studentId,
    homeworkId: values.homeworkId,
    answer: values.answer.trim(),
    attachmentName: file ? file.name : "",
    submittedAt: today(),
    feedback: "",
    mark: ""
  });

  saveData();
  form.reset();
  renderSubmissions();

  showToast(
    file
      ? "Answer saved. Note: the selected file name is recorded, but the file itself is not uploaded."
      : "Student answer submitted."
  );
}

function renderSubmissions() {
  const container = $("#submissionList");
  if (!container) return;

  if (!data.submissions.length) {
    container.innerHTML = '<p class="muted">No submissions yet.</p>';
    return;
  }

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Student</th><th>Homework</th><th>Answer</th>
          <th>Attachment</th><th>Date</th><th>Mark</th><th>Feedback</th>
        </tr>
      </thead>
      <tbody>
        ${data.submissions.map(s => {
          const homework = data.homework.find(h => h.id === s.homeworkId);

          return `
            <tr>
              <td>${escapeHTML(studentName(s.studentId))}</td>
              <td>${escapeHTML(homework ? homework.title : "Deleted homework")}</td>
              <td>${escapeHTML(s.answer)}</td>
              <td>${escapeHTML(s.attachmentName || "None")}</td>
              <td>${escapeHTML(s.submittedAt)}</td>
              <td>${escapeHTML(s.mark || "-")}</td>
              <td>${escapeHTML(s.feedback || "-")}</td>
            </tr>
          `;
        }).join("")}
      </tbody>
    </table>
  `;
}

/* FEES */

function addFee(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const values = getFormData(form);
  const amount = Number(values.amount);

  if (!Number.isFinite(amount) || amount <= 0) {
    showToast("Enter a valid payment amount.");
    return;
  }

  data.fees.push({
    id: makeId("FEE"),
    studentId: values.studentId,
    amount,
    date: values.date || today(),
    reference: values.reference.trim()
  });

  saveData();
  form.reset();

  const feeDate = $("#feeDate");
  if (feeDate) feeDate.value = today();

  refreshSelects();
  renderFees();

  showToast("Payment recorded successfully.");
}

function renderFees() {
  const container = $("#feesTable");
  if (!container) return;

  if (!data.fees.length) {
    container.innerHTML = '<p class="muted">No payments recorded.</p>';
    return;
  }

  const total = data.fees.reduce((sum, f) => sum + Number(f.amount || 0), 0);

  container.innerHTML = `
    <p><strong>Total collected: ${formatMoney(total)}</strong></p>
    <table>
      <thead>
        <tr>
          <th>Student</th><th>Amount</th><th>Date</th>
          <th>Reference</th><th>Action</th>
        </tr>
      </thead>
      <tbody>
        ${data.fees.map(f => `
          <tr>
            <td>${escapeHTML(studentName(f.studentId))}</td>
            <td>${formatMoney(f.amount)}</td>
            <td>${escapeHTML(f.date)}</td>
            <td>${escapeHTML(f.reference || "-")}</td>
            <td>
              <button class="btn danger small"
                data-delete-fee="${escapeHTML(f.id)}">Delete</button>
            </td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

function deleteFee(id) {
  if (!confirm("Delete this payment record?")) return;

  data.fees = data.fees.filter(f => f.id !== id);
  saveData();
  renderFees();

  showToast("Payment record deleted.");
}

/* USER MANAGEMENT - ADMIN ONLY */

async function loadUsers() {
  const container = $("#usersTable");
  if (!container) return;

  if (!currentProfile || currentProfile.role !== "admin") {
    container.textContent = "Administrator access required.";
    return;
  }

  container.textContent = "Loading users...";

  const result = await supabaseClient
    .from("profiles")
    .select("id, full_name, email, role, status")
    .order("created_at", { ascending: false });

  if (result.error) {
    container.textContent = result.error.message;
    return;
  }

  if (!result.data.length) {
    container.textContent = "No registered users found.";
    return;
  }

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Name</th><th>Email</th><th>Role</th>
          <th>Status</th><th>Action</th>
        </tr>
      </thead>
      <tbody>
        ${result.data.map(user => {
          const role = String(user.role || "teacher").toLowerCase();
          const status = String(user.status || "pending").toLowerCase();

          return `
            <tr>
              <td>${escapeHTML(user.full_name || "-")}</td>
              <td>${escapeHTML(user.email || "-")}</td>
              <td>
                <select data-user-role="${escapeHTML(user.id)}">
                  <option value="teacher" ${role === "teacher" ? "selected" : ""}>Teacher</option>
                  <option value="accountant" ${role === "accountant" ? "selected" : ""}>Accountant</option>
                  <option value="admin" ${role === "admin" ? "selected" : ""}>Admin</option>
                </select>
              </td>
              <td>${escapeHTML(status)}</td>
              <td>
                <button class="btn primary small"
                  data-user-id="${escapeHTML(user.id)}"
                  data-user-action="approved">Approve</button>
                <button class="btn danger small"
                  data-user-id="${escapeHTML(user.id)}"
                  data-user-action="rejected">Reject</button>
              </td>
            </tr>
          `;
        }).join("")}
      </tbody>
    </table>
  `;
}

async function updateUser(userId, status) {
  if (!currentProfile || currentProfile.role !== "admin") return;

  if (userId === currentUser.id) {
    showToast("You cannot change your own account status here.");
    return;
  }

  const result = await supabaseClient
    .from("profiles")
    .update({ status })
    .eq("id", userId);

  if (result.error) {
    showToast(result.error.message);
    return;
  }

  setMessage("#userMessage", "User status updated.", true);
  loadUsers();
}

async function changeUserRole(userId, role) {
  if (!currentProfile || currentProfile.role !== "admin") return;

  if (userId === currentUser.id && role !== "admin") {
    showToast("You cannot remove your own administrator role.");
    loadUsers();
    return;
  }

  const result = await supabaseClient
    .from("profiles")
    .update({ role })
    .eq("id", userId);

  if (result.error) {
    showToast(result.error.message);
    loadUsers();
    return;
  }

  showToast("User role updated.");
  loadUsers();
}

/* DASHBOARD */

function updateDashboard() {
  const studentCount = $("#studentCount");
  const teacherCount = $("#teacherCount");
  const attendanceCount = $("#attendanceCount");
  const feeCount = $("#feeCount");

  if (studentCount) studentCount.textContent = data.students.length;
  if (teacherCount) teacherCount.textContent = data.teachers.length;

  if (attendanceCount) {
    attendanceCount.textContent =
      data.attendance.filter(a => a.date === today()).length;
  }

  if (feeCount) feeCount.textContent = data.fees.length;

  const recent = $("#recentStudents");

  if (recent) {
    const list = [...data.students].reverse().slice(0, 5);

    recent.innerHTML = list.length
      ? `<table>
          <thead><tr><th>Name</th><th>Grade</th><th>ID</th></tr></thead>
          <tbody>
            ${list.map(s => `
              <tr>
                <td>${escapeHTML(s.name)}</td>
                <td>${escapeHTML(s.grade)}</td>
                <td>${escapeHTML(s.id)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>`
      : '<p class="muted">No students registered yet.</p>';
  }

  const gradeGrid = $("#gradeGrid");

  if (gradeGrid) {
    gradeGrid.innerHTML = GRADES.map(grade => {
      const count = data.students.filter(s => s.grade === grade).length;

      return `
        <div class="grade-item">
          <strong>${escapeHTML(grade)}</strong>
          <span>${count} students</span>
        </div>
      `;
    }).join("");
  }
}

/* REPORTS AND CSV EXPORT */

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
}

function csvEscape(value) {
  return '"' + String(value == null ? "" : value).replace(/"/g, '""') + '"';
}

function exportCSV(filename, headers, rows) {
  const csv = [
    headers.map(csvEscape).join(","),
    ...rows.map(row => row.map(csvEscape).join(","))
  ].join("\n");

  downloadFile(filename, "\uFEFF" + csv, "text/csv;charset=utf-8");
}

function exportStudents() {
  exportCSV(
    "bilal-students.csv",
    ["Student ID", "Name", "Grade", "Gender", "Phone"],
    data.students.map(s => [s.id, s.name, s.grade, s.gender, s.phone])
  );
}

function exportFees() {
  exportCSV(
    "bilal-fees.csv",
    ["Student", "Amount ETB", "Date", "Reference"],
    data.fees.map(f => [
      studentName(f.studentId), f.amount, f.date, f.reference
    ])
  );
}

function exportExams() {
  exportCSV(
    "bilal-exams.csv",
    ["Student", "Subject", "Exam", "Score", "Grade", "Date"],
    data.exams.map(e => [
      studentName(e.studentId), e.subject, e.exam,
      e.score, e.grade, e.date
    ])
  );
}

/* BACKUP AND RESTORE */

function downloadBackup() {
  const backup = {
    application: "Bilal School Management System",
    version: 1,
    exportedAt: new Date().toISOString(),
    data
  };

  downloadFile(
    "bilal-school-backup.json",
    JSON.stringify(backup, null, 2),
    "application/json"
  );
}

function restoreBackup(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();

  reader.onload = () => {
    try {
      const backup = JSON.parse(reader.result);
      const restored = backup.data || backup;

      Object.keys(emptyData).forEach(key => {
        if (!Array.isArray(restored[key])) {
          throw new Error("Backup file is missing " + key);
        }
      });

      if (!confirm("Restore backup? Current local data will be replaced.")) {
        event.target.value = "";
        return;
      }

      data = restored;
      saveData();
      renderAll();
      refreshSelects();

      showToast("Backup restored successfully.");
    } catch (error) {
      showToast("Invalid backup file: " + error.message);
    }

    event.target.value = "";
  };

  reader.readAsText(file);
}

/* LANGUAGE */

const translations = {
  en: {
    subtitle: "Management System · KG 1–3 and Grades 1–12",
    install: "Install App"
  },
  om: {
    subtitle: "Sirna Bulchiinsa Mana Barumsaa · KG 1–3 fi Kutaa 1–12",
    install: "Appii Buufadhu"
  }
};

function applyLanguage() {
  const language = $("#language");
  if (!language) return;

  const lang = language.value || localStorage.getItem(LANG_KEY) || "en";

  language.value = lang;
  localStorage.setItem(LANG_KEY, lang);

  const words = translations[lang] || translations.en;

  $$("[data-i18n]").forEach(element => {
    const key = element.dataset.i18n;
    if (words[key]) element.textContent = words[key];
  });
}

function setupLanguage() {
  const language = $("#language");
  if (!language) return;

  language.value = localStorage.getItem(LANG_KEY) || "en";
}

/* RENDER ALL */

function renderAll() {
  renderStudents();
  renderTeachers();
  renderAttendance();
  renderExams();
  renderHomework();
  renderSubmissions();
  renderFees();

  refreshSelects();
  updateDashboard();
}

/* START APPLICATION */

document.addEventListener("DOMContentLoaded", async () => {
  if (!initializeSupabase()) return;

  const loginForm = $("#loginForm");
  const signupForm = $("#signupForm");

  if (loginForm) {
    loginForm.addEventListener("submit", handleLogin);
  }

  if (signupForm) {
    signupForm.addEventListener("submit", handleSignup);
  }

  await restoreSession();
});
