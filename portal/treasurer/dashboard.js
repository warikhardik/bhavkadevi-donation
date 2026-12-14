
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

/* =========================================================
   1. FIREBASE CONFIGURATION
========================================================= */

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

const $ = id => document.getElementById(id);

/* =========================================================
   2. GLOBAL STATE
========================================================= */

let currentUser = null;
let profileData = null;

let pendingPayments = [];
let myDuesData = null;

let busy = false;
let authenticationInProgress = false;
let logoutInProgress = false;

/* =========================================================
   3. COMMON HELPERS
========================================================= */

function safe(value) {
  return String(value ?? "");
}

function money(value) {
  return Number(value || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  });
}

function initials(name) {
  return safe(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() || "")
    .join("") || "TR";
}

function showMessage(message, error = false) {
  const element = $("message");
  if (!element) {
    alert(message);
    return;
  }

  element.textContent = message;
  element.classList.add("show");
  element.style.color = error ? "#9b3434" : "#286a45";

  clearTimeout(showMessage.timer);

  showMessage.timer = setTimeout(() => {
    element.classList.remove("show");
  }, 5000);
}

function setCurrentDate() {
  if ($("todayDate")) {
    $("todayDate").textContent =
      new Date().toLocaleDateString("en-IN", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric"
      });
  }
}

/* =========================================================
   4. BACKEND REQUEST
========================================================= */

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

  return result.data ?? result;
}

/* =========================================================
   5. TREASURER AUTHENTICATION
========================================================= */

async function verifyTreasurer(user) {
  const result = await backendRequest(
    "verifyPaymentVerifierSession"
  );

  const roles = (result.roles || []).map(role =>
    safe(role).trim().toLowerCase()
  );

  if (
    result.isSuperAdmin !== true &&
    !roles.includes("treasurer")
  ) {
    throw new Error("Treasurer access is not authorized.");
  }

  profileData = result;

  const name = result.name || "Treasurer";
  const email = result.email || user.email || "";

  if ($("userName")) $("userName").textContent = name;
  if ($("userEmail")) $("userEmail").textContent = email;
  if ($("topUserName")) $("topUserName").textContent = name;

  if ($("topAvatar")) {
    $("topAvatar").textContent = initials(name);
  }

  if ($("sidebarAvatar")) {
    $("sidebarAvatar").textContent = initials(name);
  }

  renderProfile();

  return result;
}

/* =========================================================
   6. NAVIGATION
========================================================= */

const sectionTitles = {
  overview: "Dashboard",
  contributions: "Contributions",
  payments: "Payment Verification",
  reports: "Financial Reports",
  "my-payments": "My Payments",
  "my-profile": "My Profile"
};

function showSection(sectionId) {
  document.querySelectorAll(".page-section").forEach(section => {
    section.classList.toggle(
      "active",
      section.id === `section-${sectionId}`
    );
  });

  document.querySelectorAll(".nav-link[data-section]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.section === sectionId
    );
  });

  if ($("breadcrumbCurrent")) {
    $("breadcrumbCurrent").textContent =
      sectionTitles[sectionId] || "Dashboard";
  }

  closeMobileSidebar();

  if (sectionId === "my-payments") {
    loadMyPayments();
  }

  if (sectionId === "my-profile") {
    renderProfile();
  }
}

document.querySelectorAll(".nav-link[data-section]").forEach(button => {
  button.addEventListener("click", () => {
    showSection(button.dataset.section);
  });
});

document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => {
    showSection(button.dataset.go);
  });
});

/* =========================================================
   7. MOBILE SIDEBAR
========================================================= */

const sidebar = $("sidebar");
const overlay = $("sidebarOverlay");

function openMobileSidebar() {
  sidebar?.classList.add("mobile-open");
  overlay?.classList.add("active");
}

function closeMobileSidebar() {
  sidebar?.classList.remove("mobile-open");
  overlay?.classList.remove("active");
}

$("menuButton")?.addEventListener("click", openMobileSidebar);
$("sidebarClose")?.addEventListener("click", closeMobileSidebar);
overlay?.addEventListener("click", closeMobileSidebar);

/* =========================================================
   8. PAYMENT VERIFICATION
========================================================= */

function addTextCell(row, value) {
  const cell = document.createElement("td");
  cell.textContent = safe(value);
  row.appendChild(cell);
  return cell;
}

function getFilteredPayments() {
  const search = safe($("paymentSearch")?.value)
    .trim()
    .toLowerCase();

  const category = safe(
    $("categoryFilter")?.value || "all"
  );

  return pendingPayments.filter(payment => {
    const searchable = [
      payment["Reference ID"],
      payment["Member Name"],
      payment["Member ID"],
      payment["Contribution Year"],
      payment["Category"],
      payment["Amount"],
      payment["Payment Date"]
    ].join(" ").toLowerCase();

    return (
      (!search || searchable.includes(search)) &&
      (category === "all" ||
        safe(payment["Category"]) === category)
    );
  });
}

function populateCategoryFilter() {
  const select = $("categoryFilter");
  if (!select) return;

  const current = select.value || "all";

  const categories = [
    ...new Set(
      pendingPayments
        .map(payment => safe(payment["Category"]).trim())
        .filter(Boolean)
    )
  ].sort();

  select.replaceChildren(
    new Option("All categories", "all")
  );

  categories.forEach(category => {
    select.add(new Option(category, category));
  });

  select.value = categories.includes(current)
    ? current
    : "all";
}

function createPaymentRow(payment) {
  const row = document.createElement("tr");

  [
    payment["Reference ID"],
    payment["Member Name"],
    payment["Contribution Year"],
    payment["Category"],
    money(payment["Amount"]),
    payment["Payment Date"]
  ].forEach(value => addTextCell(row, value));

  const proofCell = addTextCell(row, "");
  const proofURL = safe(payment["Proof Link"]).trim();

  if (proofURL) {
    const link = document.createElement("a");
    link.href = proofURL;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "View Proof";
    proofCell.appendChild(link);
  } else {
    proofCell.textContent = "Not provided";
  }

  const actionCell = addTextCell(row, "");
  const actionContainer = document.createElement("div");

  actionContainer.className = "action-buttons";

  const referenceId = safe(payment["Reference ID"]);

  const approveButton = document.createElement("button");
  approveButton.type = "button";
  approveButton.className = "btn btn-approve";
  approveButton.textContent = "Approve";
  approveButton.addEventListener("click", () => {
    approvePayment(referenceId);
  });

  const rejectButton = document.createElement("button");
  rejectButton.type = "button";
  rejectButton.className = "btn btn-reject";
  rejectButton.textContent = "Reject";
  rejectButton.addEventListener("click", () => {
    rejectPayment(referenceId);
  });

  actionContainer.append(approveButton, rejectButton);
  actionCell.appendChild(actionContainer);

  return row;
}

function renderPayments() {
  const tbody = $("paymentsTable");
  if (!tbody) return;

  tbody.replaceChildren();

  const filtered = getFilteredPayments();

  if (!filtered.length) {
    const row = document.createElement("tr");
    const cell = addTextCell(
      row,
      pendingPayments.length
        ? "No payments match your search or filter."
        : "No pending payments found."
    );

    cell.colSpan = 8;
    cell.className = "empty-cell";
    tbody.appendChild(row);
  } else {
    filtered.forEach(payment => {
      tbody.appendChild(createPaymentRow(payment));
    });
  }

  if ($("tableRecordCount")) {
    $("tableRecordCount").textContent =
      `${filtered.length} of ${pendingPayments.length} records`;
  }
}

function renderRecentPayments() {
  const tbody = $("recentPaymentsTable");
  if (!tbody) return;

  tbody.replaceChildren();

  if (!pendingPayments.length) {
    const row = document.createElement("tr");
    const cell = addTextCell(row, "No pending payments found.");
    cell.colSpan = 5;
    cell.className = "empty-cell";
    tbody.appendChild(row);
    return;
  }

  pendingPayments.slice(0, 5).forEach(payment => {
    const row = document.createElement("tr");

    [
      payment["Reference ID"],
      payment["Member Name"],
      payment["Contribution Year"],
      money(payment["Amount"]),
      payment["Payment Date"]
    ].forEach(value => addTextCell(row, value));

    tbody.appendChild(row);
  });
}

function updateSummary() {
  const count = pendingPayments.length;

  const amount = pendingPayments.reduce(
    (total, payment) =>
      total + (Number(payment["Amount"]) || 0),
    0
  );

  const formatted = money(amount);

  const values = {
    pendingCount: count,
    pendingAmount: formatted,
    reviewCount: count,
    reportCount: count,
    reportAmount: formatted,
    pendingNavCount: count,
    overviewPendingAmount: formatted,
    overviewPendingCount: count,
    contributionPendingCount: count,
    contributionPendingAmount: formatted,
    paymentPageCount: count,
    paymentPageAmount: formatted,
    queueStatus: count ? "Pending" : "Clear"
  };

  Object.entries(values).forEach(([id, value]) => {
    if ($(id)) $(id).textContent = value;
  });
}

async function loadPendingPayments() {
  const tbody = $("paymentsTable");

  if (tbody) {
    tbody.innerHTML =
      '<tr><td colspan="8" class="empty-cell">Loading payments...</td></tr>';
  }

  try {
    const result = await backendRequest("getPendingPayments");

    pendingPayments = Array.isArray(result)
      ? result
      : (result.payments || []);

    populateCategoryFilter();
    renderPayments();
    renderRecentPayments();
    updateSummary();

  } catch (error) {
    console.error("Pending payment loading error:", error);

    if (tbody) {
      tbody.innerHTML =
        '<tr><td colspan="8" class="empty-cell">Unable to load payments.</td></tr>';
    }

    showMessage(error.message, true);
  }
}

async function approvePayment(referenceId) {
  if (busy || !referenceId) return;

  if (!confirm(
    "Confirm approval? This updates the ledger and generates the official receipt."
  )) return;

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
    console.error(error);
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

  if (!confirm("Are you sure you want to reject this payment?")) {
    return;
  }

  busy = true;

  try {
    await backendRequest(
      "rejectMemberPayment",
      {
        referenceId,
        reason: reason.trim()
      }
    );

    showMessage("Payment submission rejected.");
    await loadPendingPayments();

  } catch (error) {
    console.error(error);
    showMessage(error.message, true);

  } finally {
    busy = false;
  }
}

/* =========================================================
   9. CSV EXPORT
========================================================= */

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

  const rows = pendingPayments.map(payment =>
    headers.map(header =>
      '"' + safe(payment[header]).replace(/"/g, '""') + '"'
    ).join(",")
  );

  const csv = "\uFEFF" +
    [headers.join(","), ...rows].join("\r\n");

  const blob = new Blob([csv], {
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

/* =========================================================
   10. MY PROFILE
========================================================= */

function renderProfile() {
  const container = $("myProfileDetails");
  if (!container) return;

  if (!profileData) {
    container.textContent = "Profile details unavailable.";
    return;
  }

  const fields = [
    ["Name", profileData.name],
    ["Email", profileData.email || currentUser?.email],
    ["Member ID", profileData.memberId],
    ["Role", (profileData.roles || ["Treasurer"]).join(", ")],
    ["Account Status", "Authenticated"]
  ];

  container.replaceChildren();

  fields.forEach(([label, value]) => {
    const line = document.createElement("div");
    line.className = "profile-list";

    const labelElement = document.createElement("span");
    labelElement.textContent = label;

    const valueElement = document.createElement("strong");
    valueElement.textContent = safe(value || "Not available");

    line.append(labelElement, valueElement);
    container.appendChild(line);
  });
}

/* =========================================================
   11. MY CONTRIBUTION DUES
========================================================= */

function normalizeDue(due) {
  return {
    ...due,

    dueReferenceId:
      due.dueReferenceId || due.referenceId || "",

    label:
      due.label ||
      `${due.contributionYear} • ${due.category}`,

    due: Number(
      due.due ?? due.originalDue ?? 0
    ),

    paid: Number(
      due.paid ?? due.approvedPayments ?? 0
    ),

    outstanding: Number(
      due.outstanding ?? 0
    )
  };
}

function renderDues() {
  if (!myDuesData) return;

  const dues = (myDuesData.dues || []).map(normalizeDue);

  const totalDue = Number(myDuesData.totalDue || 0);
  const totalPaid = Number(myDuesData.totalPaid || 0);
  const outstanding = Number(myDuesData.totalOutstanding || 0);

  const summaryValues = {
    myTotalDue: totalDue,
    myTotalPaid: totalPaid,
    myTotalOutstanding: outstanding,
    myOutstandingSmall: outstanding
  };

  Object.entries(summaryValues).forEach(([id, value]) => {
    if ($(id)) $(id).textContent = money(value);
  });

  const summary = $("myDuesSummary");

  if (summary) {
    summary.replaceChildren();

    dues.forEach(due => {
      const card = document.createElement("div");
      card.className = "self-card";

      const label = document.createElement("label");
      label.textContent = due.label;

      const value = document.createElement("strong");
      value.textContent = money(due.outstanding);

      const details = document.createElement("p");
      details.className = "muted";
      details.textContent =
        `Due ${money(due.due)} • Approved ${money(due.paid)}`;

      card.append(label, value, details);
      summary.appendChild(card);
    });

    if (!dues.length) {
      summary.textContent =
        "No dues are currently listed for your account.";
    }
  }

  const select = $("myDueSelect");

  if (select) {
    const previousValue = select.value;

    select.replaceChildren(
      new Option("Select contribution due", "")
    );

    dues
      .filter(due =>
        due.outstanding > 0 &&
        due.dueReferenceId
      )
      .forEach(due => {
        const option = new Option(
          `${due.label} — Outstanding ${money(due.outstanding)}`,
          due.dueReferenceId
        );

        option.dataset.outstanding =
          String(due.outstanding);

        select.add(option);
      });

    if (
      [...select.options].some(
        option => option.value === previousValue
      )
    ) {
      select.value = previousValue;
    } else if (select.options.length === 2) {
      select.selectedIndex = 1;
    }

    updateSelectedDue();
  }
}

function updateSelectedDue() {
  const select = $("myDueSelect");
  const option = select?.selectedOptions?.[0];
  const info = $("selectedDueInfo");

  if (!info) return;

  if (!option || !option.value) {
    info.textContent =
      "Only outstanding dues are available for submission.";
    return;
  }

  info.textContent =
    `Outstanding balance: ${money(option.dataset.outstanding)}. Enter an amount no greater than this balance.`;

  const amount = $("myAmount");

  if (amount) {
    amount.max = option.dataset.outstanding || "";
  }
}

/* =========================================================
   12. PAYMENT PROOF FILE
========================================================= */

async function fileToProof(file) {
  if (!file) return null;

  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp"
  ];

  if (!allowedTypes.includes(file.type)) {
    throw new Error("Proof must be JPG, PNG or WEBP.");
  }

  if (file.size > 4 * 1024 * 1024) {
    throw new Error("Proof image must be 4 MB or smaller.");
  }

  const base64 = await new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      resolve(
        String(reader.result).split(",")[1]
      );
    };

    reader.onerror = () => {
      reject(new Error("Unable to read proof image."));
    };

    reader.readAsDataURL(file);
  });

  return {
    base64,
    mimeType: file.type,
    name: file.name
  };
}

/* =========================================================
   13. MY PAYMENT HISTORY
========================================================= */

function addLinkCell(row, url, label) {
  const cell = document.createElement("td");

  if (url) {
    const link = document.createElement("a");

    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = label;

    cell.appendChild(link);
  } else {
    cell.textContent = "—";
  }

  row.appendChild(cell);
}

function renderHistory(history) {
  const tbody = $("myHistoryTable");
  if (!tbody) return;

  tbody.replaceChildren();

  if (!history.length) {
    const row = document.createElement("tr");
    const cell = addTextCell(row, "No payment history found.");

    cell.colSpan = 8;
    cell.className = "empty-cell";

    tbody.appendChild(row);
    return;
  }

  history.forEach(item => {
    const row = document.createElement("tr");

    [
      item.referenceId,
      item.contributionYear,
      item.category,
      money(item.amount),
      item.paymentDate,
      item.paymentMode,
      item.paymentStatus
    ].forEach(value => addTextCell(row, value));

    addLinkCell(
      row,
      item.receiptLink,
      "View receipt"
    );

    tbody.appendChild(row);
  });
}

/* =========================================================
   14. MY OFFICIAL RECEIPTS
========================================================= */

function renderReceipts(receipts) {
  const tbody = $("myReceiptsTable");
  if (!tbody) return;

  tbody.replaceChildren();

  if (!receipts.length) {
    const row = document.createElement("tr");
    const cell = addTextCell(row, "No official receipts found yet.");

    cell.colSpan = 6;
    cell.className = "empty-cell";

    tbody.appendChild(row);
    return;
  }

  receipts.forEach(receipt => {
    const row = document.createElement("tr");

    [
      receipt.receiptNumber,
      receipt.referenceId,
      money(receipt.amount),
      receipt.paymentDate,
      receipt.category
    ].forEach(value => addTextCell(row, value));

    addLinkCell(
      row,
      receipt.receiptLink,
      "Open receipt"
    );

    tbody.appendChild(row);
  });
}

/* =========================================================
   15. LOAD PERSONAL PAYMENT INFORMATION
========================================================= */

async function loadMyPayments() {
  try {
    const [duesResult, historyResult, receiptsResult] =
      await Promise.all([
        backendRequest("getMemberDues"),
        backendRequest("getMyPaymentHistory"),
        backendRequest("getMyReceipts")
      ]);

    myDuesData = duesResult || {};

    renderDues();

    renderHistory(
      Array.isArray(historyResult?.history)
        ? historyResult.history
        : []
    );

    renderReceipts(
      Array.isArray(receiptsResult?.receipts)
        ? receiptsResult.receipts
        : []
    );

  } catch (error) {
    console.error("My payments loading error:", error);

    showMessage(
      "Unable to load your payment details: " + error.message,
      true
    );
  }
}

/* =========================================================
   16. SUBMIT PERSONAL PAYMENT
========================================================= */

async function submitMyPayment(event) {
  event.preventDefault();

  if (busy) return;

  const dueReferenceId = $("myDueSelect")?.value;
  const amount = Number($("myAmount")?.value);
  const paymentDate = $("myPaymentDate")?.value;
  const paymentMode = $("myPaymentMode")?.value;
  const proofFile = $("myProof")?.files?.[0];

  const selectedOption =
    $("myDueSelect")?.selectedOptions?.[0];

  const maximumAmount = Number(
    selectedOption?.dataset?.outstanding || 0
  );

  if (!dueReferenceId) {
    showMessage("Select a contribution due.", true);
    return;
  }

  if (
    !(amount > 0) ||
    amount > maximumAmount
  ) {
    showMessage(
      `Enter an amount greater than zero and not exceeding ${money(maximumAmount)}.`,
      true
    );
    return;
  }

  if (!paymentDate || !paymentMode) {
    showMessage(
      "Enter payment date and payment mode.",
      true
    );
    return;
  }

  busy = true;

  const button = $("submitMyPayment");

  if (button) {
    button.disabled = true;
    button.textContent = "Submitting...";
  }

  try {
    const proof = await fileToProof(proofFile);

    const result = await backendRequest(
      "submitMemberPayment",
      {
        dueReferenceId,
        amount,
        paymentDate,
        paymentMode,
        proof
      }
    );

    showMessage(
      `Payment submitted. Reference: ${result.referenceId || "Created"}. Status: Pending Verification.`
    );

    $("myPaymentForm").reset();

    $("myPaymentDate").value =
      new Date().toISOString().slice(0, 10);

    await loadMyPayments();

  } catch (error) {
    console.error("Payment submission error:", error);
    showMessage(error.message, true);

  } finally {
    busy = false;

    if (button) {
      button.disabled = false;
      button.textContent = "Submit Payment";
    }
  }
}

/* =========================================================
   17. EVENT LISTENERS
========================================================= */

$("refreshBtn")?.addEventListener("click", async () => {
  await loadPendingPayments();
  showMessage("Payment list refreshed.");
});

$("exportBtn")?.addEventListener(
  "click",
  exportPendingCSV
);

$("reportExportBtn")?.addEventListener(
  "click",
  exportPendingCSV
);

$("paymentSearch")?.addEventListener(
  "input",
  renderPayments
);

$("categoryFilter")?.addEventListener(
  "change",
  renderPayments
);

$("refreshMyPayments")?.addEventListener(
  "click",
  loadMyPayments
);

$("myDueSelect")?.addEventListener(
  "change",
  updateSelectedDue
);

$("myPaymentForm")?.addEventListener(
  "submit",
  submitMyPayment
);

/* =========================================================
   18. LOGOUT
========================================================= */

$("logoutBtn")?.addEventListener("click", async event => {
  event.preventDefault();

  if (logoutInProgress) return;

  logoutInProgress = true;

  const button = $("logoutBtn");

  if (button) {
    button.disabled = true;
    button.textContent = "Signing out...";
  }

  try {
    await signOut(auth);
  } catch (error) {
    console.error("Logout error:", error);
  }

  currentUser = null;

  window.location.replace(LOGIN_URL);
});

/* =========================================================
   19. INITIALIZATION
========================================================= */

setCurrentDate();

if ($("myPaymentDate")) {
  $("myPaymentDate").value =
    new Date().toISOString().slice(0, 10);
}

onAuthStateChanged(auth, async user => {
  if (
    logoutInProgress ||
    authenticationInProgress
  ) {
    return;
  }

  if (!user) {
    window.location.replace(LOGIN_URL);
    return;
  }

  authenticationInProgress = true;
  currentUser = user;

  try {
    await verifyTreasurer(user);

    await Promise.all([
      loadPendingPayments(),
      loadMyPayments()
    ]);

    showSection("overview");

  } catch (error) {
    console.error(
      "TREASURER SESSION ERROR:",
      error
    );

    showMessage(
      "SESSION ERROR: " + error.message,
      true
    );

  } finally {
    authenticationInProgress = false;
  }
});
