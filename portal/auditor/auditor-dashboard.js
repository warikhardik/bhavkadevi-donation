
/* Auditor Dashboard
   Financial audit access + personal payment and profile features.
   Requires the corresponding secure endpoints in Payments.gs and Member.gs.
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

  let overview = {};
  let members = [];
  let ledger = [];

  let myDuesData = {};
  let myDues = [];
  let myPaymentHistory = [];
  let myReceipts = [];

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

    setTimeout(() => {
      el.classList.remove("show");
    }, 3200);
  }

  async function post(action, extra = {}) {
    if (!user) {
      throw new Error("Please sign in again.");
    }

    // Refresh the Firebase token before each request.
    token = await user.getIdToken();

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
      throw new Error(
        data.error || data.message || "Request failed"
      );
    }

    return data.data ?? data;
  }

  function rows(id, html, emptyCols, emptyText = "No records found.") {
    $(id).innerHTML =
      html ||
      `<tr><td colspan="${emptyCols}" class="empty-cell">${esc(emptyText)}</td></tr>`;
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

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;"
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");

    a.href = url;
    a.download = name;
    a.click();

    URL.revokeObjectURL(url);
  }

  // ==========================================
  // FINANCIAL OVERVIEW
  // ==========================================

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

  // ==========================================
  // MEMBER RECORDS
  // ==========================================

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
          <td class="money">${money(m.due2025 ?? m["2025 Due"])}</td>
          <td class="money">${money(m.paid2025 ?? m["2025 Paid"])}</td>
          <td class="money">${money(m.due2026 ?? m["2026 Due"])}</td>
          <td class="money">${money(m.paid2026 ?? m["2026 Paid"])}</td>
          <td class="money">${money(m.specialDue ?? m["Special Due"])}</td>
          <td class="money">${money(m.specialPaid ?? m["Special Paid"])}</td>
          <td><strong>${money(m.totalOutstanding ?? m["Total Outstanding"])}</strong></td>
        </tr>
      `).join(""),
      9
    );
  }

  // ==========================================
  // PAYMENT LEDGER
  // ==========================================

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
        const receipt = r.receiptLink || r.receiptUrl;

        // Auditor ledger displays official receipts only.
        // It does not expose uploaded payment proof links.
        return `
          <tr>
            <td>${esc(r.paymentDate || r.date || "")}</td>
            <td>${esc(r.referenceId || r.reference || "")}</td>
            <td>${esc(r.memberName || r.memberId || "")}</td>
            <td>${esc(r.contributionYear || r.year || "")}</td>
            <td>${esc(r.category || "")}</td>
            <td class="money">${money(r.amount ?? r.paymentAmount)}</td>
            <td>${esc(r.paymentMode || r.mode || "")}</td>
            <td class="${statusClass(r.paymentStatus || r.status)}">
              ${esc(r.paymentStatus || r.status || "")}
            </td>
            <td>
              ${
                receipt
                  ? `<a class="table-link" target="_blank" rel="noopener" href="${esc(receipt)}">Receipt</a>`
                  : "—"
              }
            </td>
          </tr>
        `;
      }).join(""),
      9
    );
  }

  // ==========================================
  // PERSONAL DUES AND PAYMENTS
  // ==========================================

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

  function getDueReference(d) {
    return (
      d.dueReferenceId ||
      d.referenceId ||
      d.id ||
      ""
    );
  }

  function getDueAmount(d) {
    return Number(
      d.outstanding ??
      d.dueAmount ??
      d.amount ??
      d.balance ??
      0
    );
  }

  function getDueLabel(d) {
    const year = d.contributionYear || d.year || "";
    const category = d.category || d.name || "Contribution";

    return `${category} ${year ? "(" + year + ")" : ""} — ${money(getDueAmount(d))}`;
  }

  async function loadMyDues() {
    const d = await post("getMemberDues");

    myDuesData = d;
    myDues = getArray(d.dues);

    $("myTotalDue").textContent = money(d.totalDue);
    $("myTotalPaid").textContent = money(d.totalPaid);
    $("myTotalOutstanding").textContent =
      money(d.totalOutstanding);

    const select = $("myDueReference");
    const previousValue = select.value;

    if (!myDues.length) {
      select.innerHTML =
        `<option value="">No contribution dues available</option>`;

      return;
    }

    select.innerHTML =
      `<option value="">Select your contribution</option>` +
      myDues.map(item => {
        const reference = getDueReference(item);

        return `
          <option
            value="${esc(reference)}"
            data-amount="${getDueAmount(item)}"
          >
            ${esc(getDueLabel(item))}
          </option>
        `;
      }).join("");

    if (previousValue) {
      select.value = previousValue;
    }
  }

  async function loadMyPaymentHistory() {
    const d = await post("getMyPaymentHistory");

    myPaymentHistory = getArray(
      d.history || d.records || d.payments
    );

    rows(
      "myPaymentHistoryRows",
      myPaymentHistory.map(p => `
        <tr>
          <td>${esc(p.paymentDate || p.date || p.submittedAt || "")}</td>
          <td>${esc(p.referenceId || p.reference || "")}</td>
          <td>${esc(p.contributionYear || p.year || "")}</td>
          <td>${esc(p.category || "")}</td>
          <td class="money">${money(p.amount ?? p.paymentAmount)}</td>
          <td>${esc(p.paymentMode || p.mode || "")}</td>
          <td class="${statusClass(p.paymentStatus || p.status)}">
            ${esc(p.paymentStatus || p.status || "Pending")}
          </td>
        </tr>
      `).join(""),
      7,
      "No personal payment submissions found."
    );
  }

  async function loadMyReceipts() {
    const d = await post("getMyReceipts");

    myReceipts = getArray(
      d.receipts || d.records
    );

    rows(
      "myReceiptRows",
      myReceipts.map(r => {
        const link =
          r.receiptLink ||
          r.drivePdfLink ||
          r.pdfLink ||
          r.url ||
          "";

        return `
          <tr>
            <td>${esc(r.receiptNumber || "")}</td>
            <td>${esc(r.paymentDate || r.date || "")}</td>
            <td>${esc(r.contributionYear || r.year || "")}</td>
            <td>${esc(r.category || "")}</td>
            <td class="money">${money(r.amount)}</td>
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

  function loadMyProfile() {
    const memberId =
      myDuesData.memberId ||
      myDuesData.member?.memberId ||
      "Not available";

    const name =
      myDuesData.memberName ||
      myDuesData.member?.memberName ||
      user?.displayName ||
      "Auditor";

    $("myProfileName").textContent = name;
    $("myProfileEmail").textContent = user?.email || "—";
    $("myProfileMemberId").textContent = memberId;

    const roles = myDuesData.roles;

    $("myProfileRole").textContent =
      Array.isArray(roles) && roles.length
        ? roles.join(", ")
        : "Auditor";

    $("myProfileStatus").textContent =
      user ? "Authenticated" : "Not authenticated";
  }

  async function loadPersonalArea(section) {
    try {
      if (section === "my-profile") {
        // Load personal dues once to retrieve member details.
        if (!myDuesData.memberId) {
          await loadMyDues();
        }

        loadMyProfile();
        return;
      }

      if (section === "my-payments") {
        await Promise.all([
          loadMyDues(),
          loadMyPaymentHistory(),
          loadMyReceipts()
        ]);

        loadMyProfile();
      }

    } catch (e) {
      console.error("Personal account loading error:", e);
      toast(e.message || "Unable to load your personal account.");
    }
  }

  // ==========================================
  // PAYMENT PROOF READER
  // ==========================================

  function readPaymentProof(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        const result = String(reader.result || "");
        const base64 = result.split(",")[1] || "";

        resolve({
          base64,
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
  // SUBMIT PERSONAL PAYMENT
  // ==========================================

  async function submitMyPayment(event) {
    event.preventDefault();

    const dueReferenceId = $("myDueReference").value;
    const amount = Number($("myPaymentAmount").value);
    const paymentDate = $("myPaymentDate").value;
    const paymentMode = $("myPaymentMode").value;
    const file = $("myPaymentProof").files[0];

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

    const button = $("submitMyPayment");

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

      await post("submitMemberPayment", payload);

      toast("Payment submitted successfully for verification.");

      $("myPaymentForm").reset();

      $("myPaymentDate").value =
        new Date().toISOString().slice(0, 10);

      await Promise.all([
        loadMyDues(),
        loadMyPaymentHistory(),
        loadMyReceipts()
      ]);

    } catch (e) {
      console.error("Payment submission error:", e);
      toast(e.message || "Payment submission failed.");

    } finally {
      button.disabled = false;
      button.textContent = "Submit Payment";
    }
  }

  // ==========================================
  // NAVIGATION
  // ==========================================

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
  }

  // ==========================================
  // REFRESH ALL AUDIT DATA
  // ==========================================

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

  // ==========================================
  // EVENT LISTENERS
  // ==========================================

  function wire() {

    document.querySelectorAll("[data-section]").forEach(b => {
      b.addEventListener("click", async () => {
        const section = b.dataset.section;

        showSection(section);

        if (
          section === "my-payments" ||
          section === "my-profile"
        ) {
          await loadPersonalArea(section);
        }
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

    $("myPaymentForm").addEventListener(
      "submit",
      submitMyPayment
    );

    $("refreshMyPayments").addEventListener("click", async () => {
      try {
        await Promise.all([
          loadMyDues(),
          loadMyPaymentHistory(),
          loadMyReceipts()
        ]);

        toast("Your payment information has been refreshed.");

      } catch (e) {
        toast(e.message);
      }
    });

    $("myDueReference").addEventListener("change", () => {
      const selected =
        $("myDueReference").selectedOptions[0];

      if (!selected || !selected.value) return;

      const amount = Number(selected.dataset.amount || 0);

      if (amount > 0) {
        $("myPaymentAmount").value = amount;
      }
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

    $("logoutBtn").addEventListener("click", async () => {
      await firebase.auth().signOut();
      location.href = "../../committee-login.html";
    });
  }

  // ==========================================
  // START DASHBOARD
  // ==========================================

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

    $("myPaymentDate").value =
      new Date().toISOString().slice(0, 10);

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
        $("avatar").textContent = name.slice(0, 2).toUpperCase();

        await refreshAll();

      } catch (e) {
        toast(e.message);
        console.error(e);
      }
    });
  }

  start();

})();
