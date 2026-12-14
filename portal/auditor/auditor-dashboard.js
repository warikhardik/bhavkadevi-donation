
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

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

const LOGIN_URL = "./committee-login.html";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

let currentUser = null;
let profileData = null;
let memberRecords = [];
let ledgerRecords = [];
let myDuesData = null;

const $ = id => document.getElementById(id);

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function money(value) {
  return "₹" + Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function showMessage(elementId, message, type = "") {
  const element = $(elementId);
  if (!element) return;
  element.textContent = message;
  element.className = "message " + type;
}

function getArray(data, keys = []) {
  if (Array.isArray(data)) return data;
  for (const key of keys) {
    if (Array.isArray(data?.[key])) return data[key];
  }
  return [];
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
    throw new Error("Server request failed. Please try again.");
  }

  const result = await response.json();

  if (result.success === false) {
    throw new Error(result.message || result.error || "Request failed.");
  }

  return result.data ?? result;
}

/* ---------------- NAVIGATION ---------------- */

function showSection(sectionId) {
  document.querySelectorAll(".dashboard-section").forEach(section => {
    section.classList.toggle("active", section.id === sectionId);
  });

  document.querySelectorAll(".nav-link").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.section === sectionId
    );
  });

  const titles = {
    overview: "Auditor Overview",
    members: "Member Financial Records",
    ledger: "Transaction Ledger",
    reports: "Audit Reports",
    "my-payments": "My Payments",
    "my-profile": "My Profile"
  };

  $("pageTitle").textContent = titles[sectionId] || "Auditor Dashboard";

  if (sectionId === "my-payments") loadMyPayments();
  if (sectionId === "my-profile") renderProfile();
}

document.querySelectorAll("[data-section]").forEach(button => {
  button.addEventListener("click", () => {
    showSection(button.dataset.section);
  });
});

/* ---------------- PROFILE ---------------- */

function normalizeProfile(data) {
  return data?.member || data?.profile || data?.user || data || {};
}

function renderProfile() {
  const p = profileData || {};

  $("myProfileDetails").innerHTML = `
    <div class="profile-details">
      <p><strong>Member ID:</strong> ${escapeHTML(p.memberId || "Not available")}</p>
      <p><strong>Name:</strong> ${escapeHTML(p.name || p.memberName || "Not available")}</p>
      <p><strong>Email:</strong> ${escapeHTML(p.email || currentUser?.email || "Not available")}</p>
      <p><strong>Mobile:</strong> ${escapeHTML(p.mobile || "Not available")}</p>
      <p><strong>Role:</strong> ${escapeHTML(
        Array.isArray(p.roles) ? p.roles.join(", ") : (p.role || "Auditor")
      )}</p>
      <p><strong>Account Status:</strong> ${escapeHTML(p.status || "Active")}</p>
    </div>
  `;
}

/* ---------------- AUTHENTICATION ---------------- */

async function verifyAuditor() {
  const result = await backendRequest("verifyAuditorSession");

  profileData = normalizeProfile(result);

  const roles = Array.isArray(profileData.roles)
    ? profileData.roles.map(role => String(role).toLowerCase())
    : [];

  const isAuditor = roles.some(role =>
    role === "auditor" ||
    role === "auditor / read-only member"
  );

  if (profileData.isSuperAdmin !== true && !isAuditor) {
    throw new Error("Auditor dashboard access denied.");
  }

  $("headerUserName").textContent =
    profileData.name || profileData.memberName || currentUser.email;

  renderProfile();
}

/* ---------------- OVERVIEW ---------------- */

async function loadOverview() {
  try {
    const result = await backendRequest("getAuditorFinancialOverview");

    $("totalMembers").textContent =
      Number(result.totalMembers || result.memberCount || 0);

    $("totalDue").textContent = money(result.totalDue);
    $("totalPaid").textContent = money(
      result.totalPaid ?? result.totalApprovedPaid
    );
    $("totalOutstanding").textContent = money(result.totalOutstanding);

    const categories = getArray(result, [
      "categories",
      "categorySummary",
      "summary"
    ]);

    $("categorySummaryBody").innerHTML = categories.length
      ? categories.map(item => `
        <tr>
          <td>${escapeHTML(item.category || item.label || item.name)}</td>
          <td>${money(item.totalDue ?? item.due)}</td>
          <td>${money(item.totalPaid ?? item.approvedPaid ?? item.paid)}</td>
          <td>${money(item.totalOutstanding ?? item.outstanding)}</td>
        </tr>
      `).join("")
      : `<tr><td colspan="4">No category summary available.</td></tr>`;

  } catch (error) {
    console.error("Overview error:", error);
    $("categorySummaryBody").innerHTML =
      `<tr><td colspan="4">${escapeHTML(error.message)}</td></tr>`;
  }
}

/* ---------------- MEMBER FINANCIAL RECORDS ---------------- */

async function loadMembers() {
  try {
    const result = await backendRequest("getAuditorMemberRecords");

    memberRecords = getArray(result, ["members", "records"]);

    renderMembers();
  } catch (error) {
    console.error("Member records error:", error);
    $("membersTableBody").innerHTML =
      `<tr><td colspan="5">${escapeHTML(error.message)}</td></tr>`;
  }
}

function renderMembers() {
  const query = ($("memberSearch").value || "").toLowerCase();

  const filtered = memberRecords.filter(member => {
    const name = String(member.memberName || member.name || "").toLowerCase();
    const id = String(member.memberId || "").toLowerCase();

    return name.includes(query) || id.includes(query);
  });

  $("membersTableBody").innerHTML = filtered.length
    ? filtered.map(member => `
      <tr>
        <td>${escapeHTML(member.memberId)}</td>
        <td>${escapeHTML(member.memberName || member.name)}</td>
        <td>${money(member.totalDue)}</td>
        <td>${money(member.totalPaid ?? member.approvedPaid)}</td>
        <td>${money(member.totalOutstanding ?? member.outstanding)}</td>
      </tr>
    `).join("")
    : `<tr><td colspan="5">No member records found.</td></tr>`;
}

/* ---------------- TRANSACTION LEDGER ---------------- */

async function loadLedger() {
  try {
    const result = await backendRequest("getAuditorLedger");

    ledgerRecords = getArray(result, ["ledger", "records", "transactions"]);

    renderLedger();
  } catch (error) {
    console.error("Ledger error:", error);
    $("ledgerTableBody").innerHTML =
      `<tr><td colspan="8">${escapeHTML(error.message)}</td></tr>`;
  }
}

function renderLedger() {
  const query = ($("ledgerSearch").value || "").toLowerCase();
  const status = ($("ledgerStatusFilter").value || "").toLowerCase();

  const filtered = ledgerRecords.filter(row => {
    const reference = String(row.referenceId || "").toLowerCase();
    const name = String(row.memberName || "").toLowerCase();
    const memberId = String(row.memberId || "").toLowerCase();
    const rowStatus = String(row.paymentStatus || row.status || "").toLowerCase();

    return (
      (!query ||
        reference.includes(query) ||
        name.includes(query) ||
        memberId.includes(query)) &&
      (!status || rowStatus === status)
    );
  });

  $("ledgerTableBody").innerHTML = filtered.length
    ? filtered.map(row => {
      const receipt = row.receiptLink || row.receiptPdfLink || "";

      return `
        <tr>
          <td>${escapeHTML(row.referenceId)}</td>
          <td>${escapeHTML(row.paymentDate || row.date || row.submittedAt || "")}</td>
          <td>${escapeHTML(row.memberName || "")}</td>
          <td>${escapeHTML(row.category || row.contributionYear || "")}</td>
          <td>${money(row.amount ?? row.paymentAmount)}</td>
          <td>${escapeHTML(row.paymentMode || "")}</td>
          <td>${escapeHTML(row.paymentStatus || row.status || "")}</td>
          <td>${receipt
            ? `<a href="${escapeHTML(receipt)}" target="_blank" rel="noopener noreferrer">View Receipt</a>`
            : "—"}
          </td>
        </tr>
      `;
    }).join("")
    : `<tr><td colspan="8">No transactions found.</td></tr>`;
}

/* ---------------- PERSONAL PAYMENTS ---------------- */

async function loadMyPayments() {
  try {
    const [dues, history, receipts] = await Promise.all([
      backendRequest("getMemberDues"),
      backendRequest("getMyPaymentHistory"),
      backendRequest("getMyReceipts")
    ]);

    myDuesData = dues;

    $("myTotalDue").textContent = money(dues.totalDue);
    $("myTotalPaid").textContent = money(dues.totalPaid);
    $("myTotalOutstanding").textContent = money(dues.totalOutstanding);

    renderMyDues(getArray(dues, ["dues"]));
    renderMyHistory(getArray(history, ["history", "records"]));
    renderMyReceipts(getArray(receipts, ["receipts"]));

  } catch (error) {
    console.error("Personal payment loading error:", error);
    showMessage("myPaymentMessage", error.message, "error");
  }
}

function renderMyDues(dues) {
  const select = $("myDueSelect");

  select.innerHTML = `<option value="">Select contribution</option>`;

  dues.forEach(due => {
    const option = document.createElement("option");
    option.value = due.dueReferenceId || due.referenceId;
    option.textContent =
      `${due.label || due.category || "Contribution"} — Outstanding: ${money(due.outstanding)}`;
    option.dataset.outstanding = Number(due.outstanding || 0);
    option.dataset.label = due.label || due.category || "Contribution";
    select.appendChild(option);
  });

  if (!dues.length) {
    select.innerHTML = `<option value="">No contributions available</option>`;
  }

  updateSelectedDue();
}

function updateSelectedDue() {
  const select = $("myDueSelect");
  const option = select.options[select.selectedIndex];

  if (!option || !option.value) {
    $("selectedDueInfo").textContent =
      "Select a contribution to see its outstanding amount.";
    $("myAmount").removeAttribute("max");
    return;
  }

  const outstanding = Number(option.dataset.outstanding || 0);

  $("selectedDueInfo").textContent =
    `${option.dataset.label} | Outstanding: ${money(outstanding)}`;

  $("myAmount").max = String(outstanding);
}

function renderMyHistory(history) {
  $("myHistoryTable").innerHTML = history.length
    ? history.map(row => `
      <tr>
        <td>${escapeHTML(row.referenceId)}</td>
        <td>${escapeHTML(row.contributionYear || "")}</td>
        <td>${escapeHTML(row.category || "")}</td>
        <td>${money(row.amount)}</td>
        <td>${escapeHTML(row.paymentDate || "")}</td>
        <td>${escapeHTML(row.paymentMode || "")}</td>
        <td>${escapeHTML(row.paymentStatus || row.status || "")}</td>
        <td>${row.receiptLink
          ? `<a href="${escapeHTML(row.receiptLink)}" target="_blank" rel="noopener noreferrer">View</a>`
          : "—"}
        </td>
      </tr>
    `).join("")
    : `<tr><td colspan="8">No payment history found.</td></tr>`;
}

function renderMyReceipts(receipts) {
  $("myReceiptsTable").innerHTML = receipts.length
    ? receipts.map(row => `
      <tr>
        <td>${escapeHTML(row.receiptNumber || "")}</td>
        <td>${escapeHTML(row.referenceId || "")}</td>
        <td>${money(row.amount)}</td>
        <td>${escapeHTML(row.paymentDate || "")}</td>
        <td>${escapeHTML(row.category || "")}</td>
        <td>${row.receiptLink
          ? `<a href="${escapeHTML(row.receiptLink)}" target="_blank" rel="noopener noreferrer">Open Receipt</a>`
          : "—"}
        </td>
      </tr>
    `).join("")
    : `<tr><td colspan="6">No receipts available.</td></tr>`;
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.split(",")[1]);
    };

    reader.onerror = () => reject(new Error("Unable to read payment proof."));
    reader.readAsDataURL(file);
  });
}

async function submitMyPayment(event) {
  event.preventDefault();

  const button = $("submitMyPayment");

  try {
    const dueReferenceId = $("myDueSelect").value;
    const amount = Number($("myAmount").value);
    const paymentDate = $("myPaymentDate").value;
    const paymentMode = $("myPaymentMode").value;
    const file = $("myProof").files[0];

    if (!dueReferenceId) {
      throw new Error("Please select a contribution.");
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("Enter a valid payment amount.");
    }

    const selectedOption =
      $("myDueSelect").options[$("myDueSelect").selectedIndex];

    const outstanding = Number(selectedOption?.dataset.outstanding || 0);

    if (amount > outstanding) {
      throw new Error("Payment amount cannot exceed the outstanding amount.");
    }

    if (!paymentDate || !paymentMode) {
      throw new Error("Please complete all required payment details.");
    }

    const payload = {
      dueReferenceId,
      amount,
      paymentDate,
      paymentMode
    };

    if (file) {
      const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp"
      ];

      if (!allowedTypes.includes(file.type)) {
        throw new Error("Only JPG, PNG and WEBP proof files are allowed.");
      }

      if (file.size > 4 * 1024 * 1024) {
        throw new Error("Payment proof must be smaller than 4 MB.");
      }

      payload.proof = {
        base64: await fileToBase64(file),
        name: file.name,
        mimeType: file.type
      };
    }

    button.disabled = true;
    button.textContent = "Submitting...";

    const result = await backendRequest("submitMemberPayment", payload);

    showMessage(
      "myPaymentMessage",
      result.message || "Payment submitted successfully. It is pending verification.",
      "success"
    );

    $("myPaymentForm").reset();
    $("myPaymentDate").value = new Date().toISOString().slice(0, 10);

    await loadMyPayments();

  } catch (error) {
    console.error("Payment submission error:", error);
    showMessage("myPaymentMessage", error.message, "error");
  } finally {
    button.disabled = false;
    button.textContent = "Submit Payment";
  }
}

/* ---------------- CSV EXPORT ---------------- */

function downloadCSV(filename, rows) {
  if (!rows.length) {
    alert("No records available to export.");
    return;
  }

  const csv = rows.map(row =>
    row.map(value =>
      `"${String(value ?? "").replace(/"/g, '""')}"`
    ).join(",")
  ).join("\r\n");

  const blob = new Blob(["\uFEFF" + csv], {
    type: "text/csv;charset=utf-8;"
  });

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;
  anchor.click();

  URL.revokeObjectURL(url);
}

function exportMembers() {
  const rows = [
    ["Member ID", "Member Name", "Total Due", "Approved Paid", "Outstanding"],
    ...memberRecords.map(row => [
      row.memberId,
      row.memberName || row.name,
      row.totalDue,
      row.totalPaid ?? row.approvedPaid,
      row.totalOutstanding ?? row.outstanding
    ])
  ];

  downloadCSV("Auditor_Member_Financials.csv", rows);
}

function exportLedger() {
  const rows = [
    ["Reference ID", "Date", "Member ID", "Member Name", "Category",
      "Amount", "Payment Mode", "Payment Status"],
    ...ledgerRecords.map(row => [
      row.referenceId,
      row.paymentDate || row.date || row.submittedAt,
      row.memberId,
      row.memberName,
      row.category,
      row.amount ?? row.paymentAmount,
      row.paymentMode,
      row.paymentStatus || row.status
    ])
  ];

  downloadCSV("Auditor_Transaction_Ledger.csv", rows);
}

/* ---------------- EVENT LISTENERS ---------------- */

$("memberSearch").addEventListener("input", renderMembers);
$("ledgerSearch").addEventListener("input", renderLedger);
$("ledgerStatusFilter").addEventListener("change", renderLedger);

$("refreshOverview").addEventListener("click", loadOverview);
$("refreshMembers").addEventListener("click", loadMembers);
$("refreshLedger").addEventListener("click", loadLedger);

$("myDueSelect").addEventListener("change", updateSelectedDue);
$("myPaymentForm").addEventListener("submit", submitMyPayment);

$("exportMembersCSV").addEventListener("click", exportMembers);
$("exportLedgerCSV").addEventListener("click", exportLedger);

$("logoutButton").addEventListener("click", async () => {
  try {
    await signOut(auth);
    window.location.href = LOGIN_URL;
  } catch (error) {
    alert("Unable to log out: " + error.message);
  }
});

/* ---------------- INITIALIZATION ---------------- */

onAuthStateChanged(auth, async user => {
  if (!user) {
    window.location.href = LOGIN_URL;
    return;
  }

  currentUser = user;

  try {
    await verifyAuditor();

    await Promise.all([
      loadOverview(),
      loadMembers(),
      loadLedger()
    ]);

    showSection("overview");

  } catch (error) {
    console.error("Auditor dashboard initialization error:", error);
    showMessage("dashboardMessage", error.message, "error");
  }
});
