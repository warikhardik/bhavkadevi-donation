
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
// FIRESTORE MEMBER PROFILE
// ==========================================

async function loadMemberProfile(user) {
  if (!user.emailVerified) {
    throw new Error("Please verify your email address first.");
  }

  const memberRef = doc(db, "members", user.uid);
  const memberSnapshot = await getDoc(memberRef);

  if (!memberSnapshot.exists()) {
    throw new Error(
      "No committee member profile is linked to this account."
    );
  }

  const member = memberSnapshot.data();

  if (String(member.status || "").toLowerCase() !== "active") {
    throw new Error("Your committee account is not active.");
  }

  const profileEmail = String(member.email || "").trim().toLowerCase();
  const accountEmail = String(user.email || "").trim().toLowerCase();

  if (!profileEmail || profileEmail !== accountEmail) {
    throw new Error("Your login email does not match your member profile.");
  }

  if (!Array.isArray(member.roles) || member.roles.length === 0) {
    throw new Error("No dashboard roles have been assigned.");
  }

  if (member.isSuperAdmin === true &&
      !hasRole(member.roles, "Super Admin")) {
    throw new Error("Invalid Super Admin role configuration.");
  }

  return {
    name: member.name || "Committee Member",
    memberId: member.memberId || "",
    roles: member.roles,
    isSuperAdmin: member.isSuperAdmin === true
  };
}

// ==========================================
// DASHBOARD ROUTING
// ==========================================

function routeMember(member) {
  loginForm.hidden = true;
  forgotPasswordButton.hidden = true;
  roleSelection.hidden = true;
  logoutButton.hidden = true;

  // Existing Super Admin dashboard
  if (member.isSuperAdmin) {
    window.location.replace("./portal/dashboard.html");
    return;
  }

  const roles = member.roles;
  const dashboards = [];

  // Treasurer uses the existing portal dashboard for now.
  if (hasRole(roles, "Treasurer")) {
    dashboards.push({
      label: "Treasurer Dashboard",
      url: "./portal/treasurer/dashboard.html"
    });
  }

  if (hasRole(roles, "Member", "General Committee Member",
      "Public Relations Officer")) {
    dashboards.push({
      label: "Member Dashboard",
      url: "./member-dashboard.html"
    });
  }

  if (hasRole(roles, "Auditor", "Auditor / Read-only Member")) {
    dashboards.push({
      label: "Auditor Dashboard",
      url: "./auditor-dashboard.html"
    });
  }

  if (dashboards.length === 0) {
    throw new Error("No dashboard is configured for your assigned roles.");
  }

  if (dashboards.length === 1) {
    window.location.replace(dashboards[0].url);
    return;
  }

  roleButtons.replaceChildren();

  dashboards.forEach(item => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "role-button";
    button.textContent = item.label;

    button.addEventListener("click", () => {
      window.location.href = item.url;
    });

    roleButtons.appendChild(button);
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
      auth, email, password
    );

    const member = await loadMemberProfile(credential.user);

    routeMember(member);

  } catch (error) {
    console.error("Committee Login Error:", error);

    await signOut(auth).catch(() => {});

    loginForm.hidden = false;
    forgotPasswordButton.hidden = false;

    showMessage(
      error.code === "auth/invalid-credential"
        ? "Incorrect email or password."
        : error.message || "Unable to sign in.",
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
    showMessage("Enter your registered email address first.", "error");
    emailInput.focus();
    return;
  }

  try {
    await sendPasswordResetEmail(auth, email);

    showMessage(
      "If an account exists, a password reset email will be sent.",
      "success"
    );

  } catch (error) {
    console.error(error);
    showMessage("Unable to process password reset.", "error");
  }
});

// ==========================================
// LOGOUT
// ==========================================

logoutButton.addEventListener("click", async () => {
  try {
    await signOut(auth);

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
