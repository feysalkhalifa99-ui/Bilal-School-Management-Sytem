
/* =====================================================
   BILAL SCHOOL MANAGEMENT SYSTEM
   APP.JS - PART 1 OF 3
   SUPABASE AUTHENTICATION AND LOGIN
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
    setMessage("#loginMessage", "Supabase library did not load. Check internet connection.", false);
    return false;
  }

  supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
  );

  return true;
}

/* SHOW LOGIN */

function showLogin(message) {
  $("#loginScreen").hidden = false;
  $("#appShell").hidden = true;

  if (message) setMessage("#loginMessage", message, false);
}

/* SHOW APPLICATION */

function showApplication(profile) {
  currentProfile = profile;

  $("#loginScreen").hidden = true;
  $("#appShell").hidden = false;

  const name = profile.full_name || profile.email || "User";
  $("#currentUser").textContent = name + " (" + profile.role + ")";

  const isAdmin = profile.role === "admin";
  $("#usersMenu").hidden = !isAdmin;

  initializeApplication();
}

/* LOAD PROFILE FROM SUPABASE */

async function loadProfile(user) {
  const result = await supabaseClient
    .from("profiles")
    .select("id,email,full_name,role,status")
    .eq("id", user.id)
    .maybeSingle();

  if (result.error) {
    throw new Error("Unable to read profile: " + result.error.message);
  }

  if (!result.data) {
    throw new Error("Your profile was not found. Contact administrator.");
  }

  if (result.data.status !== "approved") {
    if (result.data.status === "rejected") {
      throw new Error("Your account was rejected by the administrator.");
    }

    throw new Error("Your account is waiting for administrator approval.");
  }

  currentUser = user;
  return result.data;
}

/* LOGIN */

async function handleLogin(event) {
  event.preventDefault();

  const email = $("#loginEmail").value.trim();
  const password = $("#loginPassword").value;
  const button = $("#loginForm button[type='submit']");

  button.disabled = true;
  button.textContent = "Please wait...";

  setMessage("#loginMessage", "Checking your account...", true);

  try {
    const result = await supabaseClient.auth.signInWithPassword({
      email: email,
      password: password
    });

    if (result.error) throw result.error;

    const profile = await loadProfile(result.data.user);

    showApplication(profile);

  } catch (error) {
    console.error(error);

    await supabaseClient.auth.signOut();

    currentUser = null;
    currentProfile = null;

    setMessage("#loginMessage", error.message || "Login failed.", false);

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
    setMessage("#signupMessage", "Password must contain at least 8 characters.", false);
    return;
  }

  const button = $("#signupForm button[type='submit']");
  button.disabled = true;
  button.textContent = "Registering...";

  try {
    const result = await supabaseClient.auth.signUp({
      email: email,
      password: password,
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
      "Registration successful. Check your email if confirmation is required. Wait for administrator approval before login.",
      true
    );

  } catch (error) {
    setMessage("#signupMessage", error.message || "Registration failed.", false);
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

/* RESTORE LOGIN SESSION */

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
    console.error(error);
    await supabaseClient.auth.signOut();
    showLogin(error.message);
  }
}

/* =====================================================
   BILAL SCHOOL MANAGEMENT SYSTEM
   APP.JS - PART 2 OF 3
   STUDENTS, TEACHERS, ATTENDANCE AND EXAMS
   ===================================================== */

/* INITIALIZE APPLICATION */

function initializeApplication() {
  const year = $("#year");
  if (year) year.textContent = new Date().getFullYear();

  initializeSelects();
  setupNavigation();
  setupForms();
  setupButtons();
  setupSearch();

  applyLanguage();
  renderAll();
  updateDashboard();

  showPage("dashboard");
}

/* INITIALIZE GRADE AND STUDENT SELECTS */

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
      '<option value="">Select student</option>' +
      studentOptions();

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
    button.addEventListener("click", () => {
      showPage(button.dataset.page);
    });
  });

  $$("[data-goto]").forEach(button => {
    button.addEventListener("click", () => {
      showPage(button.dataset.goto);
    });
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

  $("#pageTitle").textContent = titles[page] || "Dashboard";

  if (page === "attendance") renderAttendance();
  if (page === "users") loadUsers();

  refreshSelects();
}

/* FORM LISTENERS */

function setupForms() {
  $("#studentForm").addEventListener("submit", addStudent);
  $("#teacherForm").addEventListener("submit", addTeacher);
  $("#examForm").addEventListener("submit", addExam);
}

/* STUDENT REGISTRATION */

function addStudent(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const values = getFormData(form);

  const id = values.studentId.trim() || makeId("BIL");

  if (data.students.some(s => s.id.toLowerCase() === id.toLowerCase())) {
    showToast("This Student ID already exists.");
    return;
  }

  data.students.push({
    id: id,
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

/* DISPLAY STUDENTS */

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
          <th>Student ID</th>
          <th>Name</th>
          <th>Grade</th>
          <th>Gender</th>
          <th>Phone</th>
          <th>Action</th>
        </tr>
      </thead>
      <tbody>
        ${students.map(student => `
          <tr>
            <td>${escapeHTML(student.id)}</td>
            <td>${escapeHTML(student.name)}</td>
            <td>${escapeHTML(student.grade)}</td>
            <td>${escapeHTML(student.gender)}</td>
            <td>${escapeHTML(student.phone)}</td>
            <td>
              <button class="btn danger small"
                data-delete-student="${escapeHTML(student.id)}">
                Delete
              </button>
            </td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

/* DELETE STUDENT */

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

/* TEACHER REGISTRATION */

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

/* DISPLAY TEACHERS */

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
          <th>Teacher ID</th>
          <th>Name</th>
          <th>Subject</th>
          <th>Grade</th>
          <th>Phone</th>
          <th>Action</th>
        </tr>
      </thead>
      <tbody>
        ${data.teachers.map(teacher => `
          <tr>
            <td>${escapeHTML(teacher.id)}</td>
            <td>${escapeHTML(teacher.name)}</td>
            <td>${escapeHTML(teacher.subject)}</td>
            <td>${escapeHTML(teacher.grade)}</td>
            <td>${escapeHTML(teacher.phone)}</td>
            <td>
              <button class="btn danger small"
                data-delete-teacher="${escapeHTML(teacher.id)}">
                Delete
              </button>
            </td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

/* DELETE TEACHER */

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
        <tr>
          <th>Student</th>
          <th>Student ID</th>
          <th>Attendance Status</th>
        </tr>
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

  const selects = $$("[data-attendance]");

  selects.forEach(select => {
    const studentId = select.dataset.attendance;
    const status = select.value;

    const existing = data.attendance.find(a =>
      a.studentId === studentId && a.date === date
    );

    if (existing) {
      existing.status = status;
      existing.grade = grade;
    } else {
      data.attendance.push({
        id: makeId("ATT"),
        studentId: studentId,
        grade: grade,
        date: date,
        status: status
      });
    }
  });

  saveData();
  showToast("Attendance saved successfully.");
}

/* EXAMINATION MARKS */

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
    score: score,
    grade: getLetterGrade(score),
    date: today()
  });

  saveData();
  form.reset();

  refreshSelects();
  renderExams();

  showToast("Examination mark saved.");
}

/* DISPLAY EXAMS */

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
          <th>Student</th>
          <th>Subject</th>
          <th>Exam</th>
          <th>Score</th>
          <th>Letter Grade</th>
          <th>Date</th>
          <th>Action</th>
        </tr>
      </thead>
      <tbody>
        ${data.exams.map(exam => `
          <tr>
            <td>${escapeHTML(studentName(exam.studentId))}</td>
            <td>${escapeHTML(exam.subject)}</td>
            <td>${escapeHTML(exam.exam)}</td>
            <td>${escapeHTML(exam.score)}/100</td>
            <td>${escapeHTML(exam.grade)}</td>
            <td>${escapeHTML(exam.date)}</td>
            <td>
              <button class="btn danger small"
                data-delete-exam="${escapeHTML(exam.id)}">
                Delete
              </button>
            </td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

/* DELETE EXAM */

function deleteExam(id) {
  if (!confirm("Delete this examination record?")) return;

  data.exams = data.exams.filter(e => e.id !== id);

  saveData();
  renderExams();

  showToast("Examination record deleted.");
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
          <thead>
            <tr><th>Name</th><th>Grade</th><th>ID</th></tr>
          </thead>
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

/* RENDER ALL PART 2 DATA */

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
