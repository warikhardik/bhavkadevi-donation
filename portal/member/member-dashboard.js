
/* Member Dashboard
   Personal dues, payment submission, payment history,
   receipts and profile.
*/

(() => {
  "use strict";

  const API_URL =
    "https://script.google.com/macros/s/AKfycbwp-Z01PRLhYjuiEpd6BJU7oPb2Dvq8mtl73SroAi8fU-89WYRPc7XrEb3ij2GmhH8/exec";

  const firebaseConfig = {
    apiKey: "AIzaSyAcXSxClYgRLycyrnI-swlPQ1t1yIdFUzY",
    authDomain: "bhavkadevi-committee-portal.firebaseapp.com",
    projectId: "bhavkadevi-committee-portal",
    storageBucket: "bhavkadevi-committee-portal.firebasestorage.app",
    messagingSenderId: "220016694565",
    appId: "1:220016694565:web:ea3b30fbc850265eef76cc"
  };

  const $ = id => document.getElementById(id);

  let user = null;
  let token = "";

  let duesData = {};
  let dues = [];
  let history = [];
  let receipts = [];

  const money = n =>
    "₹" + Number(n || 0).toLocaleString("en-IN", {
      maximumFractionDigits: 2
    });

  const esc = s =>
    String(s ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));

  function toast(message) {
    const el = $("toast");

    el.textContent = message;
    el.classList.add("show");

    setTimeout(() => {
      el.classList.remove("show");
    }, 3200);
  }

  async function post(action, extra = {}) {
    if (!user) {
      throw new Error("Please sign in again.");
    }

    token = await user.getIdToken();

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

    if (
      !response.ok ||
      result.success === false ||
      result.error
    ) {
      throw new Error(
        result.error ||
        result.message ||
        "Request failed."
      );
    }

    return result.data ?? result;
  }

  function rows(id, html, columns, emptyText = "No records found.") {
    $(id).innerHTML =
      html ||
      `<tr><td colspan="${columns}" class="empty-cell">${esc(emptyText)}</td></tr>`;
  }

  function statusClass(status) {
    const s = String(status || "").toLowerCase();

    if (s.includes("approv")) return "status-approved";
    if (s.includes("reject")) return "status-rejected";

    return "status-pending";
  }

  function getArray(value) {
    if (Array.isArray(value)) return value;

    if (value && typeof value === "object") {
      return Object.entries(value).map(([key, item]) => ({
        referenceId: key,
        ...(typeof item === "object" && item !== null
          ? item
          : { amount: item })
      }));
    }

    return [];
  }

  // ==========================================
  // DUE FIELD HELPERS
  // ==========================================

  function dueReference(item) {
    return (
      item.dueReferenceId ||
      item.referenceId ||
      item.id ||
      ""
    );
  }

  function dueOriginal(item) {
    return Number(
      item.originalDue ??
      item.due ??
      item.dueAmount ??
      item.amount ??
      0
    );
  }

  function duePaid(item) {
    return Number(
      item.approvedPayments ??
      item.paid ??
      item.approvedPaid ??
      0
    );
  }

  function dueOutstanding(item) {
    return Number(
      item.outstanding ??
      item.balance ??
      Math.max(0, dueOriginal(item) - duePaid(item))
    );
  }

  function dueYear(item) {
    return (
      item.contributionYear ||
      item.year ||
      ""
    );
  }

  function dueCategory(item) {
    return (
      item.category ||
      item.label ||
      item.name ||
      "Contribution"
    );
  }

  function dueLabel(item) {
    const year = dueYear(item);
    return `${dueCategory(item)} ${year ? "(" + year + ")" : ""} — ${money(dueOutstanding(item))}`;
  }

  // ==========================================
  // PROFILE
  // ==========================================

  function renderProfile() {
    const member = duesData.member || {};

    const name =
      duesData.memberName ||
      member.memberName ||
      member.name ||
      user?.displayName ||
      "Member";

    const memberId =
      duesData.memberId ||
      member.memberId ||
      "Not available";

    $("myProfileName").textContent = name;
    $("myProfileEmail").textContent = user?.email || "—";
    $("myProfileMemberId").textContent = memberId;

    const roles = duesData.roles;

    $("myProfileRole").textContent =
      Array.isArray(roles) && roles.length
        ? roles.join(", ")
        : "General Committee Member";

    $("myProfileStatus").textContent =
      user ? "Authenticated" : "Not authenticated";

    $("profileName").textContent = name;
    $("profileEmail").textContent = user?.email || "";
    $("welcomeName").textContent = name;

    $("avatar").textContent =
      name.slice(0, 2).toUpperCase();
  }

  // ==========================================
  // LOAD DUES
  // ==========================================

  async function loadDues() {
    const data = await post("getMemberDues");

    duesData = data;
    dues = getArray(data.dues);

    $("totalDue").textContent = money(data.totalDue);
    $("totalPaid").textContent = money(data.totalPaid);
    $("totalOutstanding").textContent =
      money(data.totalOutstanding);

    renderProfile();
    renderDueSummary();
    renderContributionTable();
    renderDueOptions();
  }

  function renderDueSummary() {
    rows(
      "summaryRows",
      dues.map(item => `
        <tr>
          <td>${esc(dueCategory(item))} ${esc(dueYear(item))}</td>
          <td class="money">${money(dueOriginal(item))}</td>
          <td class="money">${money(duePaid(item))}</td>
          <td class="money"><strong>${money(dueOutstanding(item))}</strong></td>
        </tr>
      `).join(""),
      4,
      "No contribution details available."
    );
  }

  function renderContributionTable() {
    rows(
      "contributionRows",
      dues.map(item => {
        const outstanding = dueOutstanding(item);

        return `
          <tr>
            <td>${esc(dueCategory(item))}</td>
            <td>${esc(dueYear(item))}</td>
            <td class="money">${money(dueOriginal(item))}</td>
            <td class="money">${money(duePaid(item))}</td>
            <td class="money"><strong>${money(outstanding)}</strong></td>
            <td class="${outstanding > 0 ? "status-pending" : "status-approved"}">
              ${outstanding > 0 ? "Outstanding" : "Clear"}
            </td>
          </tr>
        `;
      }).join(""),
      6,
      "No contribution records available."
    );
  }

  function renderDueOptions() {
    const select = $("dueReference");
    const previousValue = select.value;

    const payableDues = dues.filter(item =>
      dueReference(item) && dueOutstanding(item) > 0
    );

    if (!payableDues.length) {
      select.innerHTML =
        `<option value="">No outstanding dues available</option>`;

      return;
    }

    select.innerHTML =
      `<option value="">Select your contribution</option>` +
      payableDues.map(item => `
        <option
          value="${esc(dueReference(item))}"
          data-amount="${dueOutstanding(item)}"
        >
          ${esc(dueLabel(item))}
        </option>
      `).join("");

    if (previousValue) {
      select.value = previousValue;
    }
  }

  // ==========================================
  // PAYMENT HISTORY
  // ==========================================

  async function loadHistory() {
    // Supports the existing Member endpoint and its alias.
    const data = await post("getMemberPaymentHistory");

    history = getArray(
      data.history ||
      data.records ||
      data.payments
    );

    renderHistory();

    const pending = history.filter(item => {
      const status = String(
        item.paymentStatus || item.status || ""
      ).toLowerCase();

      return status.includes("pending");
    }).length;

    $("pendingPayments").textContent =
      pending.toLocaleString("en-IN");
  }

  function renderHistory() {
    const query = $("historySearch").value.trim().toLowerCase();
    const selectedStatus = $("historyStatus").value;

    const filtered = history.filter(item => {
      const reference =
        item.referenceId || item.reference || "";

      const category = item.category || "";

      const searchText =
        `${reference} ${category} ${item.contributionYear || item.year || ""}`
          .toLowerCase();

      const status =
        item.paymentStatus || item.status || "";

      return (
        (!query || searchText.includes(query)) &&
        (
          selectedStatus === "all" ||
          String(status) === selectedStatus
        )
      );
    });

    rows(
      "historyRows",
      filtered.map(item => `
        <tr>
          <td>${esc(item.paymentDate || item.date || item.submittedAt || "")}</td>
          <td>${esc(item.referenceId || item.reference || "")}</td>
          <td>${esc(item.contributionYear || item.year || "")}</td>
          <td>${esc(item.category || "")}</td>
          <td class="money">${money(item.amount ?? item.paymentAmount)}</td>
          <td>${esc(item.paymentMode || item.mode || "")}</td>
          <td class="${statusClass(item.paymentStatus || item.status)}">
            ${esc(item.paymentStatus || item.status || "Pending")}
          </td>
        </tr>
      `).join(""),
      7,
      "No payment history found."
    );
  }

  // ==========================================
  // RECEIPTS
  // ==========================================

  async function loadReceipts() {
    const data = await post("getMemberReceipts");

    receipts = getArray(
      data.receipts ||
      data.records
    );

    renderReceipts();
  }

  function renderReceipts() {
    rows(
      "receiptRows",
      receipts.map(item => {
        const link =
          item.receiptLink ||
          item.drivePdfLink ||
          item.pdfLink ||
          item.url ||
          "";

        return `
          <tr>
            <td>${esc(item.receiptNumber || "")}</td>
            <td>${esc(item.paymentDate || item.date || "")}</td>
            <td>${esc(item.contributionYear || item.year || "")}</td>
            <td>${esc(item.category || "")}</td>
            <td class="money">${money(item.amount)}</td>
            <td>
              ${
                link
                  ? `<a class="table-link" href="${esc(link)}" target="_blank" rel="noopener">View Receipt</a>`
                  : "—"
              }
            </td>
          </tr>
        `;
      }).join(""),
      6,
      "No receipts available yet."
    );
  }

  // ==========================================
  // PAYMENT PROOF
  // ==========================================

  function readPaymentProof(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        const result = String(reader.result || "");

        resolve({
          base64: result.split(",")[1] || "",
          name: file.name,
          mimeType: file.type
        });
      };

      reader.onerror = () => {
        reject(new Error("Unable to read payment proof."));
      };

      reader.readAsDataURL(file);
    });
  }

  // ==========================================
  // SUBMIT PAYMENT
  // ==========================================

  async function submitPayment(event) {
    event.preventDefault();

    const dueReferenceId = $("dueReference").value;
    const amount = Number($("paymentAmount").value);
    const paymentDate = $("paymentDate").value;
    const paymentMode = $("paymentMode").value;
    const file = $("paymentProof").files[0];

    if (!dueReferenceId) {
      toast("Please select your contribution.");
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      toast("Please enter a valid payment amount.");
      return;
    }

    if (!paymentDate || !paymentMode) {
      toast("Please complete all required payment details.");
      return;
    }

    const selectedDue = dues.find(
      item => dueReference(item) === dueReferenceId
    );

    if (!selectedDue) {
      toast("Selected contribution could not be verified. Refresh your dues.");
      return;
    }

    if (amount > dueOutstanding(selectedDue)) {
      toast("Payment amount cannot exceed the outstanding balance.");
      return;
    }

    if (file) {
      const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp"
      ];

      if (!allowedTypes.includes(file.type)) {
        toast("Only JPG, PNG or WEBP proof images are allowed.");
        return;
      }

      if (file.size > 4 * 1024 * 1024) {
        toast("Payment proof must be 4 MB or smaller.");
        return;
      }
    }

    const button = $("submitPayment");

    button.disabled = true;
    button.textContent = "Submitting…";

    try {
      const payload = {
        dueReferenceId,
        amount,
        paymentDate,
        paymentMode
      };

      if (file) {
        payload.proof = await readPaymentProof(file);
      }

      const result = await post(
        "submitMemberPayment",
        payload
      );

      $("submissionResult").hidden = false;

      $("submissionReference").textContent =
        result.referenceId || result.reference || "Submitted";

      $("submissionStatus").textContent =
        result.status || "Pending Verification";

      $("submissionMessage").textContent =
        "Your payment details have been submitted successfully.";

      const receiptLink =
        result.temporaryReceiptLink ||
        result.receiptLink ||
        "";

      const receiptAnchor = $("temporaryReceiptLink");

      if (receiptLink) {
        receiptAnchor.href = receiptLink;
        receiptAnchor.hidden = false;
      } else {
        receiptAnchor.hidden = true;
      }

      toast("Payment submitted successfully.");

      $("paymentForm").reset();

      $("paymentDate").value =
        new Date().toISOString().slice(0, 10);

      await Promise.all([
        loadDues(),
        loadHistory(),
        loadReceipts()
      ]);

    } catch (error) {
      console.error("Payment submission error:", error);
      toast(error.message || "Payment submission failed.");

    } finally {
      button.disabled = false;
      button.textContent = "Submit Payment";
    }
  }

  // ==========================================
  // NAVIGATION
  // ==========================================

  function showSection(name) {
    document.querySelectorAll(".page-section").forEach(section => {
      section.classList.toggle(
        "active",
        section.id === `section-${name}`
      );
    });

    document.querySelectorAll(".nav-link[data-section]").forEach(link => {
      link.classList.toggle(
        "active",
        link.dataset.section === name
      );
    });

    $("sidebar").classList.remove("mobile-open");
    $("sidebarOverlay").classList.remove("show");
  }

  async function loadSectionData(section) {
    try {
      if (section === "overview" || section === "contributions") {
        await loadDues();
      }

      if (section === "payment") {
        await loadDues();
      }

      if (section === "history") {
        await loadHistory();
      }

      if (section === "receipts") {
        await loadReceipts();
      }

      if (section === "profile") {
        if (!duesData.memberId) {
          await loadDues();
        }

        renderProfile();
      }

    } catch (error) {
      console.error("Section loading error:", error);
      toast(error.message || "Unable to load this section.");
    }
  }

  // ==========================================
  // REFRESH
  // ==========================================

  async function refreshAll() {
    try {
      await Promise.all([
        loadDues(),
        loadHistory(),
        loadReceipts()
      ]);

    } catch (error) {
      console.error(error);
      toast(error.message || "Unable to refresh account.");
    }
  }

  // ==========================================
  // EVENTS
  // ==========================================

  function wire() {

    document.querySelectorAll("[data-section]").forEach(button => {
      button.addEventListener("click", async () => {
        const section = button.dataset.section;

        showSection(section);
        await loadSectionData(section);
      });
    });

    document.querySelectorAll("[data-go]").forEach(button => {
      button.addEventListener("click", async () => {
        const section = button.dataset.go;

        showSection(section);
        await loadSectionData(section);
      });
    });

    $("paymentForm").addEventListener(
      "submit",
      submitPayment
    );

    $("historySearch").addEventListener(
      "input",
      renderHistory
    );

    $("historyStatus").addEventListener(
      "change",
      renderHistory
    );

    $("dueReference").addEventListener("change", () => {
      const selected =
        $("dueReference").selectedOptions[0];

      if (!selected || !selected.value) return;

      const amount = Number(
        selected.dataset.amount || 0
      );

      if (amount > 0) {
        $("paymentAmount").value = amount;
      }
    });

    $("refreshOverview").addEventListener(
      "click",
      refreshAll
    );

    $("refreshContributions").addEventListener(
      "click",
      async () => {
        try {
          await loadDues();
          toast("Contribution details refreshed.");
        } catch (e) {
          toast(e.message);
        }
      }
    );

    $("refreshHistory").addEventListener(
      "click",
      async () => {
        try {
          await loadHistory();
          toast("Payment history refreshed.");
        } catch (e) {
          toast(e.message);
        }
      }
    );

    $("refreshReceipts").addEventListener(
      "click",
      async () => {
        try {
          await loadReceipts();
          toast("Receipts refreshed.");
        } catch (e) {
          toast(e.message);
        }
      }
    );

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

    $("logoutBtn").addEventListener("click", async () => {
      await firebase.auth().signOut();
      location.href = "../../committee-login.html";
    });
  }

  // ==========================================
  // START
  // ==========================================

  function start() {
    if (!firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }

    $("todayLabel").textContent =
      new Date().toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric"
      });

    $("paymentDate").value =
      new Date().toISOString().slice(0, 10);

    wire();

    firebase.auth().onAuthStateChanged(async currentUser => {

      if (!currentUser) {
        location.replace("../../committee-login.html");
        return;
      }

      try {
        user = currentUser;
        token = await user.getIdToken(true);

        const name = user.displayName || "Member";

        $("profileName").textContent = name;
        $("profileEmail").textContent = user.email || "";
        $("welcomeName").textContent = name;
        $("avatar").textContent =
          name.slice(0, 2).toUpperCase();

        await refreshAll();

      } catch (error) {
        console.error("Member dashboard startup error:", error);
        toast(error.message || "Unable to load member dashboard.");
      }
    });
  }

  start();

})();
