
/* Auditor Dashboard
   Existing audit features + personal payments + personal profile.
   Shared backend endpoints are used.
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

  let dues = null;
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
      throw new Error(
        data.error || data.message || "Request failed"
      );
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
      keys.map(k => `"${String(k).replace(/"/g, '""')}"`).join(","),
      ...data.map(r =>
        keys.map(k =>
          `"${String(r[k] ?? "").replace(/"/g, '""')}"`
        ).join(",")
      )
    ].join("\r\n");

    const blob = new Blob(["\uFEFF", csv], {
      type: "text/csv;charset=utf-8"
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");

    a.href = url;
    a.download = name;
    a.click();

    URL.revokeObjectURL(url);
  }

  /* ----------------------------------
     NAVIGATION
  ---------------------------------- */

  function showSection(name) {
    const validSections = [
      "overview",
      "members",
      "ledger",
      "payments",
      "receipts",
      "profile"
    ];

    if (!validSections.includes(name)) return;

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

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  /* ----------------------------------
     AUDITOR FINANCIAL OVERVIEW
  ---------------------------------- */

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

  /* ----------------------------------
     MEMBER RECORDS
  ---------------------------------- */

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

  /* ----------------------------------
     PAYMENT LEDGER
  ---------------------------------- */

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
              ${
                receipt
                  ? `<a class="table-link" target="_blank" rel="noopener" href="${esc(receipt)}">Receipt</a>`
                  : proof
                    ? `<a class="table-link" target="_blank" rel="noopener" href="${esc(proof)}">Proof</a>`
                    : "—"
              }
            </td>
          </tr>
        `;
      }).join(""),
      9
    );
  }

  /* ----------------------------------
     PERSONAL PROFILE
  ---------------------------------- */

  function renderProfile(profile = {}) {
    const name =
      profile.memberName ||
      profile.name ||
      user?.displayName ||
      "Auditor";

    $("profileName").textContent = name;
    $("profileEmail").textContent = user?.email || "";

    $("avatar").textContent =
      name.trim().slice(0, 2).toUpperCase();

    $("profileMemberName").textContent = name;

    $("profileMemberId").textContent =
      profile.memberId || "Not linked";

    $("profileMemberEmail").textContent =
      user?.email || "—";

    const roles = profile.roles || ["Auditor"];

    $("profileMemberRole").textContent =
      Array.isArray(roles) ? roles.join(", ") : String(roles);
  }

  async function loadProfile() {
    const d = await post("getMemberDues");

    dues = d;

    renderProfile(d);
    renderDues();
  }

  /* ----------------------------------
     PERSONAL PAYMENT DUES
  ---------------------------------- */

  function duesList() {
    const d = dues?.dues || dues?.items || [];

    return Array.isArray(d)
      ? d
      : Object.entries(d).map(([key, v]) => ({
          referenceId: key,
          ...v
        }));
  }

  function renderDues() {
    const list = duesList();

    const due = list.reduce(
      (a, x) => a + Number(x.due ?? x.originalDue ?? 0),
      0
    );

    const paid = list.reduce(
      (a, x) => a + Number(x.paid ?? x.approvedPaid ?? 0),
      0
    );

    const outstanding = list.reduce(
      (a, x) => a + Number(
        x.outstanding ??
        Math.max(0, Number(x.due ?? x.originalDue ?? 0) -
        Number(x.paid ?? x.approvedPaid ?? 0))
      ),
      0
    );

    $("myDue").textContent =
      money(dues?.totalDue ?? due);

    $("myPaid").textContent =
      money(dues?.totalPaid ?? paid);

    $("myOutstanding").textContent =
      money(dues?.totalOutstanding ?? outstanding);

    $("myPending").textContent = String(
      history.filter(x =>
        String(x.paymentStatus || x.status || "")
          .toLowerCase()
          .includes("pending")
      ).length
    );

    $("myDuesRows").innerHTML = list.length
      ? list.map(x => `
          <tr>
            <td>${esc(x.label || x.category || x.referenceId || "Contribution")}</td>
            <td>${money(x.due ?? x.originalDue)}</td>
            <td>${money(x.paid ?? x.approvedPaid)}</td>
            <td>${money(x.outstanding)}</td>
          </tr>
        `).join("")
      : `
          <tr>
            <td colspan="4" class="empty-cell">
              No contribution dues are linked to your account yet.
            </td>
          </tr>
        `;

    const select = $("dueReference");

    select.innerHTML =
      '<option value="">Select contribution due</option>';

    list
      .filter(x => Number(x.outstanding || 0) > 0)
      .forEach(x => {
        const opt = document.createElement("option");

        opt.value =
          x.referenceId ||
          x.dueReferenceId ||
          x.category;

        opt.textContent =
          `${x.label || x.category || "Contribution"} — Outstanding ${money(x.outstanding)}`;

        opt.dataset.outstanding =
          String(x.outstanding);

        select.appendChild(opt);
      });
  }

  /* ----------------------------------
     PERSONAL PAYMENT HISTORY
  ---------------------------------- */

  async function loadHistory() {
    const d = await post("getMyPaymentHistory");

    history = d.payments || d.history || d.records || [];

    renderHistory();
  }

  function renderHistory() {
    const pending = history.filter(x =>
      String(x.paymentStatus || x.status || "")
        .toLowerCase()
        .includes("pending")
    ).length;

    $("myPending").textContent = String(pending);

    const html = history.map(x => {
      const s = x.paymentStatus || x.status || "";
      const proof = x.proofLink || x.proofUrl;
      const receipt = x.receiptLink || x.receiptUrl;

      return `
        <tr>
          <td>${esc(x.paymentDate || x.date || x.submittedAt || "")}</td>
          <td>${esc(x.referenceId || "")}</td>
          <td>${esc(x.category || x.contributionYear || "")}</td>
          <td>${money(x.amount || x.paymentAmount)}</td>
          <td class="${statusClass(s)}">${esc(s)}</td>
          <td>
            ${
              receipt
                ? `<a class="table-link" target="_blank" rel="noopener" href="${esc(receipt)}">Receipt</a>`
                : proof
                  ? `<a class="table-link" target="_blank" rel="noopener" href="${esc(proof)}">Proof</a>`
                  : "—"
            }
          </td>
        </tr>
      `;
    }).join("");

    $("paymentRows").innerHTML =
      html ||
      '<tr><td colspan="6" class="empty-cell">No payment records found.</td></tr>';

    $("recentPayments").innerHTML =
      history.slice(0, 5).map(x => `
        <tr>
          <td>${esc(x.paymentDate || x.date || "")}</td>
          <td>${esc(x.referenceId || "")}</td>
          <td>${esc(x.category || x.contributionYear || "")}</td>
          <td>${money(x.amount || x.paymentAmount)}</td>
          <td class="${statusClass(x.paymentStatus || x.status)}">
            ${esc(x.paymentStatus || x.status || "")}
          </td>
        </tr>
      `).join("") ||
      '<tr><td colspan="5" class="empty-cell">No recent payments.</td></tr>';
  }

  /* ----------------------------------
     PERSONAL RECEIPTS
  ---------------------------------- */

  async function loadReceipts() {
    const d = await post("getMyReceipts");

    receipts = d.receipts || d.records || [];

    renderReceipts();
  }

  function renderReceipts() {
    $("receiptRows").innerHTML =
      receipts.map(r => `
        <tr>
          <td>${esc(r.receiptNumber || "")}</td>
          <td>${esc(r.paymentDate || r.date || "")}</td>
          <td>${esc(r.category || r.contributionYear || "")}</td>
          <td>${money(r.amount)}</td>
          <td>
            ${
              r.receiptLink || r.pdfLink
                ? `<a class="table-link" target="_blank" rel="noopener" href="${esc(r.receiptLink || r.pdfLink)}">Open PDF</a>`
                : "—"
            }
          </td>
        </tr>
      `).join("") ||
      '<tr><td colspan="5" class="empty-cell">No official receipts have been generated for your account yet.</td></tr>';
  }

  /* ----------------------------------
     PERSONAL PAYMENT SUBMISSION
  ---------------------------------- */

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        resolve(String(reader.result).split(",")[1]);
      };

      reader.onerror = reject;

      reader.readAsDataURL(file);
    });
  }

  async function submitPayment(ev) {
    ev.preventDefault();

    const file = $("paymentProof").files[0];
    const opt = $("dueReference").selectedOptions[0];

    if (!file) {
      toast("Select payment proof first.");
      return;
    }

    if (file.size > 4 * 1024 * 1024) {
      toast("Proof file must be 4 MB or smaller.");
      return;
    }

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast("Use JPG, PNG or WEBP proof.");
      return;
    }

    const amount = Number($("paymentAmount").value);
    const outstanding = Number(opt?.dataset.outstanding || 0);

    if (!opt?.value) {
      toast("Select a contribution due.");
      return;
    }

    if (!(amount > 0) || amount > outstanding) {
      toast("Enter an amount within the selected outstanding balance.");
      return;
    }

    const paymentDate = $("paymentDate").value;
    const paymentMode = $("paymentMode").value;

    if (!paymentDate || !paymentMode) {
      toast("Complete all payment details.");
      return;
    }

    const button = $("submitPayment");

    button.disabled = true;
    button.textContent = "Submitting…";

    try {
      const proofBase64 = await fileToBase64(file);

      const result = await post("submitMemberPayment", {
        dueReferenceId: opt.value,
        amount,
        paymentDate,
        paymentMode,
        proofBase64,
        proofMimeType: file.type,
        proofFileName: file.name
      });

      toast(result.message || "Payment submitted for verification.");

      $("paymentForm").reset();

      setTodayAsPaymentDate();

      await loadPersonalData();

    } catch (e) {
      toast(e.message);
      console.error("Payment submission:", e);

    } finally {
      button.disabled = false;
      button.textContent = "Submit for verification";
    }
  }

  /* ----------------------------------
     REFRESH FUNCTIONS
  ---------------------------------- */

  async function loadPersonalData() {
    const results = await Promise.allSettled([
      loadProfile(),
      loadHistory(),
      loadReceipts()
    ]);

    const failed = results.filter(x => x.status === "rejected");

    if (failed.length) {
      failed.forEach(x => console.error("Personal data:", x.reason));
      toast("Some personal records could not load. Check backend access.");
    }

    if (dues) {
      renderDues();
    }
  }

  async function refreshAll() {
    const results = await Promise.allSettled([
      loadOverview(),
      loadMembers(),
      loadLedger(),
      loadPersonalData()
    ]);

    results.forEach(x => {
      if (x.status === "rejected") {
        console.error("Dashboard loading:", x.reason);
        toast(x.reason.message || "Some dashboard data could not load.");
      }
    });
  }

  function setTodayAsPaymentDate() {
    $("paymentDate").value =
      new Date(
        Date.now() - new Date().getTimezoneOffset() * 60000
      ).toISOString().slice(0, 10);
  }

  /* ----------------------------------
     EVENT LISTENERS
  ---------------------------------- */

  function wire() {
    document.querySelectorAll("[data-section]").forEach(b => {
      b.addEventListener("click", () => {
        showSection(b.dataset.section);
      });
    });

    document.querySelectorAll("[data-go]").forEach(b => {
      b.addEventListener("click", () => {
        const target = b.dataset.go;

        if (target === "payment-submit") {
          showSection("payments");

          setTimeout(() => {
            $("payment-submit").scrollIntoView({
              behavior: "smooth",
              block: "start"
            });
          }, 150);

        } else {
          showSection(target);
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

    $("refreshPayments").addEventListener("click", loadPersonalData);

    $("refreshReceipts").addEventListener("click", async () => {
      try {
        await loadReceipts();
        toast("Receipts refreshed.");
      } catch (e) {
        toast(e.message);
      }
    });

    $("refreshProfile").addEventListener("click", async () => {
      try {
        await loadProfile();
        toast("Profile refreshed.");
      } catch (e) {
        toast(e.message);
      }
    });

    $("paymentForm").addEventListener("submit", submitPayment);

    $("dueReference").addEventListener("change", () => {
      const opt = $("dueReference").selectedOptions[0];

      $("paymentAmount").max =
        opt?.dataset.outstanding || "";
    });

    $("exportMembers").addEventListener("click", () => {
      downloadCsv("auditor-member-records.csv", members);
    });

    $("exportLedger").addEventListener("click", () => {
      downloadCsv("auditor-payment-ledger.csv", ledger);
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

  /* ----------------------------------
     INITIALIZATION
  ---------------------------------- */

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

    setTodayAsPaymentDate();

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
        console.error("Dashboard initialization:", e);
      }
    });
  }

  start();

})();
