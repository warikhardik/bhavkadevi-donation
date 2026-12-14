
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

// ======================================
// ELEMENT HELPER
// ======================================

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
  el.style.display = "block";
  el.style.color = error ? "#9b3434" : "#286a45";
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

  const name = $("userName");
  const email = $("userEmail");

  if (name) {
    name.textContent = result.name || "Treasurer";
  }

  if (email) {
    email.textContent = result.email || user.email || "";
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
      section.id === sectionId ||
      section.id === `section-${sectionId}`
    );
  });

  document.querySelectorAll(".nav-link").forEach(link => {
    link.classList.toggle(
      "active",
      link.dataset.section === sectionId ||
      link.dataset.section === `section-${sectionId}`
    );
  });

  const titles = {
    overview: "Treasurer Dashboard",
    payments: "Payment Verification",
    reports: "Financial Reports",
    contributions: "Contributions"
  };

  const title = $("pageTitle");

  if (title) {
    title.textContent = titles[sectionId] || "Treasurer Dashboard";
  }
}

document.querySelectorAll(".nav-link").forEach(link => {
  link.addEventListener("click", event => {
    event.preventDefault();

    if (link.dataset.section) {
      showSection(link.dataset.section);
    }
  });
});

document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => {
    showSection(button.dataset.go);
  });
});

// ======================================
// PAYMENT TABLE
// ======================================

function renderPayments() {
  const tbody = $("paymentsTable");

  if (!tbody) return;

  tbody.innerHTML = "";

  if (!pendingPayments.length) {
    tbody.innerHTML =
      '<tr><td colspan="8">No pending payments found.</td></tr>';
    return;
  }

  pendingPayments.forEach(payment => {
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

    const proofCell = document.createElement("td");
    const proofUrl = String(payment["Proof Link"] || "");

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

    const actions = document.createElement("td");
    const actionWrap = document.createElement("div");

    actionWrap.className = "action-buttons";

    const approve = document.createElement("button");

    approve.className = "btn btn-approve";
    approve.textContent = "Approve";

    approve.addEventListener("click", () => {
      approvePayment(String(payment["Reference ID"] || ""));
    });

    const reject = document.createElement("button");

    reject.className = "btn btn-reject";
    reject.textContent = "Reject";

    reject.addEventListener("click", () => {
      rejectPayment(String(payment["Reference ID"] || ""));
    });

    actionWrap.append(approve, reject);
    actions.appendChild(actionWrap);
    tr.appendChild(actions);

    tbody.appendChild(tr);
  });
}

// ======================================
// SUMMARY
// ======================================

function updateSummary() {
  const count = pendingPayments.length;

  const amount = pendingPayments.reduce((total, item) => {
    return total + (Number(item["Amount"]) || 0);
  }, 0);

  if ($("pendingCount")) {
    $("pendingCount").textContent = count;
  }

  if ($("pendingAmount")) {
    $("pendingAmount").textContent = money(amount);
  }

  if ($("approvedCount")) {
    $("approvedCount").textContent = "—";
  }

  if ($("reportCount")) {
    $("reportCount").textContent = count;
  }

  if ($("reportAmount")) {
    $("reportAmount").textContent = money(amount);
  }
}

// ======================================
// LOAD PENDING PAYMENTS
// ======================================

async function loadPendingPayments() {
  const tbody = $("paymentsTable");

  if (tbody) {
    tbody.innerHTML =
      '<tr><td colspan="8">Loading payments...</td></tr>';
  }

  try {
    const result = await backendRequest("getPendingPayments");

    pendingPayments = Array.isArray(result) ? result : [];

    renderPayments();
    updateSummary();

  } catch (error) {
    if (tbody) {
      tbody.innerHTML =
        '<tr><td colspan="8">Unable to load payments.</td></tr>';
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
      `Approved. Receipt: ${result.receiptNumber || "Generated"}`
    );

    await loadPendingPayments();

  } catch (error) {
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

  busy = true;

  try {
    await backendRequest("rejectMemberPayment", {
      referenceId,
      reason: reason.trim()
    });

    showMessage("Payment submission rejected.");

    await loadPendingPayments();

  } catch (error) {
    showMessage(error.message, true);

  } finally {
    busy = false;
  }
}

// ======================================
// CSV EXPORT
// ======================================

function exportPendingCSV() {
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
  link.download = "Treasurer_Pending_Payments.csv";

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
}

// ======================================
// BUTTON EVENTS
// ======================================

const refreshBtn = $("refreshBtn");
const exportBtn = $("exportBtn");
const logoutBtn = $("logoutBtn");

if (refreshBtn) {
  refreshBtn.addEventListener("click", () => {
    loadPendingPayments();
  });
}

if (exportBtn) {
  exportBtn.addEventListener("click", exportPendingCSV);
}

// ======================================
// LOGOUT
// ======================================

if (logoutBtn) {
  logoutBtn.addEventListener("click", async event => {
    event.preventDefault();
    event.stopPropagation();

    if (logoutInProgress) return;

    logoutInProgress = true;
    logoutBtn.disabled = true;

    try {
      await signOut(auth);
    } catch (error) {
      console.error("Firebase sign-out error:", error);
    }

    currentUser = null;

    // Always return to committee login.
    window.location.replace(LOGIN_URL);
  });
} else {
  console.error(
    "Logout button not found. Check HTML for id='logoutBtn'."
  );
}

// ======================================
// AUTHENTICATION STATE
// ======================================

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
