import { initializeApp } from
  "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

/*
 * IMPORTANT:
 * Copy the existing firebaseConfig object from
 * portal/dashboard.js into this location.
 * Do not change the Firebase project.
 */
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

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

let currentUser = null;
let pendingPayments = [];
let busy = false;

const $ = id => document.getElementById(id);

function showMessage(message, error = false) {
  const el = $("message");
  el.textContent = message;
  el.style.display = "block";
  el.style.color = error ? "#9b3434" : "#286a45";
}

function money(value) {
  return Number(value || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  });
}

async function backendRequest(action, extra = {}) {
  if (!currentUser) throw new Error("Please sign in again.");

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

async function verifyTreasurer(user) {
  const result = await backendRequest(
    "verifyPaymentVerifierSession"
  );

  const roles = (result.roles || []).map(role =>
    String(role).trim().toLowerCase()
  );

  if (
    result.isSuperAdmin !== true &&
    !roles.includes("treasurer")
  ) {
    throw new Error("Treasurer access is not authorized.");
  }

  $("userName").textContent = result.name || "Treasurer";
  $("userEmail").textContent = result.email || user.email || "";

  return result;
}

function showSection(sectionId) {
  document.querySelectorAll(".page-section").forEach(section => {
    section.classList.toggle("active", section.id === sectionId);
  });

  document.querySelectorAll(".nav-link").forEach(link => {
    link.classList.toggle(
      "active",
      link.dataset.section === sectionId
    );
  });

  const titles = {
    overview: "Treasurer Dashboard",
    payments: "Payment Verification",
    reports: "Financial Reports"
  };

  $("pageTitle").textContent = titles[sectionId] || "Treasurer Dashboard";
}

document.querySelectorAll(".nav-link").forEach(link => {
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

function renderPayments() {
  const tbody = $("paymentsTable");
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

function updateSummary() {
  const count = pendingPayments.length;

  const amount = pendingPayments.reduce((total, item) => {
    return total + (Number(item["Amount"]) || 0);
  }, 0);

  $("pendingCount").textContent = count;
  $("pendingAmount").textContent = money(amount);
  $("approvedCount").textContent = "—";

  $("reportCount").textContent = count;
  $("reportAmount").textContent = money(amount);
}

async function loadPendingPayments() {
  $("paymentsTable").innerHTML =
    '<tr><td colspan="8">Loading payments...</td></tr>';

  try {
    const result = await backendRequest("getPendingPayments");
    pendingPayments = Array.isArray(result) ? result : [];

    renderPayments();
    updateSummary();
  } catch (error) {
    $("paymentsTable").innerHTML =
      '<tr><td colspan="8">Unable to load payments.</td></tr>';
    showMessage(error.message, true);
  }
}

async function approvePayment(referenceId) {
  if (busy || !referenceId) return;

  const confirmed = confirm(
    "Confirm approval? This will update the financial ledger and generate the official receipt."
  );

  if (!confirmed) return;

  busy = true;

  try {
    const result = await backendRequest("approveMemberPayment", {
      referenceId
    });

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
  link.click();

  URL.revokeObjectURL(url);
}

$("refreshBtn").addEventListener("click", loadPendingPayments);
$("exportBtn").addEventListener("click", exportPendingCSV);


$("logoutBtn").addEventListener("click", async () => {
  const button = $("logoutBtn");

  try {
    button.disabled = true;
    button.textContent = "Signing out...";

    await signOut(auth);

    currentUser = null;
    window.location.replace("../../committee-login.html");
  } catch (error) {
    console.error("Treasurer logout failed:", error);
    showMessage("Logout failed: " + error.message, true);

    button.disabled = false;
    button.textContent = "Logout";
  }
});

onAuthStateChanged(auth, async user => {
  if (!user) {
    window.location.replace("../../committee-login.html");
    return;
  }

  currentUser = user;

  try {
    await verifyTreasurer(user);
    await loadPendingPayments();
    showSection("overview");
  } catch (error) {
    console.error("TREASURER SESSION ERROR:", error);
    showMessage("SESSION ERROR: " + error.message, true);
  }
});
