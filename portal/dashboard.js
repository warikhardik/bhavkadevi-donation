
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

// ======================================
// FIREBASE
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

const BACKEND_URL =
  "https://script.google.com/macros/s/AKfycbwp-Z01PRLhYjuiEpd6BJU7oPb2Dvq8mtl73SroAi8fU-89WYRPc7XrEb3ij2GmhH8/exec";

// ======================================
// ELEMENTS
// ======================================

const $ = id => document.getElementById(id);

const appShell = $("appShell");
const sidebar = $("sidebar");
const sidebarOverlay = $("sidebarOverlay");
const menuButton = $("menuButton");
const sidebarClose = $("sidebarClose");
const toast = $("toast");
const adminName = $("adminName");
const logoutButton = $("logoutButton");
const breadcrumb = $("breadcrumbCurrent");

const requiredElements = [
  appShell,
  sidebar,
  sidebarOverlay,
  menuButton,
  sidebarClose,
  toast,
  adminName,
  logoutButton,
  breadcrumb
];

if (requiredElements.some(element => !element)) {
  throw new Error("Dashboard HTML is missing required elements.");
}

// ======================================
// ROLE CONFIGURATION
// ======================================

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

const superAdminSections = [
  "overview",
  "members",
  "contributions",
  "payments",
  "reports",
  "announcements",
  "activity",
  "settings"
];

const treasurerSections = [
  "overview",
  "contributions",
  "payments",
  "reports"
];

let currentMember = null;
let allowedSections = [];
let toastTimer;
let authenticationInProgress = false;
let logoutInProgress = false;

// ======================================
// TOAST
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

// ======================================
// ROLE-BASED NAVIGATION
// ======================================

function applyRolePermissions(member) {
  const isSuperAdmin = member.isSuperAdmin === true;

  allowedSections = isSuperAdmin
    ? superAdminSections
    : treasurerSections;

  // Hide unauthorized navigation items.
  document.querySelectorAll(".nav-link[data-section]")
    .forEach(button => {
      const section = button.dataset.section;
      button.hidden = !allowedSections.includes(section);
    });

  // Hide unauthorized page sections.
  document.querySelectorAll(".page-section")
    .forEach(section => {
      const sectionName = section.id.replace("section-", "");
      section.hidden = !allowedSections.includes(sectionName);
    });

  // Hide unauthorized quick actions.
  document.querySelectorAll("[data-go]")
    .forEach(button => {
      button.hidden = !allowedSections.includes(button.dataset.go);
    });

  // Treasurer must not see member-management controls.
  const addMemberButton = $("addMemberButton");
  if (addMemberButton) {
    addMemberButton.hidden = !isSuperAdmin;
  }

  const announcementButton = $("newAnnouncementButton");
  if (announcementButton) {
    announcementButton.hidden = !isSuperAdmin;
  }

  // Update profile labels.
  adminName.textContent = member.name ||
    (isSuperAdmin ? "Super Admin" : "Treasurer");

  const profileRole = document.querySelector(".admin-copy span");

  if (profileRole) {
    profileRole.textContent = isSuperAdmin
      ? "Super Admin"
      : "Treasurer";
  }

  const eyebrow = document.querySelector(
    "#section-overview .welcome-row .eyebrow"
  );

  if (eyebrow) {
    eyebrow.textContent = isSuperAdmin
      ? "SUPER ADMINISTRATION"
      : "TREASURER DASHBOARD";
  }

  // Treasurer gets the financial dashboard as the landing page.
  setSection("overview");
}

// ======================================
// NAVIGATION
// ======================================

function setSection(sectionName) {
  if (!allowedSections.includes(sectionName)) {
    showToast("You do not have permission to access this section.");
    return;
  }

  document.querySelectorAll(".page-section").forEach(section => {
    section.classList.toggle(
      "active",
      section.id === `section-${sectionName}`
    );
  });

  document.querySelectorAll(".nav-link[data-section]")
    .forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.section === sectionName
      );
    });

  breadcrumb.textContent = sectionTitles[sectionName];

  closeMobileSidebar();

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

document.querySelectorAll(".nav-link[data-section]")
  .forEach(button => {
    button.addEventListener("click", () => {
      setSection(button.dataset.section);
    });
  });

document.querySelectorAll("[data-go]")
  .forEach(button => {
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
  const dateElement = $("todayDate");

  if (!dateElement) return;

  dateElement.textContent = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date());
}

updateDate();

// ======================================
// BACKEND REQUEST
// ======================================

async function backendRequest(payload) {
  const response = await fetch(BACKEND_URL, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    body: JSON.stringify(payload)
  });

  const result = await response.json();

  if (!response.ok || result.success !== true) {
    throw new Error(
      result.message || "Backend request failed."
    );
  }

  return result.data;
}

// ======================================
// SERVER-SIDE ROLE VERIFICATION
// ======================================

async function verifyPortalSession(user) {
  if (!user) {
    throw new Error("No authenticated user found.");
  }

  await user.reload();

  if (!user.emailVerified) {
    throw new Error("Please verify your email first.");
  }

  const idToken = await user.getIdToken(true);

  const member = await backendRequest({
    action: "verifyPaymentVerifierSession",
    idToken
  });

  if (!member || !Array.isArray(member.roles)) {
    throw new Error("Invalid member authorization response.");
  }

  const isSuperAdmin =
    member.isSuperAdmin === true &&
    member.roles.includes("Super Admin");

  const isTreasurer =
    member.roles.includes("Treasurer");

  if (!isSuperAdmin && !isTreasurer) {
    throw new Error("Dashboard access denied.");
  }

  return {
    ...member,
    isSuperAdmin,
    isTreasurer
  };
}


// ======================================
// AUTHENTICATION
// ======================================

onAuthStateChanged(auth, async user => {
  if (authenticationInProgress || logoutInProgress) return;

  authenticationInProgress = true;

  try {
    // No signed-in user: return to committee login.
    if (!user) {
      window.location.replace("../committee-login.html");
      return;
    }

    showToast("Verifying committee access...");

    // Verify the account and role with the Apps Script backend.
    const member = await verifyPortalSession(user);

    // Keep the verified member in memory.
    currentMember = member;

    // Apply the correct dashboard permissions.
    applyRolePermissions(member);

    showToast(
      member.isSuperAdmin
        ? "Super Admin authentication successful."
        : "Treasurer authentication successful."
    );

  } catch (error) {
    console.error("PORTAL SESSION ERROR:", error);

    showToast(
      error.message || "Unable to verify committee access."
    );

    // Sign out only when authentication or authorization fails.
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

logoutButton.addEventListener("click", async (event) => {
  event.preventDefault();
  event.stopPropagation();

  if (logoutInProgress) return;

  logoutInProgress = true;
  logoutButton.disabled = true;

  showToast("Signing out...");

  try {
    await signOut(auth);

    // Redirect after Firebase confirms sign-out.
    window.location.assign("../committee-login.html");

  } catch (error) {
    console.error("Logout failed:", error);

    logoutInProgress = false;
    logoutButton.disabled = false;

    showToast("Unable to sign out. Please try again.");
  }
});


// ======================================
// SUPER ADMIN PREVIEW ACTIONS
// ======================================

const addMemberButton = $("addMemberButton");

if (addMemberButton) {
  addMemberButton.addEventListener("click", () => {
    if (!currentMember?.isSuperAdmin) return;

    showToast(
      "Member creation is awaiting backend integration."
    );
  });
}

const newAnnouncementButton = $("newAnnouncementButton");

if (newAnnouncementButton) {
  newAnnouncementButton.addEventListener("click", () => {
    if (!currentMember?.isSuperAdmin) return;

    showToast(
      "Announcements service is not connected yet."
    );
  });
}

// ======================================
// MEMBER SEARCH PREVIEW
// ======================================

const memberSearch = $("memberSearch");

if (memberSearch) {
  memberSearch.addEventListener("input", event => {
    if (!currentMember?.isSuperAdmin) return;

    if (event.target.value.trim()) {
      showToast(
        "Member search is awaiting member-service integration."
      );
    }
  });
}

const memberStatusFilter = $("memberStatusFilter");

if (memberStatusFilter) {
  memberStatusFilter.addEventListener("change", () => {
    if (!currentMember?.isSuperAdmin) return;

    showToast(
      "Status filtering is awaiting member-service integration."
    );
  });
}

// ======================================
// DISABLED BUTTON PROTECTION
// ======================================

document.querySelectorAll("button:disabled")
  .forEach(button => {
    button.addEventListener("click", event => {
      event.preventDefault();
    });
  });
