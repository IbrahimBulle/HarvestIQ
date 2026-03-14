(() => {
  const AUTH_KEY = "harvestiq_auth_v1";
  const DEFAULT_ORG = "Harbor Kitchens HQ";
  const DEFAULT_PLAN = "Enterprise";
  const DEFAULT_ROLE = "Viewer";
  const DEFAULT_NAME = "Guest Operator";
  const THEME_KEY = "harvestiq_theme";

  const API_ORIGIN = localStorage.getItem("apiOrigin") || "http://localhost:5000";
  window.AppConfig = {
    apiOrigin: API_ORIGIN,
    workspaceName: DEFAULT_ORG,
    plan: DEFAULT_PLAN
  };

  const safeParse = (value) => {
    if (!value) return null;
    try {
      return JSON.parse(value);
    } catch (err) {
      return null;
    }
  };

  const getAuth = () => {
    const stored = safeParse(localStorage.getItem(AUTH_KEY));
    if (stored) return stored;
    return safeParse(sessionStorage.getItem(AUTH_KEY));
  };

  const setAuth = (auth) => {
    if (!auth) return null;
    const payload = {
      name: auth.name || DEFAULT_NAME,
      role: auth.role || DEFAULT_ROLE,
      email: auth.email || "",
      org: auth.org || DEFAULT_ORG,
      plan: auth.plan || DEFAULT_PLAN,
      lastLogin: auth.lastLogin || new Date().toISOString()
    };
    if (auth.remember === false) {
      sessionStorage.setItem(AUTH_KEY, JSON.stringify(payload));
      localStorage.removeItem(AUTH_KEY);
    } else {
      localStorage.setItem(AUTH_KEY, JSON.stringify(payload));
      sessionStorage.removeItem(AUTH_KEY);
    }
    return payload;
  };

  const clearAuth = () => {
    localStorage.removeItem(AUTH_KEY);
    sessionStorage.removeItem(AUTH_KEY);
  };

  const initialsFromName = (name) => {
    const safe = String(name || "").trim();
    if (!safe) return "HQ";
    const parts = safe.split(/\s+/).filter(Boolean);
    const first = parts[0] ? parts[0][0] : "H";
    const second = parts.length > 1 ? parts[1][0] : "Q";
    return `${first}${second}`.toUpperCase();
  };

  const formatLoginTime = (value) => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleString();
  };

  const applyAuthToDom = (auth) => {
    const current = auth || {};
    const name = current.name || DEFAULT_NAME;
    const role = current.role || DEFAULT_ROLE;
    const email = current.email || "";
    const org = current.org || DEFAULT_ORG;
    const plan = current.plan || DEFAULT_PLAN;

    document.querySelectorAll("[data-user-name]").forEach((el) => {
      el.textContent = name;
    });
    document.querySelectorAll("[data-user-role]").forEach((el) => {
      el.textContent = role;
    });
    document.querySelectorAll("[data-user-email]").forEach((el) => {
      el.textContent = email;
    });
    document.querySelectorAll("[data-user-initials]").forEach((el) => {
      el.textContent = initialsFromName(name);
    });
    document.querySelectorAll("[data-org-name]").forEach((el) => {
      el.textContent = org;
    });
    document.querySelectorAll("[data-plan]").forEach((el) => {
      el.textContent = plan;
    });
    document.querySelectorAll("[data-last-login]").forEach((el) => {
      el.textContent = formatLoginTime(current.lastLogin);
    });
  };

  const redirectToLogin = () => {
    const current = window.location.pathname.split("/").pop() || "dashboard.html";
    const next = encodeURIComponent(current);
    window.location.href = `login.html?next=${next}`;
  };

  const handleLogout = (event) => {
    if (event) event.preventDefault();
    clearAuth();
    redirectToLogin();
  };

  const initAuth = () => {
    const requiresAuth = document.body && document.body.dataset.requireAuth === "true";
    const auth = getAuth();

    if (requiresAuth && !auth) {
      redirectToLogin();
      return;
    }

    if (auth) {
      applyAuthToDom(auth);
    }

    document.querySelectorAll("[data-logout]").forEach((el) => {
      el.addEventListener("click", handleLogout);
    });
  };

  const applyTheme = (theme) => {
    const safeTheme = theme === "dark" ? "dark" : "light";
    document.body.dataset.theme = safeTheme;
    document.documentElement.style.colorScheme = safeTheme;
    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(safeTheme === "dark"));
    });
    document.querySelectorAll("[data-theme-icon]").forEach((icon) => {
      icon.className = safeTheme === "dark" ? "fa-regular fa-sun" : "fa-regular fa-moon";
    });
    if (typeof window.refreshCharts === "function") {
      window.refreshCharts();
    }
  };

  const initTheme = () => {
    const saved = localStorage.getItem(THEME_KEY);
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = saved || (prefersDark ? "dark" : "light");
    applyTheme(theme);
    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      btn.addEventListener("click", (event) => {
        event.preventDefault();
        const next = document.body.dataset.theme === "dark" ? "light" : "dark";
        localStorage.setItem(THEME_KEY, next);
        applyTheme(next);
      });
    });
  };

  const showInlineMessage = (text, type = "success") => {
    const target =
      document.getElementById("riskMessage") ||
      document.getElementById("aiMessage");
    if (!target) return;
    target.textContent = text;
    target.className = `message ${type}`;
    target.style.display = "block";
    setTimeout(() => {
      target.style.display = "none";
    }, 5000);
  };

  const showToast = (text, type = "success") => {
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = text;
    document.body.appendChild(toast);
    requestAnimationFrame(() => {
      toast.classList.add("show");
    });
    setTimeout(() => {
      toast.classList.remove("show");
      setTimeout(() => toast.remove(), 250);
    }, 4000);
  };

  const runSpoilageRisk = async () => {
    const response = await fetch(`${API_ORIGIN}/ai/waste-risk/run`, {
      method: "POST"
    });
    if (!response.ok) {
      let details = "";
      try {
        const payload = await response.json();
        details = payload.error || payload.message || "";
      } catch (err) {
        details = "";
      }
      throw new Error(details || "Failed to run spoilage risk model");
    }
    return response.json();
  };

  const runAutomation = async (event) => {
    if (event) event.preventDefault();
    const button = event?.currentTarget;
    const originalLabel = button ? button.innerHTML : null;
    if (button) {
      button.disabled = true;
      button.classList.add("is-loading");
      button.innerHTML = '<i class="fa-solid fa-rotate"></i> Running...';
    }
    showInlineMessage("Spoilage risk model running...", "success");
    showToast("Spoilage risk model running...", "info");
    try {
      await runSpoilageRisk();
      showInlineMessage("Spoilage risk model completed.", "success");
      showToast("Spoilage risk model completed.", "success");
      if (typeof window.loadRisk === "function") {
        window.loadRisk();
      }
    } catch (err) {
      const message = err?.message || "Spoilage risk run failed.";
      showInlineMessage(message, "error");
      showToast(message, "error");
    } finally {
      if (button) {
        button.disabled = false;
        button.classList.remove("is-loading");
        button.innerHTML = originalLabel;
      }
    }
  };

  const initAutomation = () => {
    document.querySelectorAll("[data-run-automation]").forEach((button) => {
      button.addEventListener("click", runAutomation);
    });
  };

  const initApp = () => {
    initTheme();
    initAuth();
    initAutomation();
  };

  document.addEventListener("DOMContentLoaded", initApp);

  const USERS_KEY = "harvestiq_users_v1";

  const getUsers = () => safeParse(localStorage.getItem(USERS_KEY)) || [];

  const saveUsers = (users) => {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  };

  const normalizeEmail = (email) => String(email || "").trim().toLowerCase();

  const findUser = (email) => {
    const target = normalizeEmail(email);
    return getUsers().find((user) => normalizeEmail(user.email) === target) || null;
  };

  const registerUser = (payload) => {
    const email = normalizeEmail(payload.email);
    if (!email) return { ok: false, message: "Email is required" };
    const existing = findUser(email);
    if (existing) return { ok: false, message: "Account already exists" };

    const user = {
      name: String(payload.name || DEFAULT_NAME).trim(),
      role: String(payload.role || "Operator").trim(),
      email,
      password: String(payload.password || "").trim(),
      org: String(payload.org || DEFAULT_ORG).trim(),
      plan: String(payload.plan || DEFAULT_PLAN).trim()
    };

    if (!user.password) {
      return { ok: false, message: "Password is required" };
    }

    const users = getUsers();
    users.push(user);
    saveUsers(users);
    return { ok: true, user };
  };

  window.AppUsers = {
    getUsers,
    saveUsers,
    findUser,
    registerUser
  };

  window.AppAuth = {
    getAuth,
    setAuth,
    clearAuth,
    applyAuthToDom,
    redirectToLogin
  };
})();
