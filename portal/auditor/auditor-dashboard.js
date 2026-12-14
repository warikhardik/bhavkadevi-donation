
(() => {
  "use strict";

  const API_URL = "https://script.google.com/macros/s/AKfycbwp-Z01PRLhYjuiEpd6BJU7oPb2Dvq8mtl73SroAi8fU-89WYRPc7XrEb3ij2GmhH8/exec";

  const LOGIN_URL = "./committee-login.html";

  const firebaseConfig = {
    apiKey: "AIzaSyAcXSxClYgRLycyrnI-swlPQ1t1yIdFUzY",
    authDomain: "bhavkadevi-committee-portal.firebaseapp.com",
    projectId: "bhavkadevi-committee-portal",
    storageBucket: "bhavkadevi-committee-portal.firebasestorage.app",
    messagingSenderId: "220016694565",
    appId: "1:220016694565:web:ea3b30fbc850265eef76cc"
  };

  const $ = id => document.getElementById(id);

  let currentUser = null;
  let token = "";
  let profile = {};
  let overview = {};
  let members = [];
  let ledger = [];
  let dues = null;
  let history = [];
  let receipts = [];

  const money = value =>
    "₹" + Number(value || 0).toLocaleString("en-IN", {
      maximumFractionDigits: 2
    });

  const esc = value =>
    String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[c]);

  function toast(message) {
    const element = $("toast");
    element.textContent = message;
    element.classList.add("show");
    setTimeout(() => element.classList.remove("show"), 3500);
  }

  function rowsFrom(data, keys) {
    if (Array.isArray(data)) return data;
    for (const key of keys) {
      if (Array.isArray(data?.[key])) return data[key];
    }
    return [];
  }

  async function post(action, extra = {}) {
    if (!currentUser) {
      throw new Error("Your login session has expired. Please sign in again.");
    }

    token = await currentUser.getIdToken(true);

    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8"
      },
      body: JSON.stringify({
        action,
        idToken: token,
        ...extra
      })
    });

    const result = await response.json();

    if (!response.ok || result.success === false || result.error) {
      throw new Error(
        result.message || result.error || "The request could not be completed."
      );
    }

    return result.data ?? result;
  }

  function showSection(name) {
    document.querySelectorAll(".page-section").forEach(section => {
      section.classList.toggle(
        "active",
        section.id === `section-${name}`
      );
    });

    document.querySelectorAll(".nav-link[data-section]").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.section === name
      );
    });

    $("sidebar").classList.remove("mobile-open");
    $("sidebarOverlay").classList.remove("show");
  }

  function setProfile(data) {
    profile = data?.member || data?.profile || data?.user || data || {};

    const name =
      profile.name ||
      profile.memberName ||
      currentUser?.displayName ||
      "Auditor";

    const email = profile.email || currentUser?.email || "";

    $("profileName").textContent = name;
    $("welcomeName").textContent = name;
    $("profileEmail").textContent = email;
    $("avatar").textContent = name.trim().slice(0, 2).toUpperCase();

    $("profileMemberName").textContent = name;
    $("profileMemberId").textContent = profile.memberId || "Not available";
    $("profileMemberEmail").textContent = email;

    const roleList = Array.isArray(profile.roles)
      ? profile.roles
      : [profile.role || "Auditor"];

    $("profileMemberRole").textContent = roleList.join(", ");
  }

  function statusClass(status) {
    const value = String(status || "").toLowerCase();

    if (value.includes("approv")) return "status-approved";
    if (value.includes("reject")) return "status-rejected";

    return "status-pending";
  }

  /* AUTHORIZATION */

  async function verifyAuditor() {
    const result = await post("verifyAuditorSession");

    const data = result?.member || result?.profile || result || {};
    const roles = Array.isArray(data.roles)
      ? data.roles.map(role => String(role).trim().toLowerCase())
      : [];

    const isAuditor = roles.some(role =>
      role === "auditor" ||
      role === "auditor / read-only member"
    );

    if (data.isSuperAdmin !== true && !isAuditor) {
      throw new Error("Your account is not authorized for the Auditor dashboard.");
    }

    setProfile(data);
  }

  /* AUDIT OVERVIEW */

  async function loadOverview() {
    const data = await post("getAuditorFinancialOverview");
    overview = data || {};

    $("totalMembers").textContent =
      Number(data.totalMembers ?? data.memberCount ?? 0).toLocaleString("en-IN");

    $("totalDue").textContent = money(data.totalDue);

    $("totalPaid").textContent = money(
      data.totalPaid ?? data.totalApprovedPaid ?? data.approvedPaid
    );

    $("totalOutstanding").textContent = money(data.totalOutstanding);

    const categories = rowsFrom(data, [
      "categories",
      "categorySummary",
      "summary"
    ]);

    $("categoryRows").innerHTML = categories.length
      ? categories.map(item => `
          <tr>
            <td>${esc(item.category || item.label || item.name || "")}</td>
            <td>${money(item.totalDue ?? item.due)}</td>
            <td>${money(item.totalPaid ?? item.approvedPaid ?? item.paid)}</td>
            <td>${money(item.totalOutstanding ?? item.outstanding)}</td>
          </tr>
        `).join("")
      : `<tr><td colspan="4" class="empty-cell">No category summary available.</td></tr>`;
  }

  /* MEMBER FINANCIAL RECORDS */

  async function loadMembers() {
    const data = await post("getAuditorMemberRecords");
    members = rowsFrom(data, ["members", "records"]);
    renderMembers();
  }

  function renderMembers() {
    const query = $("memberSearch").value.trim().toLowerCase();

    const filtered = members.filter(member => {
      const name = String(member.memberName || member.name || "").toLowerCase();
      const id = String(member.memberId || "").toLowerCase();

      return name.includes(query) || id.includes(query);
    });

    $("memberRows").innerHTML = filtered.length
      ? filtered.map(member => `
          <tr>
            <td>${esc(member.memberId || "")}</td>
            <td>${esc(member.memberName || member.name || "")}</td>
            <td>${money(member.totalDue ?? member.due)}</td>
            <td>${money(member.totalPaid ?? member.approvedPaid ?? member.paid)}</td>
            <td>${money(member.totalOutstanding ?? member.outstanding)}</td>
          </tr>
        `).join("")
      : `<tr><td colspan="5" class="empty-cell">No matching member records found.</td></tr>`;
  }

  /* TRANSACTION LEDGER */

  async function loadLedger() {
    const data = await post("getAuditorLedger");
    ledger = rowsFrom(data, ["ledger", "records", "transactions"]);
    renderLedger();
    renderRecentLedger();
  }

  function renderLedger() {
    const query = $("ledgerSearch").value.trim().toLowerCase();
    const statusFilter = $("ledgerStatus").value.toLowerCase();

    const filtered = ledger.filter(row => {
      const status = String(
        row.paymentStatus || row.status || ""
      ).toLowerCase();

      const searchText = [
        row.referenceId,
        row.memberId,
        row.memberName,
        row.category,
        row.contributionYear
      ].join(" ").toLowerCase();

      const statusMatches =
        !statusFilter ||
        (statusFilter === "pending"
          ? status.includes("pending")
          : status.includes(statusFilter));

      return searchText.includes(query) && statusMatches;
    });

    $("ledgerRows").innerHTML = filtered.length
      ? filtered.map(row => {
          const receipt =
            row.receiptLink ||
            row.receiptPdfLink ||
            row.receiptUrl ||
            "";

          return `
            <tr>
              <td>${esc(row.paymentDate || row.date || row.submittedAt || "")}</td>
              <td>${esc(row.referenceId || "")}</td>
              <td>${esc(row.memberId || "")}</td>
              <td>${esc(row.memberName || "")}</td>
              <td>${esc(row.category || row.contributionYear || "")}</td>
              <td>${money(row.amount ?? row.paymentAmount)}</td>
              <td>${esc(row.paymentMode || "")}</td>
              <td class="${statusClass(row.paymentStatus || row.status)}">
                ${esc(row.paymentStatus || row.status || "")}
              </td>
              <td>
                ${receipt
                  ? `<a class="table-link" target="_blank" rel="noopener noreferrer" href="${esc(receipt)}">Open</a>`
                  : "—"}
              </td>
            </tr>
          `;
        }).join("")
      : `<tr><td colspan="9" class="empty-cell">No matching transactions found.</td></tr>`;
  }

  function renderRecentLedger() {
    $("recentLedger").innerHTML = ledger.slice(0, 5).map(row => `
      <tr>
        <td>${esc(row.paymentDate || row.date || row.submittedAt || "")}</td>
        <td>${esc(row.referenceId || "")}</td>
        <td>${esc(row.memberName || "")}</td>
        <td>${esc(row.category || row.contributionYear || "")}</td>
        <td>${money(row.amount ?? row.paymentAmount)}</td>
        <td class="${statusClass(row.paymentStatus || row.status)}">
          ${esc(row.paymentStatus || row.status || "")}
        </td>
      </tr>
    `).join("") ||
    `<tr><td colspan="6" class="empty-cell">No recent transactions found.</td></tr>`;
  }

  /* PERSONAL DUES AND PAYMENTS */

  function getDuesList() {
    const list = dues?.dues || dues?.items || [];

    if (Array.isArray(list)) return list;

    return Object.entries(list).map(([key, value]) => ({
      referenceId: key,
      ...value
    }));
  }

  function renderMyDues() {
    const list = getDuesList();

    const totalDue = Number(
      dues?.totalDue ??
      list.reduce((sum, item) => sum + Number(item.due ?? item.originalDue ?? 0), 0)
    );

    const totalPaid = Number(
      dues?.totalPaid ??
      list.reduce((sum, item) => sum + Number(item.paid ?? item.approvedPaid ?? 0), 0)
    );

    const totalOutstanding = Number(
      dues?.totalOutstanding ??
      list.reduce((sum, item) => sum + Number(item.outstanding || 0), 0)
    );

    $("myDue").textContent = money(totalDue);
    $("myPaid").textContent = money(totalPaid);
    $("myOutstanding").textContent = money(totalOutstanding);

    const select = $("dueReference");
    select.innerHTML = `<option value="">Select contribution due</option>`;

    list.filter(item => Number(item.outstanding || 0) > 0)
      .forEach(item => {
        const option = document.createElement("option");

        option.value = item.dueReferenceId || item.referenceId;
        option.textContent =
          `${item.label || item.category || "Contribution"} — Outstanding ${money(item.outstanding)}`;

        option.dataset.outstanding = String(item.outstanding);
        select.appendChild(option);
      });

    if (!select.options.length || select.options.length === 1) {
      select.innerHTML = `<option value="">No outstanding contribution available</option>`;
    }
  }

  function renderMyHistory() {
    const pending = history.filter(item =>
      String(item.paymentStatus || item.status || "")
        .toLowerCase()
        .includes("pending")
    ).length;

    $("myPending").textContent = String(pending);

    $("paymentRows").innerHTML = history.map(item => {
      const status = item.paymentStatus || item.status || "";
      const receipt = item.receiptLink || item.receiptUrl || "";
      const proof = item.proofLink || item.proofUrl || "";

      return `
        <tr>
          <td>${esc(item.paymentDate || item.date || item.submittedAt || "")}</td>
          <td>${esc(item.referenceId || "")}</td>
          <td>${esc(item.category || item.contributionYear || "")}</td>
          <td>${money(item.amount || item.paymentAmount)}</td>
          <td class="${statusClass(status)}">${esc(status)}</td>
          <td>
            ${receipt
              ? `<a class="table-link" target="_blank" rel="noopener noreferrer" href="${esc(receipt)}">Receipt</a>`
              : proof
                ? `<a class="table-link" target="_blank" rel="noopener noreferrer" href="${esc(proof)}">Proof</a>`
                : "—"}
          </td>
        </tr>
      `;
    }).join("") ||
    `<tr><td colspan="6" class="empty-cell">No payment records found.</td></tr>`;
  }

  function renderReceipts() {
    $("receiptRows").innerHTML = receipts.map(item => {
      const link = item.receiptLink || item.pdfLink || item.drivePdfLink || "";

      return `
        <tr>
          <td>${esc(item.receiptNumber || "")}</td>
          <td>${esc(item.paymentDate || item.date || "")}</td>
          <td>${esc(item.category || item.contributionYear || "")}</td>
          <td>${money(item.amount)}</td>
          <td>
            ${link
              ? `<a class="table-link" target="_blank" rel="noopener noreferrer" href="${esc(link)}">Open PDF</a>`
              : "—"}
          </td>
        </tr>
      `;
    }).join("") ||
    `<tr><td colspan="5" class="empty-cell">No official receipts are available yet.</td></tr>`;
  }

  async function loadDues() {
    dues = await post("getMemberDues");
    renderMyDues();
  }

  async function loadHistory() {
    const data = await post("getMyPaymentHistory");
    history = rowsFrom(data, ["history", "payments", "records"]);
    renderMyHistory();
  }

  async function loadReceipts() {
    const data = await post("getMyReceipts");
    receipts = rowsFrom(data, ["receipts", "records"]);
    renderReceipts();
  }

  async function refreshPersonalPayments() {
    try {
      await Promise.all([
        loadDues(),
        loadHistory(),
        loadReceipts()
      ]);
    } catch (error) {
      console.error("Personal payments:", error);
      toast(error.message);
    }
  }

  /* SUBMIT OWN PAYMENT */

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        resolve(String(reader.result).split(",")[1]);
      };

      reader.onerror = () => reject(new Error("Could not read the proof file."));

      reader.readAsDataURL(file);
    });
  }

  async function submitPayment(event) {
    event.preventDefault();

    const button = $("submitPayment");
    const file = $("paymentProof").files[0];
    const selected = $("dueReference").selectedOptions[0];

    const amount = Number($("paymentAmount").value);
    const paymentDate = $("paymentDate").value;
    const paymentMode = $("paymentMode").value;

    if (!selected?.value) {
      toast("Please select a contribution due.");
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      toast("Enter a valid payment amount.");
      return;
    }

    const outstanding = Number(selected.dataset.outstanding || 0);

    if (amount > outstanding) {
      toast("Amount cannot exceed the selected outstanding balance.");
      return;
    }

    if (!paymentDate || !paymentMode) {
      toast("Complete all required payment details.");
      return;
    }

    if (!file) {
      toast("Please select payment proof.");
      return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast("Use JPG, PNG or WEBP proof.");
      return;
    }

    if (file.size > 4 * 1024 * 1024) {
      toast("Payment proof must be 4 MB or smaller.");
      return;
    }

    button.disabled = true;
    button.textContent = "Submitting…";

    try {
      const base64 = await fileToBase64(file);

      const result = await post("submitMemberPayment", {
        dueReferenceId: selected.value,
        amount,
        paymentDate,
        paymentMode,
        proof: {
          base64,
          name: file.name,
          mimeType: file.type
        }
      });

      toast(result.message || "Payment submitted for verification.");

      $("paymentForm").reset();

      $("paymentDate").value = new Date(
        Date.now() - new Date().getTimezoneOffset() * 60000
      ).toISOString().slice(0, 10);

      await refreshPersonalPayments();

    } catch (error) {
      console.error("Payment submission:", error);
      toast(error.message);
    } finally {
      button.disabled = false;
      button.textContent = "Submit for verification";
    }
  }

  /* CSV EXPORTS */

  function downloadCSV(filename, data) {
    if (!data.length) {
      toast("No records available to export.");
      return;
    }

    const csv = data.map(row =>
      row.map(value =>
        `"${String(value ?? "").replace(/"/g, '""')}"`
      ).join(",")
    ).join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;
    link.click();

    URL.revokeObjectURL(url);
  }

  function exportMembers() {
    downloadCSV("Auditor_Member_Financials.csv", [
      ["Member ID", "Member Name", "Total Due", "Approved Paid", "Outstanding"],
      ...members.map(item => [
        item.memberId,
        item.memberName || item.name,
        item.totalDue ?? item.due,
        item.totalPaid ?? item.approvedPaid ?? item.paid,
        item.totalOutstanding ?? item.outstanding
      ])
    ]);
  }

  function exportLedger() {
    downloadCSV("Auditor_Transaction_Ledger.csv", [
      ["Date", "Reference", "Member ID", "Member Name", "Contribution", "Amount", "Mode", "Status"],
      ...ledger.map(item => [
        item.paymentDate || item.date || item.submittedAt,
        item.referenceId,
        item.memberId,
        item.memberName,
        item.category || item.contributionYear,
        item.amount ?? item.paymentAmount,
        item.paymentMode,
        item.paymentStatus || item.status
      ])
    ]);
  }

  /* EVENT LISTENERS */

  function wireEvents() {
    document.querySelectorAll("[data-section]").forEach(button => {
      button.addEventListener("click", () => {
        showSection(button.dataset.section);
      });
    });

    document.querySelectorAll("[data-go]").forEach(button => {
      button.addEventListener("click", () => {
        showSection(button.dataset.go);
      });
    });

    $("menuButton").addEventListener("click", () => {
      $("sidebar").classList.add("mobile-open");
      $("sidebarOverlay").classList.add("show");
    });

    $("closeSidebar").addEventListener("click", () => {
      $("sidebar").classList.remove("mobile-open");
      $("sidebarOverlay").classList.remove("show");
    });

    $("sidebarOverlay").addEventListener("click", () => {
      $("sidebar").classList.remove("mobile-open");
      $("sidebarOverlay").classList.remove("show");
    });

    $("memberSearch").addEventListener("input", renderMembers);
    $("ledgerSearch").addEventListener("input", renderLedger);
    $("ledgerStatus").addEventListener("change", renderLedger);

    $("refreshOverview").addEventListener("click", async () => {
      try {
        await loadOverview();
        toast("Financial overview refreshed.");
      } catch (error) {
        toast(error.message);
      }
    });

    $("refreshMembers").addEventListener("click", async () => {
      try {
        await loadMembers();
        toast("Member records refreshed.");
      } catch (error) {
        toast(error.message);
      }
    });

    $("refreshLedger").addEventListener("click", async () => {
      try {
        await loadLedger();
        toast("Transaction ledger refreshed.");
      } catch (error) {
        toast(error.message);
      }
    });

    $("refreshPayments").addEventListener("click", refreshPersonalPayments);
    $("refreshReceipts").addEventListener("click", loadReceipts);

    $("paymentForm").addEventListener("submit", submitPayment);

    $("dueReference").addEventListener("change", () => {
      const selected = $("dueReference").selectedOptions[0];
      $("paymentAmount").max = selected?.dataset.outstanding || "";
    });

    $("exportMembers").addEventListener("click", exportMembers);
    $("exportLedger").addEventListener("click", exportLedger);

    $("logoutBtn").addEventListener("click", async () => {
      try {
        await firebase.auth().signOut();
        location.replace(LOGIN_URL);
      } catch (error) {
        toast("Unable to sign out: " + error.message);
      }
    });
  }

  /* INITIALIZATION */

  async function start() {
    if (!firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }

    $("todayLabel").textContent = new Date().toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });

    $("paymentDate").value = new Date(
      Date.now() - new Date().getTimezoneOffset() * 60000
    ).toISOString().slice(0, 10);

    wireEvents();

    firebase.auth().onAuthStateChanged(async user => {
      if (!user) {
        location.replace(LOGIN_URL);
        return;
      }

      currentUser = user;

      try {
        await verifyAuditor();

        const results = await Promise.allSettled([
          loadOverview(),
          loadMembers(),
          loadLedger()
        ]);

        results.forEach((result, index) => {
          if (result.status === "rejected") {
            console.error("Auditor data loading error:", index, result.reason);
          }
        });

        // Personal records load when the Auditor opens My Payments.
        showSection("home");

      } catch (error) {
        console.error("Auditor initialization:", error);
        toast(error.message);
      }
    });
  }

  start();
})();
