/* Auditor dashboard.
   Requires read-only Auditor endpoints in Payments.gs.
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
      keys.join(","),
      ...data.map(r =>
        keys.map(k =>
          `"${String(r[k] ?? "").replace(/"/g, '""')}"`
        ).join(",")
      )
    ].join("\r\n");

    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([csv], { type: "text/csv" })
    );
    a.download = name;
    a.click();

    URL.revokeObjectURL(a.href);
  }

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
        $("avatar").textContent = name.slice(0, 2).toUpperCase();

        // This endpoint must enforce Auditor/Super Admin access server-side.
        await refreshAll();

      } catch (e) {
        toast(e.message);
        console.error(e);
      }
    });
  }

  start();
})();
