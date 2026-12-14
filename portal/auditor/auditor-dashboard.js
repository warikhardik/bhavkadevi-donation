
/* Auditor Dashboard
   Existing audit features + personal payment/profile.
   Committee financial records remain read-only.
*/
(() => {
  "use strict";

  const API_URL = "https://script.google.com/macros/s/AKfycbwp-Z01PRLhYjuiEpd6BJU7oPb2Dvq8mtl73SroAi8fU-89WYRPc7XrEb3ij2GmhH8/exec";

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
  let overview = {};
  let members = [];
  let ledger = [];

  let myDues = [];
  let myHistory = [];
  let myReceipts = [];
  let selectedDue = null;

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

  function toast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    setTimeout(() => el.classList.remove("show"), 3200);
  }

  async function post(action, extra = {}) {
    const res = await fetch(API_URL, {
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

    const data = await res.json();

    if (!res.ok || data.success === false || data.error) {
      throw new Error(data.error || data.message || "Request failed");
    }

    return data.data ?? data;
  }

  function rows(id, html, emptyCols, emptyText = "No records found.") {
    $(id).innerHTML =
      html ||
      `<tr><td colspan="${emptyCols}" class="empty-cell">${emptyText}</td></tr>`;
  }

  function statusClass(s) {
    s = String(s || "").toLowerCase();

    if (s.includes("approv")) return "status-approved";
    if (s.includes("reject")) return "status-rejected";

    return "status-pending";
  }

  function downloadCsv(name, data) {
    if (!data.length) {
      toast("No records to export.");
      return;
    }

    const keys = Object.keys(data[0]);

    const csv = [
      keys.join(","),
      ...data.map(r =>
        keys.map(k =>
          `"${String(r[k] ?? "").replace(/"/g, '""')}"`
        ).join(",")
      )
    ].join("\r\n");

    const a = document.createElement("a");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" })
    );

    a.href = url;
    a.download = name;
    a.click();

    URL.revokeObjectURL(url);
  }

  function safeLink(url, label) {
    if (!url) return "—";

    try {
      const parsed = new URL(url);

      if (!["https:", "http:"].includes(parsed.protocol)) {
        return "—";
      }

      return `<a class="table-link" target="_blank" rel="noopener noreferrer" href="${esc(parsed.href)}">${esc(label)}</a>`;
    } catch {
      return "—";
    }
  }

  // =====================================================
  // EXISTING FINANCIAL OVERVIEW
  // =====================================================

  async function loadOverview() {
    const d = await post("getAuditorFinancialOverview");

    overview = d.overview || d;

    $("totalMembers").textContent =
      Number(overview.totalMembers || 0).toLocaleString("en-IN");

    $("totalDue").textContent = money(overview.totalDue);
    $("totalPaid").textContent = money(overview.totalPaid);
    $("totalOutstanding").textContent =
      money(overview.totalOutstanding);

    const s = overview.categories || overview.summary || {};

    const entries = Array.isArray(s)
      ? s
      : Object.entries(s).map(([name, v]) => ({
          name,
          ...v
        }));

    rows(
      "summaryRows",
      entries.map(x => `
        <tr>
          <td>${esc(x.name || x.category || "")}</td>
          <td class="money">${money(x.due)}</td>
          <td class="money">${money(x.paid)}</td>
          <td class="money">${money(x.outstanding)}</td>
        </tr>
      `).join(""),
      4,
      "No summary available."
    );
  }

  // =====================================================
  // EXISTING MEMBER RECORDS
  // =====================================================

  async function loadMembers() {
    const d = await post("getAuditorMemberRecords");

    members = d.members || d.records || [];

    renderMembers();
  }

  function renderMembers() {
    const q = $("memberSearch").value.trim().toLowerCase();
    const f = $("memberFilter").value;

    const list = members.filter(m => {
      const text =
        `${m.memberName || m.name || ""} ${m.memberId || ""}`.toLowerCase();

      const out = Number(
        m.totalOutstanding ?? m.outstanding ?? 0
      );

      return (
        (!q || text.includes(q)) &&
        (
          f === "all" ||
          (f === "outstanding" && out > 0) ||
          (f === "clear" && out <= 0)
        )
      );
    });

    rows(
      "memberRows",
      list.map(m => `
        <tr>
          <td>${esc(m.memberId)}</td>
          <td>${esc(m.memberName || m.name)}</td>
          <td>${money(m.due2025 ?? m["2025 Due"])}</td>
          <td>${money(m.paid2025 ?? m["2025 Paid"])}</td>
          <td>${money(m.due2026 ?? m["2026 Due"])}</td>
          <td>${money(m.paid2026 ?? m["2026 Paid"])}</td>
          <td>${money(m.specialDue ?? m["Special Due"])}</td>
          <td>${money(m.specialPaid ?? m["Special Paid"])}</td>
          <td><strong>${money(m.totalOutstanding ?? m["Total Outstanding"])}</strong></td>
        </tr>
      `).join(""),
      9
    );
  }

  // =====================================================
  // EXISTING PAYMENT LEDGER
  // =====================================================

  async function loadLedger() {
    const d = await post("getAuditorLedger");

    ledger = d.ledger || d.records || [];

    renderLedger();
  }

  function renderLedger() {
    const q = $("ledgerSearch").value.trim().toLowerCase();
    const y = $("ledgerYear").value;
    const s = $("ledgerStatus").value;

    const list = ledger.filter(r => {
      const hay =
        `${r.referenceId || r.reference || ""} ${r.memberName || ""} ${r.memberId || ""} ${r.receiptNumber || ""}`.toLowerCase();

      const year = String(
        r.contributionYear || r.year || ""
      );

      return (
        (!q || hay.includes(q)) &&
        (y === "all" || year === y) &&
        (
          s === "all" ||
          String(r.paymentStatus || r.status || "") === s
        )
      );
    });

    rows(
      "ledgerRows",
      list.map(r => {
        const proof = r.proofLink || r.proofUrl;
        const receipt = r.receiptLink || r.receiptUrl;

        return `
          <tr>
            <td>${esc(r.paymentDate || r.date || "")}</td>
            <td>${esc(r.referenceId || r.reference || "")}</td>
            <td>${esc(r.memberName || r.memberId || "")}</td>
            <td>${esc(r.contributionYear || r.year || "")}</td>
            <td>${esc(r.category || "")}</td>
            <td>${money(r.amount ?? r.paymentAmount)}</td>
            <td>${esc(r.paymentMode || r.mode || "")}</td>
            <td class="${statusClass(r.paymentStatus || r.status)}">
              ${esc(r.paymentStatus || r.status || "")}
            </td>
            <td>
              ${receipt
                ? safeLink(receipt, "Receipt")
                : safeLink(proof, "Proof")}
            </td>
          </tr>
        `;
      }).join(""),
      9
    );
  }

  // =====================================================
  // NEW: PERSONAL PAYMENT ACCOUNT
  // =====================================================

  async function loadMyDues() {
    const d = await post("getMemberDues");

    myDues = d.dues || [];

    $("myTotalDue").textContent = money(d.totalDue);
    $("myTotalPaid").textContent = money(d.totalPaid);
    $("myOutstanding").textContent = money(d.totalOutstanding);

    rows(
      "myDuesRows",
      myDues.map(x => `
        <tr>
          <td>${esc(x.category || x.label || "")}</td>
          <td>${esc(x.contributionYear || "")}</td>
          <td class="money">${money(x.originalDue ?? x.due)}</td>
          <td class="money">${money(x.approvedPayments ?? x.paid)}</td>
          <td class="money"><strong>${money(x.outstanding)}</strong></td>
        </tr>
      `).join(""),
      5,
      "No contribution dues found."
    );

    populateDueOptions();
  }

  function populateDueOptions() {
    const select = $("myDueReference");
    const previous = select.value;

    select.innerHTML =
      '<option value="">Select contribution</option>';

    myDues.forEach((d, index) => {
      const outstanding = Number(d.outstanding || 0);

      if (outstanding <= 0) return;

      const reference =
        d.dueReferenceId || d.referenceId || "";

      if (!reference) return;

      const label =
        d.label ||
        `${d.category || "Contribution"} - ${d.contributionYear || ""}`;

      const option = document.createElement("option");

      option.value = reference;
      option.textContent = `${label} | Outstanding: ${money(outstanding)}`;
      option.dataset.index = index;

      select.appendChild(option);
    });

    if ([...select.options].some(o => o.value === previous)) {
      select.value = previous;
      updateSelectedDue();
    } else {
      selectedDue = null;
      $("myAmountHint").textContent =
        select.options.length > 1
          ? "Select a contribution to view its outstanding balance."
          : "No outstanding contribution is available.";
    }
  }

  function updateSelectedDue() {
    const reference = $("myDueReference").value;

    selectedDue = myDues.find(d =>
      String(d.dueReferenceId || d.referenceId || "") === reference
    ) || null;

    if (!selectedDue) {
      $("myPaymentAmount").removeAttribute("max");
      $("myAmountHint").textContent = "Select a contribution first.";
      return;
    }

    const outstanding = Number(selectedDue.outstanding || 0);

    $("myPaymentAmount").max = outstanding;

    $("myAmountHint").textContent =
      `Outstanding amount: ${money(outstanding)}. Partial payments are allowed.`;
  }

  async function loadMyHistory() {
    const d = await post("getMyPaymentHistory");

    myHistory = d.history || [];

    rows(
      "myHistoryRows",
      myHistory.map(r => {
        const receipt = r.receiptLink;
        const proof = r.proofLink;

        return `
          <tr>
            <td>${esc(r.paymentDate || r.submittedAt || "")}</td>
            <td>${esc(r.referenceId || "")}</td>
            <td>${esc(`${r.category || ""} ${r.contributionYear || ""}`)}</td>
            <td class="money">${money(r.amount)}</td>
            <td>${esc(r.paymentMode || "")}</td>
            <td class="${statusClass(r.paymentStatus)}">${esc(r.paymentStatus || "")}</td>
            <td>
              ${receipt
                ? safeLink(receipt, "Receipt")
                : safeLink(proof, "Proof")}
            </td>
          </tr>
        `;
      }).join(""),
      7,
      "No personal payment submissions found."
    );
  }

  async function loadMyReceipts() {
    const d = await post("getMyReceipts");

    myReceipts = d.receipts || [];

    rows(
      "myReceiptRows",
      myReceipts.map(r => `
        <tr>
          <td>${esc(r.receiptNumber || "")}</td>
          <td>${esc(r.paymentDate || r.generatedAt || "")}</td>
          <td>${esc(`${r.category || ""} ${r.contributionYear || ""}`)}</td>
          <td class="money">${money(r.amount)}</td>
          <td>${safeLink(r.receiptLink, "View Receipt")}</td>
        </tr>
      `).join(""),
      5,
      "No official receipts generated yet."
    );
  }

  async function loadMyPayments() {
    try {
      await Promise.all([
        loadMyDues(),
        loadMyHistory(),
        loadMyReceipts()
      ]);
    } catch (e) {
      console.error("Personal payment loading error:", e);
      toast(e.message);
    }
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        const result = String(reader.result || "");
        resolve(result.split(",")[1] || "");
      };

      reader.onerror = () =>
        reject(new Error("Unable to read payment proof."));

      reader.readAsDataURL(file);
    });
  }

  async function submitMyPayment(event) {
    event.preventDefault();

    const button = $("submitMyPayment");
    const message = $("myPaymentMessage");

    message.textContent = "";
    message.classList.remove("error");

    if (!selectedDue) {
      toast("Please select a contribution.");
      return;
    }

    const amount = Number($("myPaymentAmount").value);
    const outstanding = Number(selectedDue.outstanding || 0);
    const date = $("myPaymentDate").value;
    const mode = $("myPaymentMode").value;
    const file = $("myPaymentProof").files[0];

    if (!Number.isFinite(amount) || amount <= 0) {
      toast("Enter a valid payment amount.");
      return;
    }

    if (amount > outstanding) {
      toast("Amount cannot exceed the outstanding balance.");
      return;
    }

    if (!date || !mode || !file) {
      toast("Please complete all payment fields.");
      return;
    }

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {
      toast("Only JPG, PNG and WEBP images are allowed.");
      return;
    }

    if (file.size > 4 * 1024 * 1024) {
      toast("Payment proof must be within 4 MB.");
      return;
    }

    try {
      button.disabled = true;
      button.textContent = "Submitting...";
      message.textContent = "Uploading payment proof...";

      const proofBase64 = await fileToBase64(file);

      const result = await post("submitMemberPayment", {
        dueReferenceId:
          selectedDue.dueReferenceId || selectedDue.referenceId,
        amount,
        paymentMode: mode,
        paymentDate: date,
        proofBase64,
        proofMimeType: file.type,
        proofFileName: file.name
      });

      message.textContent =
        "Payment submitted successfully. Awaiting verification.";

      toast("Payment submitted successfully.");

      $("myPaymentForm").reset();
      $("myPaymentDate").value =
        new Date().toLocaleDateString("en-CA");

      selectedDue = null;

      await loadMyPayments();

      if (result.referenceId) {
        message.textContent =
          `Submitted successfully. Reference: ${result.referenceId}`;
      }

    } catch (e) {
      console.error("Payment submission error:", e);

      message.textContent = e.message;
      message.classList.add("error");

      toast(e.message);

    } finally {
      button.disabled = false;
      button.textContent = "Submit Payment";
    }
  }

  // =====================================================
  // NEW: MY PROFILE
  // =====================================================

  function renderMyProfile(d = {}) {
    const name =
      d.memberName ||
      d.name ||
      user?.displayName ||
      "Auditor";

    const memberId =
      d.memberId ||
      d.permanentMemberId ||
      "Not linked";

    const email =
      d.email ||
      d.emailAddress ||
      user?.email ||
      "—";

    const role =
      Array.isArray(d.roles)
        ? d.roles.join(", ")
        : d.role || "Auditor";

    $("myProfileName").textContent = name;
    $("myProfileMemberName").textContent = name;
    $("myProfileMemberId").textContent = memberId;
    $("myProfileEmail").textContent = email;
    $("myProfileRole").textContent = role;
    $("myProfileUid").textContent = user?.uid || "—";

    $("myProfileAvatar").textContent =
      name.slice(0, 2).toUpperCase();
  }

  async function loadMyProfile() {
    // getMemberDues returns the authenticated member's
    // registered membership details and personal dues.
    const d = await post("getMemberDues");

    renderMyProfile(d);
  }

  // =====================================================
  // EXISTING NAVIGATION
  // =====================================================

  function showSection(name) {
    document.querySelectorAll(".page-section").forEach(x => {
      x.classList.toggle(
        "active",
        x.id === `section-${name}`
      );
    });

    document.querySelectorAll(".nav-link[data-section]").forEach(x => {
      x.classList.toggle(
        "active",
        x.dataset.section === name
      );
    });

    $("sidebar").classList.remove("mobile-open");
    $("sidebarOverlay").classList.remove("show");

    if (name === "myPayments") {
      loadMyPayments();
    }

    if (name === "myProfile") {
      loadMyProfile().catch(e => toast(e.message));
    }
  }

  async function refreshAll() {
    try {
      await Promise.all([
        loadOverview(),
        loadMembers(),
        loadLedger()
      ]);
    } catch (e) {
      toast(e.message);
      console.error(e);
    }
  }

  // =====================================================
  // EVENT LISTENERS
  // =====================================================

  function wire() {
    document.querySelectorAll("[data-section]").forEach(b => {
      b.addEventListener("click", () => {
        showSection(b.dataset.section);
      });
    });

    $("memberSearch").addEventListener("input", renderMembers);
    $("memberFilter").addEventListener("change", renderMembers);

    ["ledgerSearch", "ledgerYear", "ledgerStatus"].forEach(id => {
      $(id).addEventListener(
        id === "ledgerSearch" ? "input" : "change",
        renderLedger
      );
    });

    $("refreshOverview").addEventListener("click", refreshAll);

    $("exportMembers").addEventListener("click", () => {
      downloadCsv("auditor-member-records.csv", members);
    });

    $("exportLedger").addEventListener("click", () => {
      downloadCsv("auditor-payment-ledger.csv", ledger);
    });

    $("myDueReference").addEventListener(
      "change",
      updateSelectedDue
    );

    $("myPaymentForm").addEventListener(
      "submit",
      submitMyPayment
    );

    $("refreshMyPayments").addEventListener(
      "click",
      loadMyPayments
    );

    $("refreshMyProfile").addEventListener(
      "click",
      () => loadMyProfile().catch(e => toast(e.message))
    );

    $("myPaymentDate").value =
      new Date().toLocaleDateString("en-CA");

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

  // =====================================================
  // AUTHENTICATION AND INITIALIZATION
  // =====================================================

  async function start() {
    if (!firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }

    $("todayLabel").textContent =
      new Date().toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric"
      });

    wire();

    firebase.auth().onAuthStateChanged(async u => {
      if (!u) {
        location.replace("../../committee-login.html");
        return;
      }

      try {
        user = u;
        token = await u.getIdToken(true);

        const name = u.displayName || "Auditor";

        $("profileName").textContent = name;
        $("profileEmail").textContent = u.email || "";
        $("avatar").textContent =
          name.slice(0, 2).toUpperCase();

        renderMyProfile();

        await refreshAll();

      } catch (e) {
        toast(e.message);
        console.error(e);
      }
    });
  }

  start();
})();
