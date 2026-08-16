/* Templates page: creating a CV with the selected template. */
(function () {
  "use strict";

  function useTemplate(template) {
    api("/api/auth/session")
      .then(function (data) {
        if (!data.user) {
          window.location.href = "/login";
          return;
        }
        api("/api/cvs", { method: "POST", body: JSON.stringify({ template: template }) })
          .then(function (result) {
            toast(t("tpl.created"), "success");
            window.location.href = "/builder/" + result.cv.id;
          })
          .catch(function (err) { toast(errorMessage(err.message), "error"); });
      })
      .catch(function () {
        window.location.href = "/login";
      });
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("[data-use]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        useTemplate(btn.getAttribute("data-use"));
      });
    });
  });
})();