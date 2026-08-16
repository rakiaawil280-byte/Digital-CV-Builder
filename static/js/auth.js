/* Login / Register form handling. */
(function () {
  "use strict";

  function showMsg(el, message, isError) {
    if (!el) return;
    el.textContent = message;
    el.classList.remove("hidden");
    el.classList.toggle("text-red-600", isError !== false);
    el.classList.toggle("text-emerald-600", isError === false);
    el.classList.toggle("border-red-200", isError !== false);
    el.classList.toggle("bg-red-50", isError !== false);
    el.classList.toggle("border-emerald-200", isError === false);
    el.classList.toggle("bg-emerald-50", isError === false);
  }

  document.addEventListener("DOMContentLoaded", function () {
    var form = document.getElementById("auth-form");
    if (!form) return;
    var mode = form.getAttribute("data-auth-form");
    var msg = document.getElementById("auth-msg");
    var btn = document.getElementById("auth-btn");

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var email = (document.getElementById("email").value || "").trim();
      var password = document.getElementById("password").value || "";
      var payload = { email: email, password: password };

      if (!email || !password) {
        showMsg(msg, t("err.required"));
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showMsg(msg, t("err.invalidEmail"));
        return;
      }

      if (mode === "register") {
        var fullName = (document.getElementById("full_name").value || "").trim();
        var confirm = document.getElementById("confirm").value || "";
        if (!fullName) { showMsg(msg, t("err.required")); return; }
        if (password.length < 6) { showMsg(msg, t("err.shortPassword")); return; }
        if (password !== confirm) { showMsg(msg, t("err.passwordMismatch")); return; }
        payload.full_name = fullName;
      }

      btn.disabled = true;
      btn.textContent = mode === "register" ? t("auth.registering") : t("auth.logging");
      msg.classList.add("hidden");

      api(mode === "register" ? "/api/auth/register" : "/api/auth/login", {
        method: "POST",
        body: JSON.stringify(payload)
      })
        .then(function (data) {
          if (data && data.email_confirm) {
            showMsg(msg, t("err.emailConfirm"), false);
            btn.disabled = false;
            btn.textContent = t(mode === "register" ? "auth.register.btn" : "auth.login.btn");
            return;
          }
          window.location.href = "/dashboard";
        })
        .catch(function (err) {
          btn.disabled = false;
          btn.textContent = t(mode === "register" ? "auth.register.btn" : "auth.login.btn");
          showMsg(msg, errorMessage(err.message, err));
        });
    });
  });
})();