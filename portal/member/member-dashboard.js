/* General Committee Member dashboard.
   Requires member-facing routes in Payments.gs.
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

  let currentUser = null;
  let token = "";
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

  function toast(m) {
    const el = $("toast");
    el.textContent = m;
    el.classList.add("show");
    setTimeout(() => el.classList.remove("show"), 3500);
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

    const d = await res.json();

    if (!res.ok || d.success === false || d.error) {
      throw new Error(
        d.error || d.message || "Request failed"
      );
    }

    return d.data ?? d;
  }

  function empty(id, cols, msg) {
    $(id).innerHTML =
      `<tr><td colspan="${cols}" class="empty-cell">${msg}</td></tr>`;
  }

  function statusClass(s) {
    s = String(s || "").toLowerCase();

    if (s.includes("approv")) return "status-approved";
    if (s.includes("reject")) return "status-rejected";

    return "status-pending";
  }

  function section(name) {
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
      (a, x) => a + Number(x.outstanding ?? 0),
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

  async function loadDues() {
    dues = await post("getMemberDues");
    renderDues();
  }

  async function loadHistory() {
    const d = await post("getMyPaymentHistory");

    history = d.payments || d.history || d.records || [];

    renderHistory();

    if (dues) {
      renderDues();
    }
  }

  async function loadReceipts() {
    const d = await post("getMyReceipts");

    receipts = d.receipts || d.records || [];

    renderReceipts();
  }

  async function refresh() {
    try {
      await Promise.all([
        loadDues(),
        loadHistory(),
        loadReceipts()
      ]);
    } catch (e) {
      toast(e.message);
      console.error(e);
    }
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();

      r.onload = () => {
        resolve(String(r.result).split(",")[1]);
      };

      r.onerror = reject;

      r.readAsDataURL(file);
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

    const button = $("submitPayment");

    button.disabled = true;
    button.textContent = "Submitting…";

    try {
      const proofBase64 = await fileToBase64(file);

      const result = await post("submitMemberPayment", {
        dueReferenceId: opt.value,
        amount,
        paymentDate: $("paymentDate").value,
        paymentMode: $("paymentMode").value,
        proofBase64,
        proofMimeType: file.type,
        proofFileName: file.name
      });

      toast(result.message || "Payment submitted for verification.");

      $("paymentForm").reset();

      $("paymentDate").value =
        new Date(
          Date.now() - new Date().getTimezoneOffset() * 60000
        ).toISOString().slice(0, 10);

      await refresh();

    } catch (e) {
      toast(e.message);
      console.error(e);

    } finally {
      button.disabled = false;
      button.textContent = "Submit for verification";
    }
  }

  function wire() {
    document.querySelectorAll("[data-section]").forEach(b => {
      b.addEventListener("click", () => {
        section(b.dataset.section);
      });
    });

    document.querySelectorAll("[data-go]").forEach(b => {
      b.addEventListener("click", () => {
        section(b.dataset.go);
      });
    });

    $("refreshPayments").addEventListener("click", refresh);
    $("refreshReceipts").addEventListener("click", loadReceipts);

    $("paymentForm").addEventListener("submit", submitPayment);

    $("dueReference").addEventListener("change", () => {
      const opt = $("dueReference").selectedOptions[0];

      $("paymentAmount").max =
        opt?.dataset.outstanding || "";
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

    $("paymentDate").value =
      new Date(
        Date.now() - new Date().getTimezoneOffset() * 60000
      ).toISOString().slice(0, 10);

    wire();

    firebase.auth().onAuthStateChanged(async u => {
      if (!u) {
        location.replace("../../committee-login.html");
        return;
      }

      try {
        currentUser = u;
        token = await u.getIdToken(true);

        const profile = await post("getMemberDues");

        dues = profile;

        const name =
          profile.memberName ||
          profile.name ||
          u.displayName ||
          "Member";

        const memberId = profile.memberId || "Not linked";

        $("profileName").textContent = name;
        $("welcomeName").textContent = name;
        $("profileEmail").textContent = u.email || "";

        $("avatar").textContent =
          name.slice(0, 2).toUpperCase();

        $("profileMemberName").textContent = name;
        $("profileMemberId").textContent = memberId;
        $("profileMemberEmail").textContent = u.email || "";

        const roles =
          profile.roles || ["General Committee Member"];

        $("profileMemberRole").textContent =
          roles.join(", ");

        await refresh();

      } catch (e) {
        toast(e.message);
        console.error(e);
      }
    });
  }

  start();
})();
