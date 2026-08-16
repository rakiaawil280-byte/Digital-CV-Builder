/* Digital CV Builder — shared UI helpers. */
(function () {
  "use strict";

  window.api = async function (url, options) {
    options = options || {};
    options.headers = Object.assign({ "Content-Type": "application/json" }, options.headers || {});
    try {
      var res = await fetch(url, options);
      var data = {};
      try {
        data = await res.json();
      } catch (e) {}
      if (!res.ok) {
        var e = new Error(data && data.error ? data.error : res.statusText);
        if (data && data.detail) e.detail = data.detail;
        throw e;
      }
      return data;
    } catch (err) {
      if (err.name === "NetworkError" || err instanceof TypeError) {
        throw new Error("network");
      }
      throw err;
    }
  };

  function toast(message, type) {
    var container = document.getElementById("toast-container");
    if (!container) {
      container = document.createElement("div");
      container.id = "toast-container";
      container.className = "toast-container";
      document.body.appendChild(container);
    }
    var el = document.createElement("div");
    el.className = "toast toast-" + (type || "success");
    el.textContent = message;
    container.appendChild(el);
    setTimeout(function () {
      el.classList.add("toast-out");
      setTimeout(function () { el.remove(); }, 300);
    }, 2600);
  }
  window.toast = toast;

  /* Applies the translated message for a known error code, or the raw error. */
  window.errorMessage = function (errorCode, error) {
    if ((errorCode === "server" || errorCode === "rate_limit") && error && error.detail) {
      return String(error.detail);
    }
    var map = {
      required: t("err.required"),
      password_short: t("err.shortPassword"),
      password_mismatch: t("err.passwordMismatch"),
      invalid_email: t("err.invalidEmail"),
      invalid: t("err.invalid"),
      exists: t("err.exists"),
      email_confirm: t("err.emailConfirm"),
      server: t("err.server"),
      rate_limit: t("err.rateLimit"),
      unauthorized: t("err.unauthorized"),
      network: t("err.network"),
      not_configured: t("err.server"),
      api_error: t("toast.transError"),
      parse_error: t("toast.transError"),
      not_found: t("err.server")
    };
    return map[errorCode] || errorCode || t("err.server");
  };

  /* Updates navbar login/register vs account actions based on auth state. */
  window.refreshAuthUI = function () {
    api("/api/auth/session")
      .then(function (data) {
        var loggedIn = !!(data && data.user);
        document.querySelectorAll("[data-auth]").forEach(function (el) {
          el.classList.toggle("hidden", !loggedIn);
        });
        document.querySelectorAll("[data-guest]").forEach(function (el) {
          el.classList.toggle("hidden", loggedIn);
        });
        var greeting = document.querySelector("[data-user-name]");
        if (greeting && data.user) greeting.textContent = data.user.full_name || data.user.email;
        var initial = document.querySelector("[data-user-initial]");
        if (initial && data.user && data.user.full_name) {
          initial.textContent = data.user.full_name.charAt(0).toUpperCase();
        }
      })
      .catch(function () {});
  };

  window.formatDate = function (iso) {
    if (!iso) return "—";
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return "—";
      return d.toLocaleDateString(currentLang() === "so" ? "so-SO" : "en-GB", {
        day: "2-digit", month: "short", year: "numeric"
      });
    } catch (e) {
      return String(iso).slice(0, 10);
    }
  };

  /* Reads a bilingual field for the active language (falls back to Somali). */
  window.pickVal = function (obj, key, lang) {
    if (!obj) return "";
    return obj[key + "_" + lang] || obj[key + "_so"] || obj[key + "_en"] || "";
  };

  /* Reads any value (bilingual aware). */
  window.getVal = function (obj, key, lang) {
    if (!obj) return "";
    if (obj[key] !== undefined && key.indexOf("_so") === -1 && key.indexOf("_en") === -1) {
      return obj[key] || "";
    }
    return pickVal(obj, key, lang);
  };
})();

document.addEventListener("DOMContentLoaded", function () {
  var toggle = document.getElementById("nav-menu-btn");
  var menu = document.getElementById("nav-menu");
  if (toggle && menu) {
    toggle.addEventListener("click", function () {
      menu.classList.toggle("hidden");
    });
  }
  refreshAuthUI();
});