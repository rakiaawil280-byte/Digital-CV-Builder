/* Dashboard: welcome, stats, CV list, create/delete. */
(function () {
  "use strict";

  var TEMPLATE_LABEL_KEY = {
    modern: "tplModern",
    professional: "tplProfessional",
    creative: "tplCreative"
  };

  var TEMPLATE_BADGE_CLASS = {
    modern: "bg-purple-100 text-purple-700",
    professional: "bg-teal-100 text-teal-700",
    creative: "bg-orange-100 text-orange-700"
  };

  function renderCards(cvs) {
    var grid = document.getElementById("cv-grid");
    var total = cvs.length;
    var avg = total
      ? Math.round(cvs.reduce(function (s, c) { return s + (c.completion || 0); }, 0) / total)
      : 0;

    document.getElementById("stat-total").textContent = total;
    document.getElementById("stat-avg").textContent = avg + "%";

    if (!total) {
      grid.innerHTML =
        '<div class="card col-span-full p-12 text-center">' +
        '<div class="w-16 h-16 mx-auto rounded-2xl bg-gradient-sunset text-white flex items-center justify-center mb-4">' +
        '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></div>' +
        '<h3 class="font-display text-lg font-bold text-navy-900 mb-1">' + t("dash.empty.t") + '</h3>' +
        '<p class="text-slate-500 text-sm mb-6">' + t("dash.empty.d") + '</p>' +
        '<button id="create-cv-empty" class="btn btn-primary">' + t("dash.new") + '</button>' +
        '</div>';
      var emptyBtn = document.getElementById("create-cv-empty");
      if (emptyBtn) emptyBtn.addEventListener("click", createCv);
      document.getElementById("stat-last").textContent = "—";
      return;
    }

    var last = cvs[0].updated_at;
    document.getElementById("stat-last").textContent = formatDate(last);

    grid.innerHTML = "";
    cvs.forEach(function (cv) {
      var badge = TEMPLATE_BADGE_CLASS[cv.template] || TEMPLATE_BADGE_CLASS.modern;
      var label = t(TEMPLATE_LABEL_KEY[cv.template] || "tplModern");
      var name = cv.title || t("app.name");
      var card = document.createElement("div");
      card.className = "card card-hover p-6 flex flex-col gap-4";
      card.innerHTML =
        '<div class="flex items-start justify-between gap-3">' +
        '<span class="text-xs font-semibold px-3 py-1 rounded-full ' + badge + '">' + label + '</span>' +
        '<button type="button" class="btn btn-ghost-sm !p-2" data-del title="' + t("dash.delete") + '">' +
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>' +
        '</div>' +
        '<div>' +
        '<h3 class="font-display font-bold text-navy-900 truncate">' + escapeHtml(name) + '</h3>' +
        '<p class="text-xs text-slate-400 mt-1">' + t("dash.lastUpdated") + ' · ' + formatDate(cv.updated_at) + '</p>' +
        '</div>' +
        '<div>' +
        '<div class="flex justify-between text-xs font-semibold mb-1.5">' +
        '<span class="text-slate-500">' + t("dash.completion") + '</span>' +
        '<span class="text-navy-900">' + (cv.completion || 0) + '%</span></div>' +
        '<div class="progress-bar"><div class="progress-fill" style="width:' + (cv.completion || 0) + '%"></div></div>' +
        '</div>' +
        '<div class="flex gap-2 pt-1">' +
        '<a class="btn btn-primary flex-1 !py-2 !px-3 text-xs" href="/builder/' + cv.id + '">' + t("dash.edit") + '</a>' +
        '<a class="btn btn-secondary flex-1 !py-2 !px-3 text-xs" href="/preview/' + cv.id + '">' + t("dash.preview") + '</a>' +
        '<a class="btn btn-teal !py-2 !px-3 text-xs" href="/api/cv/' + cv.id + '/pdf?lang=' + currentLang() + '" target="_blank" rel="noopener">' + t("dash.pdf") + '</a>' +
        '</div>';

      card.querySelector("[data-del]").addEventListener("click", function () {
        if (window.confirm(t("dash.confirmDelete"))) {
          api("/api/cv/" + cv.id, { method: "DELETE" })
            .then(function () {
              toast(t("dash.deleted"), "success");
              renderCards(cvs.filter(function (c) { return c.id !== cv.id; }));
            })
            .catch(function (err) { toast(errorMessage(err.message), "error"); });
        }
      });

      grid.appendChild(card);
    });
  }

  function escapeHtml(text) {
    var div = document.createElement("div");
    div.textContent = String(text || "");
    return div.innerHTML;
  }

  function createCv() {
    api("/api/cvs", { method: "POST", body: JSON.stringify({ template: "modern" }) })
      .then(function (data) {
        window.location.href = "/builder/" + data.cv.id;
      })
      .catch(function (err) {
        toast(errorMessage(err.message), "error");
      });
  }

  document.addEventListener("DOMContentLoaded", function () {
    var createBtn = document.getElementById("create-cv-btn");
    if (createBtn) createBtn.addEventListener("click", createCv);

    api("/api/auth/session")
      .then(function (data) {
        if (!data.user) {
          window.location.href = "/login";
          return;
        }
        var welcome = document.querySelector("[data-i18n='dash.welcome']");
        if (welcome) welcome.textContent = t("dash.welcome", { name: data.user.full_name || data.user.email });
      })
      .catch(function () {});

    api("/api/cvs")
      .then(function (data) { renderCards(data.cvs || []); })
      .catch(function (err) {
        if (err.message === "unauthorized") {
          window.location.href = "/login";
        } else {
          toast(errorMessage(err.message), "error");
        }
      });
  });

  window.addEventListener("language-changed", function () {
    var welcome = document.querySelector("[data-i18n='dash.welcome']");
    if (!welcome) return;
    api("/api/auth/session").then(function (data) {
      if (data.user) welcome.textContent = t("dash.welcome", { name: data.user.full_name || data.user.email });
    }).catch(function () {});
    api("/api/cvs").then(function (data) { renderCards(data.cvs || []); }).catch(function () {});
  });
})();