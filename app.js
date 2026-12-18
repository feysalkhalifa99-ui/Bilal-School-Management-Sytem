
/* SUPABASE AUTHENTICATION + SIGNUP + ADMIN APPROVAL */

const SUPABASE_URL = 'https://twhoqqrhxeyawrkocuck.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_WYcm_P5x2q6oAGK5HNaXwA_3rmOKApS';

let supabaseClient = null;
let authReady = false;
let currentProfile = null;

function showLogin(message = '') {
  if ($('#loginScreen')) $('#loginScreen').hidden = false;
  if ($('#appShell')) $('#appShell').hidden = true;
  if ($('#loginMessage')) $('#loginMessage').textContent = message;
}

function showAuthenticatedApp(user, profile) {
  currentProfile = profile;

  if ($('#loginScreen')) $('#loginScreen').hidden = true;
  if ($('#appShell')) $('#appShell').hidden = false;

  if ($('#currentUser')) {
    $('#currentUser').textContent =
      profile.full_name || user.email || 'Signed in';
  }

  // Only Admin can access User Management
  if ($('#usersMenu')) {
    $('#usersMenu').hidden = profile.role !== 'admin';
  }

  if (!authReady) {
    authReady = true;
    showPage('dashboard');
  }

  if (profile.role === 'admin') {
    renderUsers();
  }
}

async function checkUserApproval(user) {
  const { data: profile, error } = await supabaseClient
    .from('profiles')
    .select('id,email,full_name,role,status')
    .eq('id', user.id)
    .single();

  if (error || !profile) {
    await supabaseClient.auth.signOut();
    showLogin('User profile hin argamne. Admin qunnamii.');
    return false;
  }

  if (profile.status !== 'approved') {
    await supabaseClient.auth.signOut();

    if (profile.status === 'rejected') {
      showLogin('Account kee Admin irraa fudhatama hin arganne.');
    } else {
      showLogin('Account kee eeyyama Admin eeggachaa jira. Booda irra deebi’i.');
    }

    return false;
  }

  showAuthenticatedApp(user, profile);
  return true;
}

/* SIGNUP */

async function handleSignup(event) {
  event.preventDefault();

  const name = $('#signupName').value.trim();
  const email = $('#signupEmail').value.trim();
  const password = $('#signupPassword').value;
  const button = event.target.querySelector('button[type="submit"]');

  if (!name || !email || password.length < 8) {
    $('#signupMessage').textContent =
      'Maqaa, email fi password yoo xiqqaate qubee 8 guuti.';
    return;
  }

  button.disabled = true;
  button.textContent = 'Registering...';
  $('#signupMessage').textContent = '';

  try {
    const { data, error } = await supabaseClient.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name }
      }
    });

    if (error) throw error;

    $('#signupForm').reset();

    $('#signupMessage').textContent =
      'Galmeen milkaa’eera. Email kee mirkaneessi yoo si gaafate; Admin eeyyama hanga kennutti eegi.';

    if (data.session?.user) {
      await supabaseClient.auth.signOut();
    }

  } catch (error) {
    console.error('Signup error:', error);
    $('#signupMessage').textContent =
      error.message || 'Signup hin milkoofne.';
  } finally {
    button.disabled = false;
    button.textContent = 'Sign Up';
  }
}

/* ADMIN: LOAD REGISTERED USERS */

async function renderUsers() {
  if (!currentProfile || currentProfile.role !== 'admin') return;

  const container = $('#usersTable');
  if (!container) return;

  container.innerHTML = '<p>Loading users...</p>';

  const { data, error } = await supabaseClient
    .from('profiles')
    .select('id,email,full_name,role,status,created_at')
    .order('created_at', { ascending: false });

  if (error) {
    container.textContent = 'Users load hin dandeenye: ' + error.message;
    return;
  }

  if (!data || !data.length) {
    container.innerHTML = '<p>No registered users.</p>';
    return;
  }

  container.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Name</th>
          <th>Email</th>
          <th>Role</th>
          <th>Status</th>
          <th>Action</th>
        </tr>
      </thead>
      <tbody>
        ${data.map(user => `
          <tr>
            <td>${escapeHTML(user.full_name || '')}</td>
            <td>${escapeHTML(user.email || '')}</td>
            <td>
              ${user.role === 'admin'
                ? 'Admin'
                : `<select data-user-role="${escapeHTML(user.id)}">
                    <option value="student" ${user.role === 'student' ? 'selected' : ''}>Student</option>
                    <option value="teacher" ${user.role === 'teacher' ? 'selected' : ''}>Teacher</option>
                  </select>`
              }
            </td>
            <td>${escapeHTML(user.status)}</td>
            <td>
              ${user.role === 'admin'
                ? 'Admin account'
                : `
                  <button type="button" data-user-action="approved"
                    data-user-id="${escapeHTML(user.id)}">Approve</button>
                  <button type="button" data-user-action="rejected"
                    data-user-id="${escapeHTML(user.id)}">Reject</button>
                `
              }
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

/* ADMIN: APPROVE OR REJECT USERS */

document.addEventListener('click', async event => {
  const action = event.target.dataset.userAction;
  const userId = event.target.dataset.userId;

  if (!action || !userId) return;

  if (!currentProfile || currentProfile.role !== 'admin') {
    toast('Admin qofatu hojii kana gochuu danda’a.');
    return;
  }

  const roleSelect = document.querySelector(
    `[data-user-role="${userId}"]`
  );

  const newRole = roleSelect?.value || 'student';

  event.target.disabled = true;

  try {
    const { error } = await supabaseClient
      .from('profiles')
      .update({
        status: action,
        role: newRole
      })
      .eq('id', userId);

    if (error) throw error;

    $('#userMessage').textContent =
      action === 'approved'
        ? 'User approved successfully.'
        : 'User rejected.';

    await renderUsers();

  } catch (error) {
    console.error('User update error:', error);
    $('#userMessage').textContent =
      'User update hin milkoofne: ' + error.message;
  } finally {
    event.target.disabled = false;
  }
});

/* INITIALIZE AUTHENTICATION */

async function initializeAuthentication() {
  if (!window.supabase?.createClient) {
    showLogin('Supabase library hin fe’amne. Internet ilaali.');
    return;
  }

  supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
  );

  $('#signupForm')?.addEventListener('submit', handleSignup);

  const loginForm = $('#loginForm');
  const loginButton = loginForm?.querySelector('button[type="submit"]');

  loginForm?.addEventListener('submit', async event => {
    event.preventDefault();

    const email = $('#loginEmail').value.trim();
    const password = $('#loginPassword').value;

    if (!email || !password) {
      showLogin('Email fi password guuti.');
      return;
    }

    loginButton.disabled = true;
    loginButton.textContent = 'Signing in...';

    try {
      const { data, error } =
        await supabaseClient.auth.signInWithPassword({
          email,
          password
        });

      if (error) throw error;

      if (!data.user) throw new Error('User hin argamne.');

      $('#loginPassword').value = '';

      await checkUserApproval(data.user);

    } catch (error) {
      console.error('Login error:', error);

      showLogin(
        error.message === 'Invalid login credentials'
          ? 'Email ykn password sirrii miti.'
          : error.message
      );
    } finally {
      loginButton.disabled = false;
      loginButton.textContent = 'Login';
    }
  });

  $('#logoutBtn')?.addEventListener('click', async () => {
    const { error } = await supabaseClient.auth.signOut();

    if (error) {
      toast(error.message);
      return;
    }

    currentProfile = null;
    authReady = false;
    showLogin('Milkaa’inaan keessaa baate.');
  });

  // Check existing session and approval on every page load
  try {
    const { data, error } = await supabaseClient.auth.getSession();

    if (error) throw error;

    if (data.session?.user) {
      await checkUserApproval(data.session.user);
    } else {
      showLogin();
    }
  } catch (error) {
    console.error('Session error:', error);
    showLogin('Session mirkaneessuu hin dandeenye. Irra deebi’i.');
  }

  // Handle logout only. Never show app directly on SIGNED_IN.
  supabaseClient.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT') {
      currentProfile = null;
      authReady = false;
      showLogin();
    }
  });
}

/* INITIALIZE APP */

if ($('#year')) {
  $('#year').textContent = new Date().getFullYear();
}

if ($('#attendanceDate')) {
  $('#attendanceDate').value = today();
}

if ($('#feeDate')) {
  $('#feeDate').value = today();
}

fillGrades();
applyLang();
showLogin();
initializeAuthentication();
