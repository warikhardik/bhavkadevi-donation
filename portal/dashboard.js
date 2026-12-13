
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

// ======================================
// FIREBASE CONFIGURATION
// ======================================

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

// ======================================
// APPS SCRIPT BACKEND
// ======================================

const BACKEND_URL =
  "https://script.google.com/macros/s/AKfycbwp-Z01PRLhYjuiEpd6BJU7oPb2Dvq8mtl73SroAi8fU-89WYRPc7XrEb3ij2GmhH8/exec";

// ======================================
// PAGE ELEMENTS
// ======================================

const appShell = document.getElementById("appShell");
const sidebar = document.getElementById("sidebar");
const sidebarOverlay = document.getElementById("sidebarOverlay");
const menuButton = document.getElementById("menuButton");
const sidebarClose = document.getElementById("sidebarClose");
const toast = document.getElementById("toast");
const adminName = document.getElementById("adminName");
const logoutButton = document.getElementById("logoutButton");

const sectionTitles = {
  overview: "Dashboard",
  members: "Members",
  contributions: "Contributions",
  payments: "Payment Verification",
  reports: "Financial Reports",
  announcements: "Announcements",
  activity: "Activity Logs",
  settings: "Settings"
};

const requiredElements = [
  appShell,
  sidebar,
  sidebarOverlay,
  menuButton,
  sidebarClose,
  toast,
  adminName,
  logoutButton
];

if (requiredElements.some(element => !element)) {
  throw new Error("Dashboard HTML is missing required elements.");
}

let toastTimer;
let authenticationInProgress = false;
let logoutInProgress = false;

// ======================================
// TOAST MESSAGE
// ======================================

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 3200);
}

// ======================================
// DASHBOARD NAVIGATION
// ======================================

function setSection(sectionName) {
  if (!sectionTitles[sectionName]) return;

  document.querySelectorAll(".page-section").forEach(section => {
    section.classList.toggle(
      "active",
      section.id === `section-${sectionName}`
    );
  });

  document.querySelectorAll(".nav-link[data-section]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.section === sectionName
    );
  });

  document.getElementById("breadcrumbCurrent").textContent =
    sectionTitles[sectionName];

  closeMobileSidebar();

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

// ======================================
// SIDEBAR
// ======================================

function closeMobileSidebar() {
  sidebar.classList.remove("mobile-open");
  sidebarOverlay.classList.remove("show");
}

function openMobileSidebar() {
  sidebar.classList.add("mobile-open");
  sidebarOverlay.classList.add("show");
}

function toggleDesktopSidebar() {
  appShell.classList.toggle("sidebar-collapsed");
}

document.querySelectorAll(".nav-link[data-section]").forEach(button => {
  button.addEventListener("click", () => {
    setSection(button.dataset.section);
  });
});

document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => {
    setSection(button.dataset.go);
  });
});

menuButton.addEventListener("click", () => {
  if (window.innerWidth <= 760) {
    openMobileSidebar();
  } else {
    toggleDesktopSidebar();
  }
});

sidebarClose.addEventListener("click", closeMobileSidebar);
sidebarOverlay.addEventListener("click", closeMobileSidebar);

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeMobileSidebar();
  }
});

// ======================================
// DATE
// ======================================

function updateDate() {
  const dateElement = document.getElementById("todayDate");

  if (!dateElement) return;

  dateElement.textContent = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date());
}

updateDate();

// ======================================
// SERVER-SIDE SUPER ADMIN VERIFICATION
// ======================================

async function verifySuperAdminSession(user) {
  if (!user) {
    throw new Error("No authenticated user found.");
  }

  await user.reload();

  if (!user.emailVerified) {
    throw new Error("Please verify your email first.");
  }

  const idToken = await user.getIdToken(true);

  const requestData = {
    action: "verifySuperAdminSession",
    idToken: idToken
  };

  const response = await fetch(BACKEND_URL, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    body: JSON.stringify(requestData)
  });

  const result = await response.json();

  if (!response.ok || result.success !== true) {
    throw new Error(
      result.message || "Super Admin authorization failed."
    );
  }

  const member = result.data;

  if (
    !member ||
    member.isSuperAdmin !== true ||
    !Array.isArray(member.roles) ||
    !member.roles.includes("Super Admin")
  ) {
    throw new Error("Super Admin authorization failed.");
  }

  return member;
}

// ======================================
// AUTHENTICATION SESSION
// ======================================

onAuthStateChanged(auth, async user => {
  if (authenticationInProgress || logoutInProgress) return;

  authenticationInProgress = true;

  if (!user) {
    window.location.replace("../committee-login.html");
    return;
  }

  try {
    showToast("Verifying administrator access...");

    const member = await verifySuperAdminSession(user);

    adminName.textContent = member.name || "Super Admin";

    showToast("Super Admin authentication successful.");

  } catch (error) {
    console.error("Dashboard authentication failed:", error);

    try {
      await signOut(auth);
    } catch (signOutError) {
      console.error("Sign-out error:", signOutError);
    }

    window.location.replace("../committee-login.html");

  } finally {
    authenticationInProgress = false;
  }
});

// ======================================
// LOGOUT
// ======================================

logoutButton.addEventListener("click", async () => {
  if (logoutInProgress) return;

  logoutInProgress = true;
  logoutButton.disabled = true;

  try {
    await signOut(auth);

    window.location.replace("../committee-login.html");

  } catch (error) {
    console.error("Logout failed:", error);

    logoutInProgress = false;
    logoutButton.disabled = false;

    showToast("Unable to sign out. Please try again.");
  }
});

// ======================================
// PREVIEW ACTIONS
// These remain inactive until their
// secure backend services are connected.
// ======================================

document.getElementById("addMemberButton").addEventListener("click", () => {
  showToast("Member creation will be enabled after secure backend integration.");
});

document.getElementById("newAnnouncementButton").addEventListener("click", () => {
  showToast("Announcements will be enabled after the announcements service is connected.");
});

// ======================================
// MEMBER SEARCH PREVIEW
// ======================================

document.getElementById("memberSearch").addEventListener("input", event => {
  const query = event.target.value.trim();

  if (query) {
    showToast("Member search will work after member records are connected.");
  }
});

document.getElementById("memberStatusFilter").addEventListener("change", () => {
  showToast("Status filtering will be enabled when member records are connected.");
});

// ======================================
// DISABLED BUTTON PROTECTION
// ======================================

document.querySelectorAll("button:disabled").forEach(button => {
  button.addEventListener("click", event => {
    event.preventDefault();
  });
});
