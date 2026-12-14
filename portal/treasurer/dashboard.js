
import { initializeApp } from
  "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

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

const BACKEND_URL =
  "https://script.google.com/macros/s/AKfycbwp-Z01PRLhYjuiEpd6BJU7oPb2Dvq8mtl73SroAi8fU-89WYRPc7XrEb3ij2GmhH8/exec";

const LOGIN_URL = "../../committee-login.html";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

// ======================================
// APPLICATION STATE
// ======================================

let currentUser = null;
let pendingPayments = [];
let busy = false;
let logoutInProgress = false;
let authenticationInProgress = false;

const $ = id => document.getElementById(id);

// ======================================
// MESSAGE
// ======================================

function showMessage(message, error = false) {
  const el = $("message");

  if (!el) {
    console[error ? "error" : "log"](message);
    return;
  }

  el.textContent = message;
  el.classList.add("show");
  el.style.color = error ? "#9b3434" : "#286a45";

  clearTimeout(showMessage.timer);

  showMessage.timer = setTimeout(() => {
    el.classList.remove("show");
  }, 4500);
}

// ======================================
// DATE
// ======================================

function setCurrentDate() {
  const dateElement = $("todayDate");

  if (dateElement) {
    dateElement.textContent = new Date().toLocaleDateString(
      "en-IN",
      {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric"
      }
    );
  }
}

// ======================================
// MONEY FORMAT
// ======================================

function money(value) {
  return Number(value || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  });
}

// ======================================
// BACKEND REQUEST
// ======================================

async function backendRequest(action, extra = {}) {
  if (!currentUser) {
    throw new Error("Please sign in again.");
  }

  const idToken = await currentUser.getIdToken(true);

  const response = await fetch(BACKEND_URL, {
    method: "POST",

    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },

    body: JSON.stringify({
      action,
      idToken,
      ...extra
    })
  });

  if (!response.ok) {
    throw new Error("Server request failed. Please retry.");
  }

  const result = await response.json();

  if (!result.success) {
    throw new Error(result.message || "Request failed.");
  }

  return result.data;
}

// ======================================
// TREASURER SESSION VERIFICATION
// ======================================

async function verifyTreasurer(user) {
  const result = await backendRequest(
    "verifyPaymentVerifierSession"
  );

  const roles = (result.roles || []).map(role =>
    String(role || "").trim().toLowerCase()
  );

  if (
    result.isSuperAdmin !== true &&
    !roles.includes("treasurer")
  ) {
    throw new Error("Treasurer access is not authorized.");
  }

  const name = result.name || "Treasurer";
  const email = result.email || user.email || "";

  if ($("userName")) {
    $("userName").textContent = name;
  }

  if ($("userEmail")) {
    $("userEmail").textContent = email;
  }

  if ($("topUserName")) {
    $("topUserName").textContent = name;
  }

  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join("") || "TR";

  if ($("topAvatar")) {
    $("topAvatar").textContent = initials;
  }

  if ($("sidebarAvatar")) {
    $("sidebarAvatar").textContent = initials;
  }

  return result;
}

// ======================================
// NAVIGATION
// ======================================

function showSection(sectionId) {
  document.querySelectorAll(".page-section").forEach(section => {
    section.classList.toggle(
      "active",
      section.id === `section-${sectionId}`
    );
  });

  document.querySelectorAll(".nav-link[data-section]").forEach(link => {
    link.classList.toggle(
      "active",
      link.dataset.section === sectionId
    );
  });

  const titles = {
    overview: "Dashboard",
    contributions: "Contributions",
    payments: "Payment Verification",
    reports: "Financial Reports"
  };

  if ($("breadcrumbCurrent")) {
    $("breadcrumbCurrent").textContent =
      titles[sectionId] || "Dashboard";
  }

  closeMobileSidebar();
}

document.querySelectorAll(".nav-link[data-section]").forEach(link => {
  link.addEventListener("click", event => {
    event.preventDefault();
    showSection(link.dataset.section);
  });
});

document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => {
    showSection(button.dataset.go);
  });
});

// ======================================
// MOBILE SIDEBAR
// ======================================

const sidebar = $("sidebar");
const menuButton = $("menuButton");
const sidebarClose = $("sidebarClose");
const sidebarOverlay = $("sidebarOverlay");

function openMobileSidebar() {
  sidebar?.classList.add("mobile-open");
  sidebarOverlay?.classList.add("active");
}

function closeMobileSidebar() {
  sidebar?.classList.remove("mobile-open");
  sidebarOverlay?.classList.remove("active");
}

menuButton?.addEventListener("click", openMobileSidebar);
sidebarClose?.addEventListener("click", closeMobileSidebar);
sidebarOverlay?.addEventListener("click", closeMobileSidebar);

// ======================================
// PAYMENT FILTERS
// ======================================

function getFilteredPayments() {
  const search = String($("paymentSearch")?.value || "")
    .trim()
    .toLowerCase();

  const category = String($("categoryFilter")?.value || "all");

  return pendingPayments.filter(payment => {
    const searchableText = [
      payment["Reference ID"],
      payment["Member Name"],
      payment["Member ID"],
      payment["Contribution Year"],
      payment["Category"],
      payment["Amount"],
      payment["Payment Date"]
    ].join(" ").toLowerCase();

    const matchesSearch =
      !search || searchableText.includes(search);

    const matchesCategory =
      category === "all" ||
      String(payment["Category"] || "") === category;

    return matchesSearch && matchesCategory;
  });
}

function populateCategoryFilter() {
  const select = $("categoryFilter");

  if (!select) return;

  const currentValue = select.value || "all";

  const categories = [
    ...new Set(
      pendingPayments
        .map(item => String(item["Category"] || "").trim())
        .filter(Boolean)
    )
  ].sort();

  select.innerHTML = "";

  const allOption = document.createElement("option");
  allOption.value = "all";
  allOption.textContent = "All categories";
  select.appendChild(allOption);

  categories.forEach(category => {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = category;
    select.appendChild(option);
  });

  select.value = categories.includes(currentValue)
    ? currentValue
    : "all";
}

// ======================================
// PAYMENT TABLE ROW
// ======================================

function createPaymentRow(payment, includeActions = true) {
  const tr = document.createElement("tr");

  const cells = [
    payment["Reference ID"],
    payment["Member Name"],
    payment["Contribution Year"],
    payment["Category"],
    money(payment["Amount"]),
    payment["Payment Date"]
  ];

  cells.forEach(value => {
    const td = document.createElement("td");
    td.textContent = value == null ? "" : String(value);
    tr.appendChild(td);
  });

  if (!includeActions) {
    return tr;
  }

  // PROOF LINK
  const proofCell = document.createElement("td");
  const proofUrl = String(payment["Proof Link"] || "").trim();

  if (proofUrl) {
    const proofLink = document.createElement("a");

    proofLink.href = proofUrl;
    proofLink.target = "_blank";
    proofLink.rel = "noopener noreferrer";
    proofLink.textContent = "View Proof";

    proofCell.appendChild(proofLink);
  } else {
    proofCell.textContent = "Not provided";
  }

  tr.appendChild(proofCell);

  // ACTION BUTTONS
  const actionsCell = document.createElement("td");
  const actionWrap = document.createElement("div");

  actionWrap.className = "action-buttons";

  const referenceId = String(payment["Reference ID"] || "");

  const approve = document.createElement("button");

  approve.type = "button";
  approve.className = "btn btn-approve";
  approve.textContent = "Approve";

  approve.addEventListener("click", () => {
    approvePayment(referenceId);
  });

  const reject = document.createElement("button");

  reject.type = "button";
  reject.className = "btn btn-reject";
  reject.textContent = "Reject";

  reject.addEventListener("click", () => {
    rejectPayment(referenceId);
  });

  actionWrap.append(approve, reject);
  actionsCell.appendChild(actionWrap);
  tr.appendChild(actionsCell);

  return tr;
}

// ======================================
// RENDER PAYMENT TABLE
// ======================================

function renderPayments() {
  const tbody = $("paymentsTable");

  if (!tbody) return;

  const filteredPayments = getFilteredPayments();

  tbody.innerHTML = "";

  if (!filteredPayments.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");

    cell.colSpan = 8;
    cell.className = "empty-cell";

    cell.textContent = pendingPayments.length
      ? "No payments match your search or category filter."
      : "No pending payments found.";

    row.appendChild(cell);
    tbody.appendChild(row);

  } else {
    filteredPayments.forEach(payment => {
      tbody.appendChild(createPaymentRow(payment, true));
    });
  }

  if ($("tableRecordCount")) {
    $("tableRecordCount").textContent =
      `${filteredPayments.length} of ${pendingPayments.length} records`;
  }
}

// ======================================
// RECENT PAYMENTS
// ======================================

function renderRecentPayments() {
  const tbody = $("recentPaymentsTable");

  if (!tbody) return;

  tbody.innerHTML = "";

  if (!pendingPayments.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");

    cell.colSpan = 5;
    cell.className = "empty-cell";
    cell.textContent = "No pending payments found.";

    row.appendChild(cell);
    tbody.appendChild(row);
    return;
  }

  pendingPayments.slice(0, 5).forEach(payment => {
    const row = document.createElement("tr");

    const values = [
      payment["Reference ID"],
      payment["Member Name"],
      payment["Contribution Year"],
      money(payment["Amount"]),
      payment["Payment Date"]
    ];

    values.forEach(value => {
      const cell = document.createElement("td");
      cell.textContent = value == null ? "" : String(value);
      row.appendChild(cell);
    });

    tbody.appendChild(row);
  });
}

// ======================================
// SUMMARY CARDS
// ======================================

function updateSummary() {
  const count = pendingPayments.length;

  const amount = pendingPayments.reduce((total, item) => {
    return total + (Number(item["Amount"]) || 0);
  }, 0);

  const formattedAmount = money(amount);

  const values = {
    pendingCount: count,
    pendingAmount: formattedAmount,
    reviewCount: count,
    reportCount: count,
    reportAmount: formattedAmount,
    pendingNavCount: count,
    overviewPendingAmount: formattedAmount,
    overviewPendingCount: count,
    contributionPendingCount: count,
    contributionPendingAmount: formattedAmount,
    paymentPageCount: count,
    paymentPageAmount: formattedAmount,
    queueStatus: count ? "Pending" : "Clear"
  };

  Object.entries(values).forEach(([id, value]) => {
    const element = $(id);

    if (element) {
      element.textContent = value;
    }
  });
}

// ======================================
// LOAD PENDING PAYMENTS
// ======================================

async function loadPendingPayments() {
  const tbody = $("paymentsTable");

  if (tbody) {
    tbody.innerHTML =
      '<tr><td colspan="8" class="empty-cell">Loading payments...</td></tr>';
  }

  try {
    const result = await backendRequest("getPendingPayments");

    pendingPayments = Array.isArray(result) ? result : [];

    populateCategoryFilter();
    renderPayments();
    renderRecentPayments();
    updateSummary();

  } catch (error) {
    console.error("Payment loading error:", error);

    if (tbody) {
      tbody.innerHTML =
        '<tr><td colspan="8" class="empty-cell">Unable to load payments.</td></tr>';
    }

    showMessage(error.message, true);
  }
}

// ======================================
// APPROVE PAYMENT
// ======================================

async function approvePayment(referenceId) {
  if (busy || !referenceId) return;

  const confirmed = confirm(
    "Confirm approval? This will update the financial ledger and generate the official receipt."
  );

  if (!confirmed) return;

  busy = true;

  try {
    const result = await backendRequest(
      "approveMemberPayment",
      { referenceId }
    );

    showMessage(
      `Payment approved. Receipt: ${result?.receiptNumber || "Generated"}`
    );

    await loadPendingPayments();

  } catch (error) {
    console.error("Payment approval error:", error);
    showMessage(error.message, true);

  } finally {
    busy = false;
  }
}

// ======================================
// REJECT PAYMENT
// ======================================

async function rejectPayment(referenceId) {
  if (busy || !referenceId) return;

  const reason = prompt("Enter the reason for rejection:");

  if (reason === null) return;

  if (!reason.trim()) {
    showMessage("A rejection reason is required.", true);
    return;
  }

  const confirmed = confirm(
    "Are you sure you want to reject this payment submission?"
  );

  if (!confirmed) return;

  busy = true;

  try {
    await backendRequest("rejectMemberPayment", {
      referenceId,
      reason: reason.trim()
    });

    showMessage("Payment submission rejected.");

    await loadPendingPayments();

  } catch (error) {
    console.error("Payment rejection error:", error);
    showMessage(error.message, true);

  } finally {
    busy = false;
  }
}

// ======================================
// CSV EXPORT
// ======================================

function exportPendingCSV() {
  if (!pendingPayments.length) {
    showMessage("There are no pending payments to export.", true);
    return;
  }

  const headers = [
    "Reference ID",
    "Member Name",
    "Member ID",
    "Contribution Year",
    "Category",
    "Amount",
    "Payment Date",
    "Payment Mode",
    "Payment Status"
  ];

  const rows = pendingPayments.map(item =>
    headers.map(header => {
      const value = String(item[header] ?? "");
      return '"' + value.replace(/"/g, '""') + '"';
    }).join(",")
  );

  const csv = [
    headers.join(","),
    ...rows
  ].join("\r\n");

  const blob = new Blob(["\uFEFF" + csv], {
    type: "text/csv;charset=utf-8;"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "Bhavkadevi_Treasurer_Pending_Payments.csv";

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);

  showMessage("Pending payment CSV exported.");
}

// ======================================
// BUTTON EVENTS
// ======================================

$("refreshBtn")?.addEventListener("click", async () => {
  await loadPendingPayments();
  showMessage("Payment list refreshed.");
});

$("exportBtn")?.addEventListener("click", exportPendingCSV);

$("reportExportBtn")?.addEventListener("click", exportPendingCSV);

$("paymentSearch")?.addEventListener("input", renderPayments);

$("categoryFilter")?.addEventListener("change", renderPayments);

// ======================================
// LOGOUT
// ======================================

const logoutBtn = $("logoutBtn");

if (logoutBtn) {
  logoutBtn.addEventListener("click", async event => {
    event.preventDefault();
    event.stopPropagation();

    if (logoutInProgress) return;

    logoutInProgress = true;
    logoutBtn.disabled = true;
    logoutBtn.textContent = "Signing out...";

    try {
      await signOut(auth);
    } catch (error) {
      console.error("Firebase sign-out error:", error);
    }

    currentUser = null;

    window.location.replace(LOGIN_URL);
  });
} else {
  console.error("Logout button not found.");
}

// ======================================
// INITIALIZE DASHBOARD
// ======================================

setCurrentDate();

onAuthStateChanged(auth, async user => {
  if (logoutInProgress || authenticationInProgress) return;

  if (!user) {
    window.location.replace(LOGIN_URL);
    return;
  }

  authenticationInProgress = true;
  currentUser = user;

  try {
    await verifyTreasurer(user);

    await loadPendingPayments();

    showSection("overview");

  } catch (error) {
    console.error("TREASURER SESSION ERROR:", error);

    showMessage(
      "SESSION ERROR: " + error.message,
      true
    );

  } finally {
    authenticationInProgress = false;
  }
});
