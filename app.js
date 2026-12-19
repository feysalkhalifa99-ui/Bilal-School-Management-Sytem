
/* =========================================================
   BILAL SCHOOL MANAGEMENT SYSTEM
   COMPLETE APP.JS — PART 1 OF 3
   Profile Code + Password Authentication
   ========================================================= */

"use strict";

/* ---------------- SUPABASE CONFIGURATION ---------------- */

const SUPABASE_URL = "https://twhoqqrhxeyawrkocuck.supabase.co";
const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_WYcm_P5x2q6oAGK5HNaXwA_3rmOKApS";

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];

const DATA_KEY = "bilalSchoolData";
const LANG_KEY = "bilalLang";

const GRADES = [
  "KG 1", "KG 2", "KG 3",
  "Grade 1", "Grade 2", "Grade 3", "Grade 4",
  "Grade 5", "Grade 6", "Grade 7", "Grade 8",
  "Grade 9", "Grade 10", "Grade 11", "Grade 12"
];

const emptyData = () => ({
  students: [],
  teachers: [],
  attendance: [],
  exams: [],
  fees: [],
  homework: [],
  submissions: []
});

let data = loadData();
let supabaseClient = null;
let currentUser = null;
let currentProfile = null;
let currentLanguage = localStorage.getItem(LANG_KEY) || "en";

/* ---------------- BASIC FUNCTIONS ---------------- */

function today() {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000)
    .toISOString().slice(0, 10);
}

function makeId(prefix = "BIL") {
  return prefix + "-" + Date.now().toString(36).toUpperCase() +
    "-" + Math.random().toString(36).slice(2, 7).toUpperCase();
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function loadData() {
  try {
    const saved = JSON.parse(localStorage.getItem(DATA_KEY));
    return { ...emptyData(), ...(saved || {}) };
  } catch {
    return emptyData();
  }
}

function saveData() {
  localStorage.setItem(DATA_KEY, JSON.stringify(data));
}

function showToast(message, type = "success") {
  let toast = $("#appToast");

  if (!toast) {
    toast = document.createElement("div");
    toast.id = "appToast";
    toast.style.cssText = `
      position:fixed;bottom:22px;right:20px;z-index:99999;
      padding:13px 18px;border-radius:9px;color:white;
      background:#126b45;box-shadow:0 5px 20px #0002;
      max-width:90%;font-size:14px;
    `;
    document.body.appendChild(toast);
  }

  toast.style.background = type === "error" ? "#b42318" : "#126b45";
  toast.textContent = message;
  toast.hidden = false;

  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    toast.hidden = true;
  }, 3500);
}

function setMessage(selector, message, type = "error") {
  const element = $(selector);
  if (!element) return;

  element.textContent = message;
  element.style.color = type === "success" ? "#16803c" : "#b42318";
}

function getFormData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function formatMoney(amount) {
  return Number(amount || 0).toLocaleString("en-US", {
    maximumFractionDigits: 2
  }) + " ETB";
}

function getStudent(id) {
  return data.students.find(student => student.id === id);
}

function studentName(id) {
  const student = getStudent(id);
  return student ? student.name : "Unknown student";
}

function gradeOptions(selected = "") {
  return GRADES.map(grade =>
    `<option value="${escapeHTML(grade)}"
      ${grade === selected ? "selected" : ""}>
      ${escapeHTML(grade)}
    </option>`
  ).join("");
}

function studentOptions(selected = "") {
  return data.students.map(student =>
    `<option value="${escapeHTML(student.id)}"
      ${student.id === selected ? "selected" : ""}>
      ${escapeHTML(student.name)} — ${escapeHTML(student.grade || "")}
    </option>`
  ).join("");
}

function normalizeRole(role) {
  const value = String(role || "").toLowerCase().trim();

  if (["admin", "administrator"].includes(value)) return "admin";
  if (["teacher", "staff"].includes(value)) return "teacher";
  if (["finance", "accountant"].includes(value)) return "finance";

  return value;
}

function isAdmin() {
  return normalizeRole(currentProfile?.role) === "admin";
}

function isTeacher() {
  return normalizeRole(currentProfile?.role) === "teacher";
}

function isFinance() {
  return normalizeRole(currentProfile?.role) === "finance";
}

/* ---------------- SUPABASE INITIALIZATION ---------------- */

function initializeSupabase() {
  if (!window.supabase?.createClient) {
    console.error("Supabase library was not loaded.");
    showToast("Supabase hin banamne. Internet kee mirkaneessi.", "error");
    return false;
  }

  supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
  );

  return true;
}

/* ---------------- PROFILE CODE LOGIN ---------------- */

/*
  Supabase keessatti RPC function:
  resolve_profile_code(p_code)

  Function kun Profile Code irraa email keessaa
  barbaachisu deebisa. SQL function isaa kutaa
  qophii database keessatti kennama.
*/

async function getLoginEmail(profileCode) {
  const code = String(profileCode || "").trim().toUpperCase();

  if (!code) throw new Error("Profile Code galchi.");

  const { data: result, error } = await supabaseClient.rpc(
    "resolve_profile_code",
    { p_code: code }
  );

  if (error) throw error;

  let email = null;

  if (typeof result === "string") {
    email = result;
  } else if (Array.isArray(result) && result.length) {
    email = result[0].email || result[0].login_email;
  } else if (result && typeof result === "object") {
    email = result.email || result.login_email;
  }

  if (!email) {
    throw new Error("Profile Code sirrii miti.");
  }

  return email;
}

async function handleLogin(event) {
  if (event) event.preventDefault();

  if (!supabaseClient && !initializeSupabase()) return;

  const codeInput = $("#loginEmail");
  const passwordInput = $("#loginPassword");

  const profileCode = codeInput?.value.trim().toUpperCase();
  const password = passwordInput?.value || "";

  if (!profileCode || !password) {
    setMessage("#loginMessage", "Profile Code fi Password guuti.");
    return;
  }

  const button = $("#loginForm button[type='submit']");
  if (button) button.disabled = true;

  setMessage("#loginMessage", "Seenaa jira...");

  try {
    const email = await getLoginEmail(profileCode);

    const { data: authData, error: loginError } =
      await supabaseClient.auth.signInWithPassword({
        email,
        password
      });

    if (loginError) throw loginError;

    currentUser = authData.user;

    await loadProfile(currentUser.id);

    if (!currentProfile) {
      await supabaseClient.auth.signOut();
      throw new Error("Profile fayyadamaa hin argamne.");
    }

    if (currentProfile.status !== "approved") {
      await supabaseClient.auth.signOut();
      currentUser = null;
      currentProfile = null;
      throw new Error("Account kee Admin'n hanga ammaatti hin eeyyamamne.");
    }

    if (currentProfile.is_active === false) {
      await supabaseClient.auth.signOut();
      currentUser = null;
      currentProfile = null;
      throw new Error("Account kee hojii irraa dhaabbateera.");
    }

    setMessage("#loginMessage", "", "success");
    await initializeApplication();

  } catch (error) {
    console.error("Login error:", error);
    setMessage(
      "#loginMessage",
      error.message || "Login hin milkoofne. Odeeffannoo kee mirkaneessi."
    );
  } finally {
    if (button) button.disabled = false;
  }
}

/* ---------------- LOAD USER PROFILE ---------------- */

async function loadProfile(userId) {
  const { data: profile, error } = await supabaseClient
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (error) throw error;

  currentProfile = profile || null;

  if (currentProfile) {
    currentProfile.role = normalizeRole(currentProfile.role);
  }

  return currentProfile;
}

/* ---------------- APPLICATION DISPLAY ---------------- */

function showApplication() {
  const loginScreen = $("#loginScreen") ||
    $(".login-screen") ||
    $("#loginPage");

  const appShell = $("#appShell");

  if (loginScreen) loginScreen.style.display = "none";
  if (appShell) appShell.style.display = "block";

  const currentUserLabel = $("#currentUser");

  if (currentUserLabel && currentProfile) {
    const name = currentProfile.full_name ||
      currentProfile.name || "User";

    currentUserLabel.textContent =
      name + " (" + currentProfile.role + ")";
  }
}

/* ---------------- LOGOUT ---------------- */

async function handleLogout() {
  if (supabaseClient) {
    await supabaseClient.auth.signOut();
  }

  currentUser = null;
  currentProfile = null;

  const appShell = $("#appShell");
  const loginScreen = $("#loginScreen") ||
    $(".login-screen") ||
    $("#loginPage");

  if (appShell) appShell.style.display = "none";
  if (loginScreen) loginScreen.style.display = "";

  const form = $("#loginForm");
  if (form) form.reset();

  setMessage("#loginMessage", "");
}

/* ---------------- SESSION RESTORE ---------------- */

async function restoreSession() {
  if (!supabaseClient && !initializeSupabase()) return;

  try {
    const { data: sessionData, error } =
      await supabaseClient.auth.getSession();

    if (error) throw error;

    const user = sessionData?.session?.user;

    if (!user) {
      const appShell = $("#appShell");
      if (appShell) appShell.style.display = "none";
      return;
    }

    currentUser = user;
    await loadProfile(user.id);

    if (
      !currentProfile ||
      currentProfile.status !== "approved" ||
      currentProfile.is_active === false
    ) {
      await handleLogout();
      return;
    }

    await initializeApplication();

  } catch (error) {
    console.error("Session restore error:", error);
    await handleLogout();
  }
}

/* ---------------- INITIALIZE APPLICATION ---------------- */

async function initializeApplication() {
  showApplication();

  initializeSelects();
  ensureFeeFields();
  setupNavigation();
  setupForms();
  setupButtons();
  setupSearch();
  setupLanguage();

  applyLanguage();
  applyRolePermissions();

  renderAll();
  updateDashboard();

  showPage("dashboard");
}

/* ---------------- SELECT MENUS ---------------- */

function initializeSelects() {
  const studentSelectIds = [
    "#examStudent",
    "#submissionStudent",
    "#feeStudent"
  ];

  studentSelectIds.forEach(selector => {
    const element = $(selector);
    if (element) {
      element.innerHTML =
        '<option value="">Select student</option>' +
        studentOptions();
    }
  });

  const homeworkSelect = $("#submissionHomework");

  if (homeworkSelect) {
    homeworkSelect.innerHTML =
      '<option value="">Select homework</option>' +
      data.homework.map(homework =>
        `<option value="${escapeHTML(homework.id)}">
          ${escapeHTML(homework.title)}
        </option>`
      ).join("");
  }

  $$(".grade-select").forEach(element => {
    element.innerHTML =
      '<option value="">Select grade</option>' +
      gradeOptions();
  });

  const studentGrade = $("#studentGrade");
  if (studentGrade) {
    studentGrade.innerHTML =
      '<option value="">Select grade</option>' +
      gradeOptions();
  }
}

function refreshSelects() {
  initializeSelects();
}

/* ---------------- ROLE PERMISSIONS ---------------- */

function applyRolePermissions() {
  const role = normalizeRole(currentProfile?.role);

  $$("[data-page]").forEach(link => {
    const page = link.dataset.page;

    if (role === "finance") {
      link.style.display =
        page === "fees" ? "" : "none";
    } else if (role === "teacher") {
      link.style.display =
        ["dashboard", "students", "attendance", "exams", "homework"]
          .includes(page) ? "" : "none";
    } else if (role === "admin") {
      link.style.display = "";
    }
  });

  const usersMenu = $("#usersMenu");
  if (usersMenu) {
    usersMenu.style.display = isAdmin() ? "" : "none";
  }

  const teacherMenu = $("#teachersMenu");
  if (teacherMenu) {
    teacherMenu.style.display = isAdmin() ? "" : "none";
  }

  const feePage = $("#feesPage");
  if (feePage && !isAdmin() && !isFinance()) {
    feePage.style.display = "none";
  }
}

/* ---------------- NAVIGATION ---------------- */

function setupNavigation() {
  $$("[data-page]").forEach(link => {
    link.addEventListener("click", event => {
      event.preventDefault();
      showPage(link.dataset.page);
    });
  });
}

function showPage(pageName) {
  const role = normalizeRole(currentProfile?.role);

  if (pageName === "users" && role !== "admin") {
    showToast("Admin qofa fuula kana seenuu danda'a.", "error");
    return;
  }

  if (pageName === "teachers" && role !== "admin") {
    showToast("Admin qofa fuula Teachers seenuu danda'a.", "error");
    return;
  }

  if (role === "finance" && pageName !== "fees") {
    pageName = "fees";
  }

  if (
    role === "teacher" &&
    !["dashboard", "students", "attendance", "exams", "homework"].includes(pageName)
  ) {
    pageName = "dashboard";
  }

  $$(".page").forEach(page => {
    page.style.display = "none";
  });

  const target = $("#" + pageName + "Page");

  if (target) target.style.display = "block";

  $$("[data-page]").forEach(link => {
    link.classList.toggle(
      "active",
      link.dataset.page === pageName
    );
  });

  const title = $("#pageTitle");
  if (title) {
    title.textContent =
      pageName.charAt(0).toUpperCase() + pageName.slice(1);
  }

  if (pageName === "users" && isAdmin()) {
    loadUsers();
  }

  if (pageName === "fees" && (isAdmin() || isFinance())) {
    renderFees();
  }
}

/* ---------------- FORM AND BUTTON SETUP ---------------- */

function setupForms() {
  const studentForm = $("#studentForm");
  if (studentForm) {
    studentForm.addEventListener("submit", addStudent);
  }

  const teacherForm = $("#teacherForm");
  if (teacherForm) {
    teacherForm.addEventListener("submit", addTeacher);
  }

  const examForm = $("#examForm");
  if (examForm) {
    examForm.addEventListener("submit", addExam);
  }

  const homeworkForm = $("#homeworkForm");
  if (homeworkForm) {
    homeworkForm.addEventListener("submit", addHomework);
  }

  const submissionForm = $("#submissionForm");
  if (submissionForm) {
    submissionForm.addEventListener("submit", addSubmission);
  }

  const feeForm = $("#feeForm");
  if (feeForm) {
    feeForm.addEventListener("submit", addFee);
  }
}

function setupButtons() {
  const loginForm = $("#loginForm");

  if (loginForm) {
    loginForm.addEventListener("submit", handleLogin);
  }

  const logoutButton = $("#logoutBtn");

  if (logoutButton) {
    logoutButton.addEventListener("click", handleLogout);
  }

  const saveAttendanceButton = $("#saveAttendance");

  if (saveAttendanceButton) {
    saveAttendanceButton.addEventListener("click", saveAttendance);
  }

  const backupButton = $("#backupBtn");

  if (backupButton) {
    backupButton.addEventListener("click", backupData);
  }

  const restoreFile = $("#restoreFile");

  if (restoreFile) {
    restoreFile.addEventListener("change", restoreData);
  }

  const languageSelect = $("#language") || $("#languageSelect");

  if (languageSelect) {
    languageSelect.addEventListener("change", event => {
      currentLanguage = event.target.value;
      localStorage.setItem(LANG_KEY, currentLanguage);
      applyLanguage();
    });
  }

  const attendanceGrade = $("#attendanceGrade");
  if (attendanceGrade) {
    attendanceGrade.addEventListener("change", renderAttendanceList);
  }

  const attendanceDate = $("#attendanceDate");
  if (attendanceDate) {
    attendanceDate.value = today();
    attendanceDate.addEventListener("change", renderAttendanceList);
  }

  const reportStudents = $("#reportStudents");
  if (reportStudents) {
    reportStudents.addEventListener("click", () => exportReport("students"));
  }

  const reportFees = $("#reportFees");
  if (reportFees) {
    reportFees.addEventListener("click", () => exportReport("fees"));
  }

  const reportExams = $("#reportExams");
  if (reportExams) {
    reportExams.addEventListener("click", () => exportReport("exams"));
  }

  document.addEventListener("click", handleGlobalClick);
}

/* ---------------- GLOBAL CLICK HANDLER ---------------- */

function handleGlobalClick(event) {
  const deleteButton = event.target.closest("[data-delete-type]");

  if (deleteButton) {
    const type = deleteButton.dataset.deleteType;
    const id = deleteButton.dataset.id;

    if (!id) return;

    if (!confirm("Record kana haquu barbaaddaa?")) return;

    deleteRecord(type, id);
  }
}

/* ---------------- DELETE RECORDS ---------------- */

function deleteRecord(type, id) {
  const allowed = {
    student: "students",
    teacher: "teachers",
    exam: "exams",
    homework: "homework",
    fee: "fees",
    submission: "submissions"
  };

  const collection = allowed[type];
  if (!collection) return;

  if (type === "fee" && !isAdmin() && !isFinance()) {
    showToast("Hayyama hin qabdu.", "error");
    return;
  }

  if (type === "teacher" && !isAdmin()) {
    showToast("Admin qofa haquu danda'a.", "error");
    return;
  }

  data[collection] = data[collection].filter(item => item.id !== id);

  saveData();
  renderAll();
  updateDashboard();
  showToast("Record haquun milkaa'e.");
}

/* ---------------- LANGUAGE ---------------- */

const translations = {
  en: {
    dashboard: "Dashboard",
    students: "Students",
    teachers: "Teachers",
    attendance: "Attendance",
    exams: "Examinations",
    homework: "Homework",
    fees: "Finance",
    reports: "Reports",
    users: "Users"
  },
  om: {
    dashboard: "Gabatee Odeeffannoo",
    students: "Barattoota",
    teachers: "Barsiisota",
    attendance: "Hirmaannaa",
    exams: "Qormaata",
    homework: "Hojii Manaa",
    fees: "Faayinaansii",
    reports: "Gabaasa",
    users: "Fayyadamtoota"
  }
};

function setupLanguage() {
  const selector = $("#language") || $("#languageSelect");

  if (selector) {
    selector.value = currentLanguage;
  }
}

function applyLanguage() {
  const dictionary = translations[currentLanguage] || translations.en;

  $$("[data-translate]").forEach(element => {
    const key = element.dataset.translate;
    if (dictionary[key]) {
      element.textContent = dictionary[key];
    }
  });

  setupLanguage();
}

/* ---------------- FEE FORM SUPPORT ---------------- */

function ensureFeeFields() {
  const feeForm = $("#feeForm");
  if (!feeForm) return;

  if (!$("#feeMonth")) {
    const monthField = document.createElement("label");
    monthField.innerHTML = `
      Payment month
      <input type="month" id="feeMonth" name="month"
        value="${today().slice(0, 7)}">
    `;
    feeForm.appendChild(monthField);
  }

  if (!$("#monthlyFee")) {
    const monthlyField = document.createElement("label");
    monthlyField.innerHTML = `
      Monthly fee (ETB)
      <input type="number" id="monthlyFee"
        name="monthlyFee" min="0" step="0.01">
    `;
    feeForm.appendChild(monthlyField);
  }
}

/* ================= END OF PART 1 =================
   PART 2 itti aansee maxxansi.
   Hanga PART 3 xumuramutti hin save godhin.
   ================================================= */

/* =========================================================
   BILAL SCHOOL MANAGEMENT SYSTEM
   COMPLETE APP.JS — PART 2 OF 3
   Students, Teachers, Attendance, Exams, Homework, Finance
   ========================================================= */

/* ---------------- STUDENTS ---------------- */

function addStudent(event) {
  event.preventDefault();

  if (!isAdmin()) {
    showToast("Admin qofa barataa dabaluu danda'a.", "error");
    return;
  }

  const form = event.currentTarget;
  const fields = getFormData(form);

  const name = String(fields.name || "").trim();
  const grade = String(fields.grade || "").trim();

  if (!name || !grade) {
    showToast("Maqaa fi kutaa barataa guuti.", "error");
    return;
  }

  data.students.push({
    id: makeId("BIL"),
    name,
    grade,
    gender: fields.gender || "",
    age: fields.age || "",
    parent: fields.parent || "",
    phone: fields.phone || "",
    address: fields.address || "",
    registrationDate: fields.registrationDate || today(),
    createdAt: new Date().toISOString()
  });

  saveData();
  form.reset();
  refreshSelects();
  renderStudents();
  updateDashboard();

  showToast("Barataan milkaa'inaan dabalame.");
}

function renderStudents() {
  const container = $("#studentsTable");
  if (!container) return;

  if (!data.students.length) {
    container.innerHTML = "<p>No students registered yet.</p>";
    return;
  }

  container.innerHTML = `
    <div class="table-responsive">
      <table>
        <thead>
          <tr>
            <th>No.</th>
            <th>Student Name</th>
            <th>Grade</th>
            <th>Gender</th>
            <th>Parent</th>
            <th>Phone</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${data.students.map((student, index) => `
            <tr>
              <td>${index + 1}</td>
              <td>${escapeHTML(student.name)}</td>
              <td>${escapeHTML(student.grade)}</td>
              <td>${escapeHTML(student.gender || "-")}</td>
              <td>${escapeHTML(student.parent || "-")}</td>
              <td>${escapeHTML(student.phone || "-")}</td>
              <td>
                ${isAdmin() ? `
                  <button type="button"
                    data-delete-type="student"
                    data-id="${escapeHTML(student.id)}">
                    Delete
                  </button>` : "-"}
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

/* ---------------- TEACHERS ---------------- */

function addTeacher(event) {
  event.preventDefault();

  if (!isAdmin()) {
    showToast("Admin qofa barsiisaa dabaluu danda'a.", "error");
    return;
  }

  const form = event.currentTarget;
  const fields = getFormData(form);

  const name = String(fields.name || "").trim();

  if (!name) {
    showToast("Maqaa barsiisaa guuti.", "error");
    return;
  }

  data.teachers.push({
    id: makeId("T"),
    name,
    gender: fields.gender || "",
    phone: fields.phone || "",
    email: fields.email || "",
    subject: fields.subject || "",
    grade: fields.grade || "",
    address: fields.address || "",
    createdAt: new Date().toISOString()
  });

  saveData();
  form.reset();
  renderTeachers();
  updateDashboard();

  showToast("Barsiisaan milkaa'inaan dabalame.");
}

function renderTeachers() {
  const container = $("#teachersTable");
  if (!container) return;

  if (!data.teachers.length) {
    container.innerHTML = "<p>No teachers registered yet.</p>";
    return;
  }

  container.innerHTML = `
    <div class="table-responsive">
      <table>
        <thead>
          <tr>
            <th>No.</th>
            <th>Name</th>
            <th>Subject</th>
            <th>Grade</th>
            <th>Phone</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${data.teachers.map((teacher, index) => `
            <tr>
              <td>${index + 1}</td>
              <td>${escapeHTML(teacher.name)}</td>
              <td>${escapeHTML(teacher.subject || "-")}</td>
              <td>${escapeHTML(teacher.grade || "-")}</td>
              <td>${escapeHTML(teacher.phone || "-")}</td>
              <td>
                ${isAdmin() ? `
                  <button type="button"
                    data-delete-type="teacher"
                    data-id="${escapeHTML(teacher.id)}">
                    Delete
                  </button>` : "-"}
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

/* ---------------- ATTENDANCE ---------------- */

function renderAttendanceList() {
  const container = $("#attendanceList");
  if (!container) return;

  const grade = $("#attendanceGrade")?.value || "";
  const date = $("#attendanceDate")?.value || today();

  const students = data.students.filter(student =>
    !grade || student.grade === grade
  );

  if (!students.length) {
    container.innerHTML = "<p>No students found for this grade.</p>";
    return;
  }

  container.innerHTML = `
    <div class="table-responsive">
      <table>
        <thead>
          <tr>
            <th>No.</th>
            <th>Student</th>
            <th>Attendance</th>
          </tr>
        </thead>
        <tbody>
          ${students.map((student, index) => {
            const existing = data.attendance.find(record =>
              record.studentId === student.id &&
              record.date === date
            );

            const status = existing?.status || "Present";

            return `
              <tr>
                <td>${index + 1}</td>
                <td>${escapeHTML(student.name)}</td>
                <td>
                  <select
                    class="attendance-status"
                    data-student-id="${escapeHTML(student.id)}">
                    <option value="Present"
                      ${status === "Present" ? "selected" : ""}>
                      Present
                    </option>
                    <option value="Absent"
                      ${status === "Absent" ? "selected" : ""}>
                      Absent
                    </option>
                    <option value="Late"
                      ${status === "Late" ? "selected" : ""}>
                      Late
                    </option>
                  </select>
                </td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function saveAttendance() {
  if (!isAdmin() && !isTeacher()) {
    showToast("Hayyama attendance hin qabdu.", "error");
    return;
  }

  const date = $("#attendanceDate")?.value || today();

  const inputs = $$(".attendance-status");

  if (!inputs.length) {
    showToast("Barattoonni hin argamne.", "error");
    return;
  }

  inputs.forEach(input => {
    const studentId = input.dataset.studentId;
    const status = input.value;

    const existingIndex = data.attendance.findIndex(record =>
      record.studentId === studentId &&
      record.date === date
    );

    const record = {
      id: existingIndex >= 0
        ? data.attendance[existingIndex].id
        : makeId("ATT"),
      studentId,
      date,
      status,
      updatedAt: new Date().toISOString()
    };

    if (existingIndex >= 0) {
      data.attendance[existingIndex] = record;
    } else {
      data.attendance.push(record);
    }
  });

  saveData();
  renderAttendanceList();
  updateDashboard();

  showToast("Attendance olkaa'e.");
}

function renderAttendance() {
  renderAttendanceList();
}

/* ---------------- EXAMINATIONS ---------------- */

function addExam(event) {
  event.preventDefault();

  if (!isAdmin() && !isTeacher()) {
    showToast("Hayyama qabxii galchuu hin qabdu.", "error");
    return;
  }

  const form = event.currentTarget;
  const fields = getFormData(form);

  const studentId = fields.studentId;
  const subject = String(fields.subject || "").trim();
  const exam = String(fields.exam || "Exam").trim();
  const score = Number(fields.score);

  if (!studentId || !subject || fields.score === "") {
    showToast("Odeeffannoo qormaataa guuti.", "error");
    return;
  }

  if (!Number.isFinite(score) || score < 0 || score > 100) {
    showToast("Qabxiin 0 hanga 100 gidduu ta'uu qaba.", "error");
    return;
  }

  const student = getStudent(studentId);

  if (!student) {
    showToast("Barataan hin argamne.", "error");
    return;
  }

  data.exams.push({
    id: makeId("EX"),
    studentId,
    studentName: student.name,
    grade: student.grade,
    subject,
    exam,
    score,
    semester: fields.semester || "Semester 1",
    date: fields.date || today(),
    createdAt: new Date().toISOString()
  });

  saveData();
  form.reset();
  refreshSelects();
  renderExams();
  updateDashboard();

  showToast("Qabxiin milkaa'inaan galmaa'e.");
}

function getLetterGrade(score) {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  if (score >= 50) return "E";
  return "F";
}

function renderExams() {
  const container = $("#examsTable");
  if (!container) return;

  if (!data.exams.length) {
    container.innerHTML = "<p>No examination results available.</p>";
    return;
  }

  const rows = data.exams.map((exam, index) => `
    <tr>
      <td>${index + 1}</td>
      <td>${escapeHTML(exam.studentName || studentName(exam.studentId))}</td>
      <td>${escapeHTML(exam.grade || "")}</td>
      <td>${escapeHTML(exam.subject)}</td>
      <td>${escapeHTML(exam.exam)}</td>
      <td>${escapeHTML(exam.semester || "-")}</td>
      <td>${Number(exam.score).toFixed(1)}</td>
      <td>${getLetterGrade(Number(exam.score))}</td>
      <td>
        ${(isAdmin() || isTeacher()) ? `
          <button type="button"
            data-delete-type="exam"
            data-id="${escapeHTML(exam.id)}">
            Delete
          </button>` : "-"}
      </td>
    </tr>
  `).join("");

  container.innerHTML = `
    <div class="table-responsive">
      <table>
        <thead>
          <tr>
            <th>No.</th>
            <th>Student</th>
            <th>Grade</th>
            <th>Subject</th>
            <th>Exam</th>
            <th>Semester</th>
            <th>Score /100</th>
            <th>Grade</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

/* ---------------- HOMEWORK ---------------- */

function addHomework(event) {
  event.preventDefault();

  if (!isAdmin() && !isTeacher()) {
    showToast("Hayyama homework dabaluu hin qabdu.", "error");
    return;
  }

  const form = event.currentTarget;
  const fields = getFormData(form);

  const title = String(fields.title || "").trim();

  if (!title) {
    showToast("Mata duree homework guuti.", "error");
    return;
  }

  data.homework.push({
    id: makeId("HW"),
    title,
    grade: fields.grade || "",
    subject: fields.subject || "",
    type: fields.type || "Text",
    dueDate: fields.dueDate || "",
    instructions: fields.instructions || "",
    createdBy: currentProfile?.full_name || "",
    createdAt: new Date().toISOString()
  });

  saveData();
  form.reset();
  refreshSelects();
  renderHomework();

  showToast("Homework dabalame.");
}

function renderHomework() {
  const container = $("#homeworkList");
  if (!container) return;

  if (!data.homework.length) {
    container.innerHTML = "<p>No homework available.</p>";
    return;
  }

  container.innerHTML = data.homework.map(homework => `
    <div class="homework-card">
      <h3>${escapeHTML(homework.title)}</h3>
      <p><strong>Grade:</strong> ${escapeHTML(homework.grade)}</p>
      <p><strong>Subject:</strong> ${escapeHTML(homework.subject)}</p>
      <p><strong>Type:</strong> ${escapeHTML(homework.type)}</p>
      <p><strong>Due:</strong> ${escapeHTML(homework.dueDate || "-")}</p>
      <p>${escapeHTML(homework.instructions || "")}</p>
      ${(isAdmin() || isTeacher()) ? `
        <button type="button"
          data-delete-type="homework"
          data-id="${escapeHTML(homework.id)}">
          Delete
        </button>` : ""}
    </div>
  `).join("");
}

/* ---------------- HOMEWORK SUBMISSIONS ---------------- */

function addSubmission(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const fields = getFormData(form);

  if (!fields.studentId || !fields.homeworkId) {
    showToast("Student fi Homework filadhu.", "error");
    return;
  }

  const homework = data.homework.find(item =>
    item.id === fields.homeworkId
  );

  if (!homework) {
    showToast("Homework hin argamne.", "error");
    return;
  }

  const attachmentInput = $("#submissionAttachment") ||
    form.querySelector('input[type="file"]');

  const file = attachmentInput?.files?.[0];

  if (file && file.size > 5 * 1024 * 1024) {
    showToast("Faayiliin 5 MB caaluu hin qabu.", "error");
    return;
  }

  if (file) {
    showToast(
      "Hubachiisa: faayiliin kun yeroo ammaa local record keessatti hin olkaa'amu. Text qofatu olkaa'ama.",
      "error"
    );
  }

  data.submissions.push({
    id: makeId("SUB"),
    studentId: fields.studentId,
    homeworkId: fields.homeworkId,
    answer: fields.answer || "",
    attachmentName: file?.name || "",
    score: null,
    feedback: "",
    submittedAt: new Date().toISOString()
  });

  saveData();
  form.reset();
  renderSubmissions();

  showToast("Submission galmaa'e.");
}

function renderSubmissions() {
  const container = $("#submissionList");
  if (!container) return;

  if (!data.submissions.length) {
    container.innerHTML = "<p>No submissions yet.</p>";
    return;
  }

  container.innerHTML = `
    <div class="table-responsive">
      <table>
        <thead>
          <tr>
            <th>Student</th>
            <th>Homework</th>
            <th>Answer</th>
            <th>Score</th>
            <th>Feedback</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${data.submissions.map(submission => {
            const homework = data.homework.find(item =>
              item.id === submission.homeworkId
            );

            return `
              <tr>
                <td>${escapeHTML(studentName(submission.studentId))}</td>
                <td>${escapeHTML(homework?.title || "Deleted homework")}</td>
                <td>${escapeHTML(submission.answer || "-")}</td>
                <td>
                  ${submission.score === null ||
                    submission.score === undefined
                    ? "Not graded"
                    : escapeHTML(submission.score)}
                </td>
                <td>${escapeHTML(submission.feedback || "-")}</td>
                <td>
                  ${(isAdmin() || isTeacher()) ? `
                    <button type="button"
                      data-delete-type="submission"
                      data-id="${escapeHTML(submission.id)}">
                      Delete
                    </button>` : "-"}
                </td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    </div>
  `;
}

/* ---------------- FINANCE / FEES ---------------- */

function addFee(event) {
  event.preventDefault();

  if (!isAdmin() && !isFinance()) {
    showToast("Finance permission hin qabdu.", "error");
    return;
  }

  const form = event.currentTarget;
  const fields = getFormData(form);

  const studentId = fields.studentId;
  const amount = Number(fields.amount);

  if (!studentId || fields.amount === "") {
    showToast("Barataa fi kaffaltii guuti.", "error");
    return;
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    showToast("Kaffaltiin sirrii ta'uu qaba.", "error");
    return;
  }

  const student = getStudent(studentId);

  if (!student) {
    showToast("Barataan hin argamne.", "error");
    return;
  }

  data.fees.push({
    id: makeId("FEE"),
    studentId,
    studentName: student.name,
    amount,
    date: fields.date || today(),
    month: fields.month || today().slice(0, 7),
    monthlyFee: Number(fields.monthlyFee || 0),
    reference: fields.reference || "",
    recordedBy: currentProfile?.full_name || "",
    createdAt: new Date().toISOString()
  });

  saveData();
  form.reset();

  ensureFeeFields();

  const monthInput = $("#feeMonth");
  if (monthInput) monthInput.value = today().slice(0, 7);

  renderFees();
  updateDashboard();

  showToast("Kaffaltiin milkaa'inaan galmaa'e.");
}

function getMonthlyFee(studentId) {
  const records = data.fees.filter(fee =>
    fee.studentId === studentId && Number(fee.monthlyFee) > 0
  );

  if (!records.length) return 0;

  return Number(records[records.length - 1].monthlyFee);
}

function getMonthlyPayments(studentId, month) {
  return data.fees
    .filter(fee =>
      fee.studentId === studentId &&
      fee.month === month
    )
    .reduce((total, fee) => total + Number(fee.amount || 0), 0);
}

function getFeeStatus(studentId, month) {
  const monthlyFee = getMonthlyFee(studentId);

  if (monthlyFee <= 0) {
    return {
      status: "Not Set",
      unpaid: 0,
      paid: 0,
      monthlyFee: 0
    };
  }

  const paid = getMonthlyPayments(studentId, month);
  const remaining = Math.max(0, monthlyFee - paid);

  return {
    status: remaining <= 0 ? "Paid" : "Unpaid",
    unpaid: remaining,
    paid,
    monthlyFee
  };
}

function getUnpaidMonths(student) {
  const monthlyFee = getMonthlyFee(student.id);

  if (monthlyFee <= 0) return [];

  const start = student.registrationDate || today();
  const startDate = new Date(start + "T00:00:00");
  const now = new Date();

  const months = [];
  const cursor = new Date(
    startDate.getFullYear(),
    startDate.getMonth(),
    1
  );

  const currentMonth = new Date(
    now.getFullYear(),
    now.getMonth(),
    1
  );

  while (cursor < currentMonth) {
    const month =
      cursor.getFullYear() + "-" +
      String(cursor.getMonth() + 1).padStart(2, "0");

    const status = getFeeStatus(student.id, month);

    if (status.unpaid > 0) {
      months.push({
        month,
        unpaid: status.unpaid
      });
    }

    cursor.setMonth(cursor.getMonth() + 1);

    if (months.length > 120) break;
  }

  return months;
}

function feeStatusColor(unpaidCount) {
  if (unpaidCount === 0) return "#16803c";
  if (unpaidCount === 1) return "#d97706";
  if (unpaidCount === 2) return "#2563eb";
  return "#dc2626";
}

function renderFeeStudentSummary() {
  const students = data.students;

  return students.map(student => {
    const unpaidMonths = getUnpaidMonths(student);
    const unpaidCount = unpaidMonths.length;
    const color = feeStatusColor(unpaidCount);

    const totalPaid = data.fees
      .filter(fee => fee.studentId === student.id)
      .reduce((sum, fee) => sum + Number(fee.amount || 0), 0);

    const monthlyFee = getMonthlyFee(student.id);

    return `
      <tr>
        <td>${escapeHTML(student.name)}</td>
        <td>${escapeHTML(student.grade)}</td>
        <td>${formatMoney(monthlyFee)}</td>
        <td>${formatMoney(totalPaid)}</td>
        <td>
          <span style="
            background:${color};
            color:white;
            padding:4px 9px;
            border-radius:5px;
          ">
            ${unpaidCount === 0
              ? (monthlyFee > 0 ? "Regular" : "Fee not set")
              : unpaidCount + " unpaid month(s)"}
          </span>
        </td>
      </tr>
    `;
  }).join("");
}

function renderFees() {
  const container = $("#feesTable");
  if (!container) return;

  const total = data.fees.reduce(
    (sum, fee) => sum + Number(fee.amount || 0),
    0
  );

  const summary = `
    <div class="finance-summary">
      <h3>Total collected: ${formatMoney(total)}</h3>
      <p>Students: ${data.students.length}</p>
    </div>
  `;

  const payments = data.fees.length
    ? `
      <h3>Payment Records</h3>
      <div class="table-responsive">
        <table>
          <thead>
            <tr>
              <th>Student</th>
              <th>Amount</th>
              <th>Month</th>
              <th>Date</th>
              <th>Reference</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${data.fees.map(fee => `
              <tr>
                <td>${escapeHTML(fee.studentName || studentName(fee.studentId))}</td>
                <td>${formatMoney(fee.amount)}</td>
                <td>${escapeHTML(fee.month || "-")}</td>
                <td>${escapeHTML(fee.date || "-")}</td>
                <td>${escapeHTML(fee.reference || "-")}</td>
                <td>
                  ${isAdmin() || isFinance() ? `
                    <button type="button"
                      data-delete-type="fee"
                      data-id="${escapeHTML(fee.id)}">
                      Delete
                    </button>` : "-"}
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `
    : "<p>No payment records yet.</p>";

  const studentSummary = `
    <h3>Student Fee Status</h3>
    <div class="table-responsive">
      <table>
        <thead>
          <tr>
            <th>Student</th>
            <th>Grade</th>
            <th>Monthly Fee</th>
            <th>Total Paid</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${renderFeeStudentSummary()}
        </tbody>
      </table>
    </div>
  `;

  container.innerHTML = summary + payments + studentSummary;
}

/* ---------------- DASHBOARD ---------------- */

function updateDashboard() {
  const studentCount = $("#studentCount");
  const teacherCount = $("#teacherCount");
  const attendanceCount = $("#attendanceCount");
  const feeCount = $("#feeCount");

  if (studentCount) {
    studentCount.textContent = data.students.length;
  }

  if (teacherCount) {
    teacherCount.textContent = data.teachers.length;
  }

  if (attendanceCount) {
    const date = today();

    const present = data.attendance.filter(record =>
      record.date === date && record.status === "Present"
    ).length;

    attendanceCount.textContent = present;
  }

  if (feeCount) {
    const total = data.fees.reduce(
      (sum, fee) => sum + Number(fee.amount || 0),
      0
    );

    feeCount.textContent = formatMoney(total);
  }

  const recentStudents = $("#recentStudents");

  if (recentStudents) {
    const recent = [...data.students].slice(-5).reverse();

    recentStudents.innerHTML = recent.length
      ? recent.map(student => `
          <li>
            ${escapeHTML(student.name)}
            — ${escapeHTML(student.grade)}
          </li>
        `).join("")
      : "<li>No students registered.</li>";
  }

  const gradeGrid = $("#gradeGrid");

  if (gradeGrid) {
    gradeGrid.innerHTML = GRADES.map(grade => {
      const count = data.students.filter(student =>
        student.grade === grade
      ).length;

      return `
        <div class="grade-card">
          <strong>${escapeHTML(grade)}</strong>
          <span>${count} students</span>
        </div>
      `;
    }).join("");
  }
}

/* ---------------- RENDER ALL ---------------- */

function renderAll() {
  renderStudents();
  renderTeachers();
  renderAttendance();
  renderExams();
  renderHomework();
  renderSubmissions();

  if (isAdmin() || isFinance()) {
    renderFees();
  }

  refreshSelects();
  updateDashboard();
}

/* ================= END OF PART 2 =================
   PART 3 itti aansee maxxansi.
   Kutaa 3 keessatti User Management, Profile Code,
   Reports, Backup fi Search ni dabalama.
   ================================================= */

/* =========================================================
   BILAL SCHOOL MANAGEMENT SYSTEM
   COMPLETE APP.JS — PART 3 OF 3
   User Management, Profile Codes, Reports, Backup, Search
   ========================================================= */

/* ---------------- ADMIN USER MANAGEMENT ---------------- */

async function loadUsers() {
  if (!isAdmin()) {
    showToast("Admin qofa fayyadamtoota ilaalu danda'a.", "error");
    return;
  }

  const container = $("#usersTable");
  if (!container) return;

  container.innerHTML = "<p>Loading users...</p>";

  try {
    const { data: users, error } = await supabaseClient
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    if (!users || !users.length) {
      container.innerHTML = "<p>No users found.</p>";
      return;
    }

    container.innerHTML = `
      <div class="table-responsive">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Profile Code</th>
              <th>Role</th>
              <th>Status</th>
              <th>Active</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${users.map(user => `
              <tr>
                <td>${escapeHTML(user.full_name || user.name || "-")}</td>
                <td>${escapeHTML(user.profile_code || "-")}</td>
                <td>
                  <select data-user-role="${escapeHTML(user.id)}">
                    <option value="admin"
                      ${normalizeRole(user.role) === "admin" ? "selected" : ""}>
                      Admin
                    </option>
                    <option value="teacher"
                      ${normalizeRole(user.role) === "teacher" ? "selected" : ""}>
                      Teacher
                    </option>
                    <option value="finance"
                      ${normalizeRole(user.role) === "finance" ? "selected" : ""}>
                      Finance
                    </option>
                  </select>
                </td>
                <td>${escapeHTML(user.status || "pending")}</td>
                <td>
                  <input type="checkbox"
                    data-user-active="${escapeHTML(user.id)}"
                    ${user.is_active !== false ? "checked" : ""}>
                </td>
                <td>
                  ${user.status !== "approved" ? `
                    <button type="button"
                      data-approve-user="${escapeHTML(user.id)}">
                      Approve
                    </button>` : ""}
                  <button type="button"
                    data-save-user="${escapeHTML(user.id)}">
                    Save
                  </button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;

  } catch (error) {
    console.error("Load users error:", error);
    container.innerHTML =
      "<p>Users loading failed. Check Supabase table and permissions.</p>";
  }
}

async function approveUser(userId) {
  if (!isAdmin()) return;

  try {
    const { error } = await supabaseClient
      .from("profiles")
      .update({ status: "approved" })
      .eq("id", userId);

    if (error) throw error;

    showToast("User approved.");
    await loadUsers();

  } catch (error) {
    console.error(error);
    showToast("User approval failed.", "error");
  }
}

async function saveUserChanges(userId) {
  if (!isAdmin()) return;

  const roleSelect = $(`[data-user-role="${CSS.escape(userId)}"]`);
  const activeInput = $(`[data-user-active="${CSS.escape(userId)}"]`);

  if (!roleSelect || !activeInput) return;

  const role = normalizeRole(roleSelect.value);

  if (!["admin", "teacher", "finance"].includes(role)) {
    showToast("Invalid user role.", "error");
    return;
  }

  if (
    userId === currentUser.id &&
    role !== "admin"
  ) {
    showToast("You cannot remove your own Admin role.", "error");
    return;
  }

  try {
    const { error } = await supabaseClient
      .from("profiles")
      .update({
        role,
        is_active: activeInput.checked
      })
      .eq("id", userId);

    if (error) throw error;

    showToast("User information updated.");
    await loadUsers();

  } catch (error) {
    console.error(error);
    showToast("User update failed.", "error");
  }
}

/* ---------------- USER TABLE EVENTS ---------------- */

function setupUserManagementEvents() {
  const container = $("#usersTable");
  if (!container) return;

  container.addEventListener("click", async event => {
    const approveButton = event.target.closest("[data-approve-user]");
    const saveButton = event.target.closest("[data-save-user]");

    if (approveButton) {
      await approveUser(approveButton.dataset.approveUser);
    }

    if (saveButton) {
      await saveUserChanges(saveButton.dataset.saveUser);
    }
  });
}

/* ---------------- ADMIN CREATE USER ---------------- */

/*
  IMPORTANT:
  Account creation must use a protected server-side Edge Function.
  Never put the Supabase service_role key in app.js.

  This function expects a deployed Edge Function named:
  admin-create-user

  Expected input:
  {
    full_name,
    profile_code,
    role
  }

  It should create the Auth account with a secure
  one-time setup flow and insert the matching profile.
*/

async function adminCreateUser(event) {
  event.preventDefault();

  if (!isAdmin()) {
    showToast("Admin qofa account uumuu danda'a.", "error");
    return;
  }

  const form = event.currentTarget;
  const fields = getFormData(form);

  const fullName = String(fields.full_name || fields.name || "").trim();
  const profileCode = String(fields.profile_code || "").trim().toUpperCase();
  const role = normalizeRole(fields.role);

  if (!fullName || !profileCode || !role) {
    showToast("Name, Profile Code fi Role guuti.", "error");
    return;
  }

  if (!/^[A-Z0-9_-]{4,20}$/.test(profileCode)) {
    showToast("Profile Code: 4–20 characters, A-Z, 0-9, _ or -.", "error");
    return;
  }

  if (!["admin", "teacher", "finance"].includes(role)) {
    showToast("Role sirrii filadhu.", "error");
    return;
  }

  try {
    const { data: result, error } =
      await supabaseClient.functions.invoke("admin-create-user", {
        body: {
          full_name: fullName,
          profile_code: profileCode,
          role
        }
      });

    if (error) throw error;

    if (result?.error) {
      throw new Error(result.error);
    }

    form.reset();
    showToast("Account uumame. Profile Code: " + profileCode);
    await loadUsers();

  } catch (error) {
    console.error("Create user error:", error);
    showToast(
      error.message || "Account uumuu hin dandeenye.",
      "error"
    );
  }
}

/* ---------------- PROFILE CODE FIRST LOGIN ---------------- */

/*
  First-login password setup also requires a secure Edge Function.
  This function is only a frontend caller. Server-side validation
  and one-time token verification must be implemented separately.
*/

async function setupFirstPassword(event) {
  event.preventDefault();

  const form = event.currentTarget;
  const fields = getFormData(form);

  const profileCode = String(fields.profile_code || "")
    .trim().toUpperCase();

  const setupToken = String(fields.setup_token || "").trim();
  const password = String(fields.password || "");
  const confirmPassword = String(fields.confirm_password || "");

  if (!profileCode || !setupToken || !password || !confirmPassword) {
    showToast("Odeeffannoo hunda guuti.", "error");
    return;
  }

  if (password.length < 8) {
    showToast("Password yoo xiqqaate characters 8 qabaachuu qaba.", "error");
    return;
  }

  if (password !== confirmPassword) {
    showToast("Password lamaanuu wal hin simne.", "error");
    return;
  }

  try {
    const { data: result, error } =
      await supabaseClient.functions.invoke("setup-first-password", {
        body: {
          profile_code: profileCode,
          setup_token: setupToken,
          new_password: password
        }
      });

    if (error) throw error;
    if (result?.error) throw new Error(result.error);

    form.reset();
    showToast("Password haaraan kaa'ame. Amma seeni.");

  } catch (error) {
    console.error(error);
    showToast(
      error.message || "Password jijjiiruun hin milkoofne.",
      "error"
    );
  }
}

/* ---------------- SEARCH ---------------- */

function setupSearch() {
  const searchInput = $("#globalSearch") ||
    $("#searchInput") ||
    $('input[type="search"]');

  if (!searchInput) return;

  searchInput.addEventListener("input", () => {
    const query = searchInput.value.toLowerCase().trim();

    $$("#studentsTable tbody tr").forEach(row => {
      row.style.display =
        row.textContent.toLowerCase().includes(query) ? "" : "none";
    });

    $$("#teachersTable tbody tr").forEach(row => {
      row.style.display =
        row.textContent.toLowerCase().includes(query) ? "" : "none";
    });

    $$("#examsTable tbody tr").forEach(row => {
      row.style.display =
        row.textContent.toLowerCase().includes(query) ? "" : "none";
    });

    $$("#feesTable tbody tr").forEach(row => {
      row.style.display =
        row.textContent.toLowerCase().includes(query) ? "" : "none";
    });
  });
}

/* ---------------- BACKUP DATA ---------------- */

function backupData() {
  if (!isAdmin()) {
    showToast("Admin qofa backup fudhachuu danda'a.", "error");
    return;
  }

  const backup = {
    application: "Bilal School Management System",
    version: 1,
    exportedAt: new Date().toISOString(),
    data
  };

  const blob = new Blob(
    [JSON.stringify(backup, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "bilal-school-backup-" + today() + ".json";
  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);

  showToast("Backup downloaded.");
}

/* ---------------- RESTORE DATA ---------------- */

function restoreData(event) {
  if (!isAdmin()) {
    showToast("Admin qofa backup restore gochuu danda'a.", "error");
    event.target.value = "";
    return;
  }

  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();

  reader.onload = () => {
    try {
      const backup = JSON.parse(reader.result);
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
          throw new Error("Invalid backup file: " + key);
        }
      }

      if (!confirm("Current school data bakka buusuuf mirkaneessitaa?")) {
        event.target.value = "";
        return;
      }

      data = {
        ...emptyData(),
        ...restored
      };

      saveData();
      renderAll();

      showToast("Backup restore milkaa'e.");

    } catch (error) {
      console.error(error);
      showToast("Backup file sirrii miti.", "error");
    }

    event.target.value = "";
  };

  reader.onerror = () => {
    showToast("File dubbisuu hin dandeenye.", "error");
    event.target.value = "";
  };

  reader.readAsText(file);
}

/* ---------------- REPORT EXPORT ---------------- */

function exportReport(type) {
  if (type === "fees" && !isAdmin() && !isFinance()) {
    showToast("Finance permission hin qabdu.", "error");
    return;
  }

  if (type === "students" && !isAdmin() && !isTeacher()) {
    showToast("Permission hin qabdu.", "error");
    return;
  }

  if (type === "exams" && !isAdmin() && !isTeacher()) {
    showToast("Permission hin qabdu.", "error");
    return;
  }

  let rows = [];
  let filename = "bilal-report-" + type + "-" + today() + ".csv";

  if (type === "students") {
    rows = [
      ["ID", "Name", "Grade", "Gender", "Parent", "Phone"],
      ...data.students.map(student => [
        student.id,
        student.name,
        student.grade,
        student.gender,
        student.parent,
        student.phone
      ])
    ];
  } else if (type === "fees") {
    rows = [
      ["Student", "Amount", "Month", "Date", "Reference"],
      ...data.fees.map(fee => [
        fee.studentName || studentName(fee.studentId),
        fee.amount,
        fee.month,
        fee.date,
        fee.reference
      ])
    ];
  } else if (type === "exams") {
    rows = [
      ["Student", "Grade", "Subject", "Exam", "Semester", "Score"],
      ...data.exams.map(exam => [
        exam.studentName || studentName(exam.studentId),
        exam.grade,
        exam.subject,
        exam.exam,
        exam.semester,
        exam.score
      ])
    ];
  } else {
    showToast("Report type hin beekamne.", "error");
    return;
  }

  const csv = rows.map(row =>
    row.map(value => {
      const text = String(value ?? "");
      return '"' + text.replace(/"/g, '""') + '"';
    }).join(",")
  ).join("\r\n");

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

  showToast("Report downloaded.");
}

/* ---------------- FINAL EVENT INITIALIZATION ---------------- */

function setupAdditionalForms() {
  const createUserForm = $("#createUserForm");

  if (createUserForm) {
    createUserForm.addEventListener("submit", adminCreateUser);
  }

  const firstPasswordForm = $("#firstPasswordForm");

  if (firstPasswordForm) {
    firstPasswordForm.addEventListener("submit", setupFirstPassword);
  }

  setupUserManagementEvents();
}

function initializeBilalApp() {
  if (!initializeSupabase()) return;

  setupAdditionalForms();
  restoreSession();
}

document.addEventListener("DOMContentLoaded", () => {
  initializeBilalApp();
});

/* ================= END OF PART 3 =================
   END OF APP.JS
   ================================================= */
