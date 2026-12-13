
const appShell = document.getElementById("appShell");
const sidebar = document.getElementById("sidebar");
const sidebarOverlay = document.getElementById("sidebarOverlay");
const menuButton = document.getElementById("menuButton");
const sidebarClose = document.getElementById("sidebarClose");
const toast = document.getElementById("toast");

const sectionTitles = {
  overview: "Dashboard",
  members: "Members",
  contributions: "Contributions",
  payments: "Payment Verification",
  reports: "Financial Reports",
  announcements: "Announcements",
  activity: "Activity Logs",
  settings: "Settings"
};

let toastTimer;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}

function setSection(sectionName) {
  if (!sectionTitles[sectionName]) return;

  document.querySelectorAll(".page-section").forEach(section => {
    section.classList.toggle("active", section.id === `section-${sectionName}`);
  });

  document.querySelectorAll(".nav-link[data-section]").forEach(button => {
    button.classList.toggle("active", button.dataset.section === sectionName);
  });

  document.getElementById("breadcrumbCurrent").textContent =
    sectionTitles[sectionName];

  closeMobileSidebar();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function closeMobileSidebar() {
  sidebar.classList.remove("mobile-open");
  sidebarOverlay.classList.remove("show");
}

function openMobileSidebar() {
  sidebar.classList.add("mobile-open");
  sidebarOverlay.classList.add("show");
}

function toggleDesktopSidebar() {
  appShell.classList.toggle("sidebar-collapsed");
}

document.querySelectorAll(".nav-link[data-section]").forEach(button => {
  button.addEventListener("click", () => setSection(button.dataset.section));
});

document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => setSection(button.dataset.go));
});

menuButton.addEventListener("click", () => {
  if (window.innerWidth <= 760) {
    openMobileSidebar();
  } else {
    toggleDesktopSidebar();
  }
});

sidebarClose.addEventListener("click", closeMobileSidebar);
sidebarOverlay.addEventListener("click", closeMobileSidebar);

document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeMobileSidebar();
});

function updateDate() {
  const dateElement = document.getElementById("todayDate");
  dateElement.textContent = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date());
}

updateDate();

// These controls are intentionally previews until secure backend
// functions are connected. They do not create or change records.
document.getElementById("addMemberButton").addEventListener("click", () => {
  showToast("Member creation will be enabled after secure backend integration.");
});

document.getElementById("newAnnouncementButton").addEventListener("click", () => {
  showToast("Announcements will be enabled after the announcements service is connected.");
});

document.getElementById("logoutButton").addEventListener("click", () => {
  showToast("Sign-out will be connected to Firebase Authentication before live testing.");
});

// Search is prepared for the member list. It will filter records
// once the secure member service supplies the table data.
document.getElementById("memberSearch").addEventListener("input", event => {
  const query = event.target.value.trim();
  if (query) {
    showToast("Member search will work after member records are connected.");
  }
});

document.getElementById("memberStatusFilter").addEventListener("change", () => {
  showToast("Status filtering will be enabled when member records are connected.");
});

// Prevent disabled report buttons from accidentally submitting anything.
document.querySelectorAll("button:disabled").forEach(button => {
  button.addEventListener("click", event => event.preventDefault());
});

// The page is currently an interface preview.
// Authentication and role authorization must be checked server-side
// before any live committee or financial data is displayed.
