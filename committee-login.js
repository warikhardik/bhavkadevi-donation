
import { initializeApp } from
  "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

import {
  getAuth,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut
} from
  "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import {
  getFirestore,
  doc,
  getDoc
} from
  "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

// ==========================================
// FIREBASE CONFIGURATION
// ==========================================

const firebaseConfig = {
  apiKey: "AIzaSyAcXSxClYgRLycyrnI-swlPQ1t1yIdFUzY",
  authDomain: "bhavkadevi-committee-portal.firebaseapp.com",
  projectId: "bhavkadevi-committee-portal",
  storageBucket: "bhavkadevi-committee-portal.firebasestorage.app",
  messagingSenderId: "220016694565",
  appId: "1:220016694565:web:ea3b30fbc850265eef76cc"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// ==========================================
// PAGE ELEMENTS
// ==========================================

const loginForm = document.getElementById("loginForm");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const loginButton = document.getElementById("loginButton");
const forgotPasswordButton = document.getElementById("forgotPassword");
const loginMessage = document.getElementById("loginMessage");
const roleSelection = document.getElementById("roleSelection");
const roleButtons = document.getElementById("roleButtons");
const logoutButton = document.getElementById("logoutButton");

let authenticatedMember = null;

// ==========================================
// MESSAGE HELPER
// ==========================================

function showMessage(message, type = "info") {
  loginMessage.textContent = message;

  const colors = {
    success: "#16803c",
    error: "#c0392b",
    info: "#9a6b20"
  };

  loginMessage.style.color = colors[type] || colors.info;
}

// ==========================================
// ROLE HELPERS
// ==========================================

function normalizeRole(role) {
  return String(role || "").trim().toLowerCase();
}

function hasRole(roles, ...acceptedRoles) {
  const normalized = roles.map(normalizeRole);
  return acceptedRoles.some(role =>
    normalized.includes(normalizeRole(role))
  );
}

// ==========================================
// CHECK FIRESTORE MEMBER PROFILE
// ==========================================

async function loadMemberProfile(user) {
  if (!user.emailVerified) {
    throw new Error(
      "Please verify your email address before accessing the portal."
    );
  }

  // The member document ID must be the Firebase Authentication UID.
  const memberRef = doc(db, "members", user.uid);
  const memberSnapshot = await getDoc(memberRef);

  if (!memberSnapshot.exists()) {
    throw new Error(
      "No committee member profile is linked to this account. Please contact the Super Admin."
    );
  }

  const member = memberSnapshot.data();

  if (String(member.status || "").toLowerCase() !== "active") {
    throw new Error(
      "Your committee account is not active. Please contact the Super Admin."
    );
  }

  const profileEmail = String(member.email || "")
    .trim()
    .toLowerCase();

  const accountEmail = String(user.email || "")
    .trim()
    .toLowerCase();

  if (!profileEmail || profileEmail !== accountEmail) {
    throw new Error(
      "Your login email does not match your registered member profile."
    );
  }

  if (!Array.isArray(member.roles)) {
    throw new Error(
      "No roles have been assigned to this account."
    );
  }

  const roles = member.roles;

  if (member.isSuperAdmin === true) {
    if (!hasRole(roles, "Super Admin")) {
      throw new Error(
        "The Super Admin profile has an invalid role configuration."
      );
    }
  }

  if (roles.length === 0) {
    throw new Error(
      "No dashboard access has been assigned to your account."
    );
  }

  return {
    name: member.name || "Committee Member",
    memberId: member.memberId || "",
    roles: roles,
    isSuperAdmin: member.isSuperAdmin === true
  };
}

// ==========================================
// ROLE-BASED DASHBOARD ROUTING
// ==========================================

function createRoleButton(label, destination) {
  const button = document.createElement("button");

  button.type = "button";
  button.className = "role-button";
  button.textContent = label;

  button.addEventListener("click", () => {
    window.location.href = destination;
  });

  roleButtons.appendChild(button);
}

function routeMember(member) {
  const roles = member.roles;

  loginForm.hidden = true;
  forgotPasswordButton.hidden = true;
  roleSelection.hidden = true;
  logoutButton.hidden = true;

  if (member.isSuperAdmin) {
    window.location.replace("./portal/dashboard.html");
    return;
  }

  const isTreasurer = hasRole(roles, "Treasurer");

  const isMember = hasRole(
    roles,
    "Member",
    "General Committee Member"
  );

  const isPRO = hasRole(
    roles,
    "Public Relations Officer"
  );

  const isAuditor = hasRole(
    roles,
    "Auditor",
    "Auditor / Read-only Member"
  );

  const availableDashboards = [];

  if (isMember || isPRO) {
    availableDashboards.push({
      label: "Member Dashboard",
      url: "./member-dashboard.html"
    });
  }

  if (isTreasurer) {
    availableDashboards.push({
      label: "Treasurer Dashboard",
      url: "./treasurer-dashboard.html"
    });
  }

  if (isAuditor) {
    availableDashboards.push({
      label: "Auditor Dashboard",
      url: "./auditor-dashboard.html"
    });
  }

  if (availableDashboards.length === 0) {
    throw new Error(
      "Your assigned roles do not have a configured dashboard."
    );
  }

  if (availableDashboards.length === 1) {
    window.location.replace(availableDashboards[0].url);
    return;
  }

  roleButtons.replaceChildren();

  availableDashboards.forEach(item => {
    createRoleButton(item.label, item.url);
  });

  roleSelection.hidden = false;
  logoutButton.hidden = false;

  showMessage(
    "Welcome, " + member.name + ". Select your dashboard.",
    "success"
  );
}

// ==========================================
// LOGIN
// ==========================================

loginForm.addEventListener("submit", async event => {
  event.preventDefault();

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!email || !password) {
    showMessage("Enter your email and password.", "error");
    return;
  }

  loginButton.disabled = true;
  loginButton.textContent = "Signing in...";
  roleSelection.hidden = true;

  try {
    const credential = await signInWithEmailAndPassword(
      auth,
      email,
      password
    );

    const user = credential.user;
    const member = await loadMemberProfile(user);

    authenticatedMember = member;
    routeMember(member);

  } catch (error) {
    console.error("Committee Login Error:", error);

    await signOut(auth).catch(() => {});

    authenticatedMember = null;
    loginForm.hidden = false;
    forgotPasswordButton.hidden = false;

    showMessage(
      error.code === "auth/invalid-credential"
        ? "Incorrect email or password."
        : error.message || "Unable to sign in. Please try again.",
      "error"
    );

  } finally {
    loginButton.disabled = false;
    loginButton.textContent = "Sign In";
  }
});

// ==========================================
// FORGOT PASSWORD
// ==========================================

forgotPasswordButton.addEventListener("click", async () => {
  const email = emailInput.value.trim();

  if (!email) {
    showMessage(
      "Enter your registered email address first.",
      "error"
    );
    emailInput.focus();
    return;
  }

  try {
    await sendPasswordResetEmail(auth, email);

    showMessage(
      "If an account exists for this email, a password reset email will be sent.",
      "success"
    );

  } catch (error) {
    console.error("Password Reset Error:", error);

    showMessage(
      "Unable to process the password reset request. Please try again later.",
      "error"
    );
  }
});

// ==========================================
// LOGOUT
// ==========================================

logoutButton.addEventListener("click", async () => {
  try {
    await signOut(auth);

    authenticatedMember = null;
    roleSelection.hidden = true;
    logoutButton.hidden = true;
    loginForm.hidden = false;
    forgotPasswordButton.hidden = false;
    loginForm.reset();

    showMessage("You have signed out.", "success");

  } catch (error) {
    showMessage("Unable to sign out. Please try again.", "error");
  }
});
