const ONE_MINUTE = 60 * 1000;
const OTP_VALID_MS = ONE_MINUTE;
const SESSION_MS = 15 * ONE_MINUTE;
const MAX_OTP_ATTEMPTS = 3;

const els = {
  loginSection: document.getElementById("loginSection"),
  onboardingSection: document.getElementById("onboardingSection"),
  dashboardSection: document.getElementById("dashboardSection"),
  farmerForm: document.getElementById("farmerForm"),
  buyerForm: document.getElementById("buyerForm"),
  sendOtpBtn: document.getElementById("sendOtpBtn"),
  verifyOtpBtn: document.getElementById("verifyOtpBtn"),
  otpStatus: document.getElementById("otpStatus"),
  otpTimer: document.getElementById("otpTimer"),
  aadhaarInput: document.getElementById("aadhaarInput"),
  consentChk: document.getElementById("consentChk"),
  otpInput: document.getElementById("otpInput"),
  userBadge: document.getElementById("userBadge"),
  logoutBtn: document.getElementById("logoutBtn"),
  farmerPredictions: document.getElementById("farmerPredictions"),
  farmerAlerts: document.getElementById("farmerAlerts"),
  farmerListings: document.getElementById("farmerListings"),
  listingForm: document.getElementById("listingForm"),
  listingResults: document.getElementById("listingResults"),
  buyerAlerts: document.getElementById("buyerAlerts"),
  adminStats: document.getElementById("adminStats"),
  filterCrop: document.getElementById("filterCrop"),
  filterLocation: document.getElementById("filterLocation"),
  applyFilters: document.getElementById("applyFilters"),
  tabs: document.querySelectorAll(".tab-btn"),
  tabPanels: document.querySelectorAll(".tab-panel"),
};

let state = {
  otpSession: null,
  countdown: null,
  sessionTimer: null,
  currentUser: null,
};

// Storage helpers
function loadUsers() {
  return JSON.parse(localStorage.getItem("cl_users") || "[]");
}

function saveUsers(users) {
  localStorage.setItem("cl_users", JSON.stringify(users));
}

function loadListings() {
  return JSON.parse(localStorage.getItem("cl_listings") || "[]");
}

function saveListings(listings) {
  localStorage.setItem("cl_listings", JSON.stringify(listings));
}

function loadAlerts() {
  return JSON.parse(localStorage.getItem("cl_alerts") || "[]");
}

function saveAlerts(alerts) {
  localStorage.setItem("cl_alerts", JSON.stringify(alerts));
}

// Util helpers
function simpleHash(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(16);
}

function maskAadhaar(raw) {
  const trimmed = raw.replace(/\D/g, "");
  if (trimmed.length < 4) return "XXXX-XXXX-XXXX";
  const last4 = trimmed.slice(-4);
  return `XXXX-XXXX-${last4}`;
}

function formatAadhaarInput(value) {
  return value
    .replace(/\D/g, "")
    .slice(0, 12)
    .replace(/(\d{4})(\d{0,4})(\d{0,4})/, (_, a, b, c) =>
      [a, b, c].filter(Boolean).join("-")
    );
}

function setView(view) {
  els.loginSection.classList.add("hidden");
  els.onboardingSection.classList.add("hidden");
  els.dashboardSection.classList.add("hidden");

  if (view === "login") els.loginSection.classList.remove("hidden");
  if (view === "onboarding") els.onboardingSection.classList.remove("hidden");
  if (view === "dashboard") els.dashboardSection.classList.remove("hidden");
}

function updateBadge() {
  if (!state.currentUser) {
    els.userBadge.classList.add("hidden");
    els.logoutBtn.classList.add("hidden");
    return;
  }
  const roleLabel = state.currentUser.role === "farmer" ? "Farmer" : "Buyer";
  els.userBadge.textContent = `${roleLabel} · ${state.currentUser.masked}`;
  els.userBadge.classList.remove("hidden");
  els.logoutBtn.classList.remove("hidden");
}

function startOtpTimer() {
  if (state.countdown) clearInterval(state.countdown);
  function tick() {
    if (!state.otpSession) {
      els.otpTimer.textContent = "";
      return;
    }
    const remaining = state.otpSession.expiresAt - Date.now();
    if (remaining <= 0) {
      els.otpTimer.textContent = "OTP expired. Please resend.";
      clearInterval(state.countdown);
      return;
    }
    els.otpTimer.textContent = `OTP valid for ${Math.ceil(
      remaining / 1000
    )}s`;
  }
  tick();
  state.countdown = setInterval(tick, 1000);
}

function startSessionTimer() {
  if (state.sessionTimer) clearTimeout(state.sessionTimer);
  state.sessionTimer = setTimeout(() => {
    alert("Session timed out. Please login again.");
    handleLogout();
  }, SESSION_MS);
}

// OTP flow
function sendOtp() {
  const role = document.querySelector("input[name='role']:checked")?.value;
  const aadhaarRaw = els.aadhaarInput.value;
  const clean = aadhaarRaw.replace(/\D/g, "");
  if (clean.length !== 12) {
    els.otpStatus.textContent = "Enter a valid 12-digit Aadhaar.";
    return;
  }
  if (!els.consentChk.checked) {
    els.otpStatus.textContent = "Please provide consent to continue.";
    return;
  }
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const masked = maskAadhaar(clean);
  state.otpSession = {
    aadhaarHash: simpleHash(clean),
    masked,
    role,
    otp,
    expiresAt: Date.now() + OTP_VALID_MS,
    attempts: 0,
    consent: true,
  };
  els.otpStatus.textContent = `OTP sent (mock): ${otp}`;
  startOtpTimer();
}

function verifyOtp() {
  const session = state.otpSession;
  if (!session) {
    els.otpStatus.textContent = "Send OTP first.";
    return;
  }
  if (Date.now() > session.expiresAt) {
    els.otpStatus.textContent = "OTP expired. Resend to continue.";
    return;
  }
  if (session.attempts >= MAX_OTP_ATTEMPTS) {
    els.otpStatus.textContent = "Max attempts reached. Please resend OTP.";
    return;
  }
  session.attempts += 1;
  const entered = els.otpInput.value.trim();
  if (entered !== session.otp) {
    els.otpStatus.textContent = `Incorrect OTP. Attempts left ${
      MAX_OTP_ATTEMPTS - session.attempts
    }`;
    return;
  }

  let users = loadUsers();
  let user = users.find((u) => u.aadhaarHash === session.aadhaarHash);
  if (!user) {
    user = {
      aadhaarHash: session.aadhaarHash,
      masked: session.masked,
      role: session.role,
      profileComplete: false,
      profile: null,
      createdAt: new Date().toISOString(),
    };
    users.push(user);
  } else {
    user.role = session.role;
  }
  saveUsers(users);
  state.currentUser = user;
  updateBadge();
  startSessionTimer();

  if (!user.profileComplete) {
    showOnboarding(user.role);
    setView("onboarding");
  } else {
    setView("dashboard");
    refreshDashboard();
  }
}

// Onboarding
function showOnboarding(role) {
  els.farmerForm.classList.add("hidden");
  els.buyerForm.classList.add("hidden");
  if (role === "farmer") els.farmerForm.classList.remove("hidden");
  if (role === "buyer") els.buyerForm.classList.remove("hidden");
}

function handleFarmerSubmit(event) {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.target));
  persistProfile("farmer", data);
}

function handleBuyerSubmit(event) {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.target));
  persistProfile("buyer", data);
}

function persistProfile(role, profile) {
  let users = loadUsers();
  const idx = users.findIndex((u) => u.aadhaarHash === state.currentUser.aadhaarHash);
  if (idx === -1) return;
  users[idx] = {
    ...users[idx],
    role,
    profile,
    profileComplete: true,
  };
  state.currentUser = users[idx];
  saveUsers(users);
  setView("dashboard");
  refreshDashboard();
}

// Listings
function handleListingSubmit(event) {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.target));
  const listings = loadListings();
  listings.push({
    id: crypto.randomUUID(),
    owner: state.currentUser.aadhaarHash,
    ...data,
    createdAt: new Date().toISOString(),
    chats: [],
  });
  saveListings(listings);
  event.target.reset();
  renderFarmerListings();
  renderListingsForBuyers();
}

function renderFarmerListings() {
  const listings = loadListings().filter(
    (l) => l.owner === state.currentUser?.aadhaarHash
  );
  if (!listings.length) {
    els.farmerListings.innerHTML = "<p class='hint'>No listings yet.</p>";
    return;
  }
  els.farmerListings.innerHTML = listings
    .map(
      (l) => `
      <div class="list-item">
        <h4>${l.crop} • ₹${l.price}/kg</h4>
        <div class="hint">${l.quantity} kg · ${l.location} · ${l.mode}</div>
        <div class="tag">Quality ${l.quality || "N/A"}</div>
        <div class="hint">Posted ${new Date(l.createdAt).toLocaleString()}</div>
      </div>
    `
    )
    .join("");
}

function renderListingsForBuyers() {
  const cropFilter = els.filterCrop.value.trim().toLowerCase();
  const locFilter = els.filterLocation.value.trim().toLowerCase();
  const listings = loadListings().filter((l) => {
    const cropOk = !cropFilter || l.crop.toLowerCase().includes(cropFilter);
    const locOk = !locFilter || l.location.toLowerCase().includes(locFilter);
    return cropOk && locOk;
  });
  if (!listings.length) {
    els.listingResults.innerHTML = "<p class='hint'>No listings match filters.</p>";
    return;
  }
  els.listingResults.innerHTML = listings
    .map(
      (l) => `
      <div class="list-item">
        <h4>${l.crop} • ₹${l.price}/kg</h4>
        <div class="hint">${l.quantity} kg · ${l.location} · ${l.mode}</div>
        <div class="tag">Quality ${l.quality || "N/A"}</div>
        <div class="chat-stub">
          <label>Send negotiation note
            <textarea data-id="${l.id}" rows="2" placeholder="Hello, I am interested..."></textarea>
          </label>
          <button class="ghost" data-chat="${l.id}">Send</button>
        </div>
      </div>
    `
    )
    .join("");
  els.listingResults.querySelectorAll("button[data-chat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-chat");
      const textarea = els.listingResults.querySelector(`textarea[data-id="${id}"]`);
      const note = textarea.value.trim();
      if (!note) return;
      const listings = loadListings();
      const idx = listings.findIndex((l) => l.id === id);
      if (idx !== -1) {
        listings[idx].chats.push({
          from: state.currentUser?.role || "buyer",
          note,
          at: new Date().toISOString(),
        });
        saveListings(listings);
      }
      textarea.value = "";
      btn.textContent = "Sent";
      setTimeout(() => (btn.textContent = "Send"), 1200);
    });
  });
}

// Predictions & alerts (mock)
const MOCK_PRICE_BASE = {
  onion: 24,
  tomato: 18,
  wheat: 22,
  rice: 30,
  maize: 15,
};

function mockPredictionsForUser(user) {
  const crops =
    user.role === "farmer"
      ? (user.profile?.crops || "onion,tomato").split(",").map((c) => c.trim())
      : (user.profile?.requiredCrops || "onion,wheat").split(",").map((c) => c.trim());
  return crops.filter(Boolean).map((crop) => {
    const base = MOCK_PRICE_BASE[crop.toLowerCase()] || 20;
    const variance = Math.random() * 8 - 4;
    const forecast7 = Math.max(8, base + variance);
    const indicator = forecast7 > base + 2 ? "High" : forecast7 < base - 2 ? "Low" : "Medium";
    return {
      crop,
      forecast: {
        d7: forecast7.toFixed(1),
        d14: (forecast7 + 1.5).toFixed(1),
        d30: (forecast7 + 2.5).toFixed(1),
      },
      indicator,
      bestMandi: pickMandi(),
    };
  });
}

function pickMandi() {
  const mandis = ["Erode", "Nashik", "Nagpur", "Delhi", "Pune", "Kolkata"];
  return mandis[Math.floor(Math.random() * mandis.length)];
}

function indicatorClass(level) {
  if (level === "High") return "status-high";
  if (level === "Medium") return "status-med";
  return "status-low";
}

function renderPredictions() {
  const preds = mockPredictionsForUser(state.currentUser);
  els.farmerPredictions.innerHTML = preds
    .map(
      (p) => `
      <div class="list-item">
        <h4>${p.crop}</h4>
        <div>7d: ₹${p.forecast.d7} · 14d: ₹${p.forecast.d14} · 30d: ₹${p.forecast.d30}</div>
        <div class="${indicatorClass(p.indicator)}">${p.indicator} price outlook</div>
        <div class="hint">Best mandi: ${p.bestMandi}</div>
      </div>
    `
    )
    .join("");
  renderAlerts(preds);
}

function renderAlerts(preds) {
  const alerts = preds.map((p) => ({
    id: crypto.randomUUID(),
    user: state.currentUser.aadhaarHash,
    message: `${p.crop} likely ${p.indicator.toLowerCase()} in ${p.bestMandi} within 7d.`,
    createdAt: new Date().toISOString(),
  }));
  saveAlerts(alerts);
  els.farmerAlerts.innerHTML = alerts
    .map(
      (a) => `
      <div class="list-item">
        <div>${a.message}</div>
        <div class="hint">${new Date(a.createdAt).toLocaleString()}</div>
      </div>
    `
    )
    .join("");
  els.buyerAlerts.innerHTML = els.farmerAlerts.innerHTML;
}

// Admin stats
function renderAdmin() {
  const users = loadUsers();
  const listings = loadListings();
  const alerts = loadAlerts();
  els.adminStats.innerHTML = `
    <li>Total users: ${users.length}</li>
    <li>Farmers: ${users.filter((u) => u.role === "farmer").length}</li>
    <li>Buyers: ${users.filter((u) => u.role === "buyer").length}</li>
    <li>Listings: ${listings.length}</li>
    <li>Alerts generated: ${alerts.length}</li>
  `;
}

function handleLogout() {
  state = { otpSession: null, countdown: null, sessionTimer: null, currentUser: null };
  els.otpInput.value = "";
  els.aadhaarInput.value = "";
  els.consentChk.checked = false;
  els.otpStatus.textContent = "";
  els.otpTimer.textContent = "";
  setView("login");
  updateBadge();
}

function refreshDashboard() {
  updateBadge();
  renderPredictions();
  renderFarmerListings();
  renderListingsForBuyers();
  renderAdmin();
  activateDefaultTab();
}

function activateDefaultTab() {
  const defaultTab = state.currentUser.role === "farmer" ? "farmerDash" : "buyerDash";
  els.tabs.forEach((btn) => {
    const active = btn.dataset.tab === defaultTab;
    btn.classList.toggle("active", active);
  });
  els.tabPanels.forEach((panel) =>
    panel.classList.toggle("hidden", panel.id !== defaultTab)
  );
}

// Event bindings
els.aadhaarInput.addEventListener("input", (e) => {
  e.target.value = formatAadhaarInput(e.target.value);
});

els.sendOtpBtn.addEventListener("click", sendOtp);
els.verifyOtpBtn.addEventListener("click", verifyOtp);
els.farmerForm.addEventListener("submit", handleFarmerSubmit);
els.buyerForm.addEventListener("submit", handleBuyerSubmit);
els.listingForm.addEventListener("submit", handleListingSubmit);
els.applyFilters.addEventListener("click", () => renderListingsForBuyers());
els.logoutBtn.addEventListener("click", handleLogout);

els.tabs.forEach((btn) =>
  btn.addEventListener("click", () => {
    els.tabs.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const target = btn.dataset.tab;
    els.tabPanels.forEach((panel) =>
      panel.classList.toggle("hidden", panel.id !== target)
    );
  })
);

// Bootstrap
setView("login");
