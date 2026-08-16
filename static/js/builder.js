/* CV Builder: form editing, live preview, autosave, AI translation. */
(function () {
  "use strict";

  var cvId = window.CV_ID;
  var cv = null;
  var template = "modern";
  var uiLang = currentLang();
  var saveTimer = null;
  var translateTimer = null;
  var translating = false;
  var statusEl, statusDot, statusText;

  var sheetEl = null;

  var FIELDS = {
    "personal.full_name": { bilingual: true, key: "full_name" },
    "personal.title": { bilingual: true, key: "title" },
    "personal.phone": { single: true, key: "phone" },
    "personal.email": { single: true, key: "email" },
    "personal.location": { single: true, key: "location" },
    "personal.linkedin": { single: true, key: "linkedin" },
    "personal.website": { single: true, key: "website" },
    "about": { translatable: true, key: "about" },
    "education.school": { bilingual: true, key: "school" },
    "education.degree": { bilingual: true, key: "degree" },
    "education.field": { bilingual: true, key: "field" },
    "education.location": { single: true, key: "location" },
    "education.start": { single: true, key: "start" },
    "education.end": { single: true, key: "end" },
    "education.description": { bilingual: true, key: "description" },
    "experience.role": { bilingual: true, key: "role" },
    "experience.company": { bilingual: true, key: "company" },
    "experience.location": { single: true, key: "location" },
    "experience.current": { checkbox: true, key: "current" },
    "experience.start": { single: true, key: "start" },
    "experience.end": { single: true, key: "end" },
    "experience.description": { translatable: true, key: "description" },
    "experience.achievements": { translatable: true, key: "achievements" },
    "projects.name": { bilingual: true, key: "name" },
    "projects.link": { single: true, key: "link" },
    "projects.technologies": { single: true, key: "technologies" },
    "projects.description": { translatable: true, key: "description" },
    "languages.language": { bilingual: true, key: "language" },
    "languages.proficiency": { bilingual: true, key: "proficiency" },
    "certifications.name": { bilingual: true, key: "name" },
    "certifications.org": { bilingual: true, key: "org" },
    "certifications.date": { single: true, key: "date" },
    "certifications.url": { single: true, key: "url" }
  };

  var TEMPLATE_IDS = {
    education: "tpl-education",
    experience: "tpl-experience",
    projects: "tpl-project",
    languages: "tpl-language",
    certifications: "tpl-certification"
  };

  var SECTIONS = ["education", "experience", "projects", "languages", "certifications"];

  function uid() {
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  }

  function blankEntry(section) {
    var entry = { id: uid() };
    var keys =
      section === "education"
        ? ["school", "degree", "field", "location", "start", "end", "description"]
        : section === "experience"
        ? ["role", "company", "location", "current", "start", "end", "description", "achievements"]
        : section === "projects"
        ? ["name", "description", "link", "technologies"]
        : section === "languages"
        ? ["language", "proficiency"]
        : ["name", "org", "date", "url"];
    keys.forEach(function (k) {
      if (k === "start" || k === "end" || k === "link" || k === "location" || k === "technologies" || k === "date" || k === "url" || k === "current") entry[k] = "";
      else { entry[k + "_so"] = ""; entry[k + "_en"] = ""; }
    });
    return entry;
  }

  function targetFor(fieldKey, entryId) {
    if (fieldKey === "about") return cv;
    var section = fieldKey.split(".")[0];
    if (section === "personal") return cv.personal;
    return cv[section].find(function (e) { return e.id === entryId; });
  }

  function readValue(def, target) {
    if (!target) return "";
    if (def.checkbox) return !!target[def.key];
    if (def.bilingual) return target[def.key + "_" + uiLang] || target[def.key + "_so"] || target[def.key + "_en"] || "";
    // Translated fields never fall back to Somali: English mode shows English only.
    if (def.translatable) return target[def.key + "_" + uiLang] || "";
    return target[def.key] || "";
  }

  function writeValue(def, target, value, fieldKey, entryId) {
    if (!target) return;
    if (def.checkbox) {
      target[def.key] = !!value;
    } else if (def.bilingual) {
      // Only update the active-language variant so the other language's
      // original text is never overwritten (spec: switching languages must
      // never replace the original content). Read-view falls back below.
      target[def.key + "_" + uiLang] = value;
    } else if (def.translatable) {
      target[def.key + "_" + uiLang] = value;
      if (!cv._trans) cv._trans = {};
      var marker = transMarker(fieldKey, entryId);
      if (uiLang === "so") {
        // Somali source changed → the English version is now stale.
        cv._trans[marker] = "";
      } else {
        // User edited the English version manually → mark it as current.
        cv._trans[marker] = target[def.key + "_so"] || "";
      }
    } else {
      target[def.key] = value;
    }
  }

  /* Stable key used to remember which Somali text was last translated. */
  function transMarker(fieldKey, entryId) {
    if (fieldKey === "about") return "about";
    var parts = fieldKey.split(".");
    return parts[0] + "." + (entryId || "") + "." + parts[1];
  }

  // ------------------------------------------------------------ rendering
  function syncForm() {
    document.querySelectorAll("[data-field]").forEach(function (input) {
      if (input.closest(".entry")) return;
      var def = FIELDS[input.getAttribute("data-field")];
      if (!def) return;
      var target = targetFor(input.getAttribute("data-field"));
      input.value = readValue(def, target);
    });
  }

  function renderEntries(section) {
    var listEl = document.getElementById(section + "-list");
    var tpl = document.getElementById(TEMPLATE_IDS[section]);
    if (!listEl || !tpl) return;
    listEl.innerHTML = "";
    (cv[section] || []).forEach(function (item) {
      var frag = tpl.content.cloneNode(true);
      var card = frag.querySelector(".entry");
      card.dataset.id = item.id;
      frag.querySelectorAll("[data-field]").forEach(function (input) {
        var def = FIELDS[input.getAttribute("data-field")];
        var value = readValue(def, targetFor(input.getAttribute("data-field"), item.id));
        if (def.checkbox) input.checked = value;
        else input.value = value;
      });
      applyI18nTree(frag);
      frag.querySelector(".entry-delete").addEventListener("click", function () {
        removeEntry(section, item.id);
      });
      listEl.appendChild(frag);
    });
  }

  function renderSkills() {
    var wrap = document.getElementById("skills-chips");
    if (!wrap) return;
    wrap.innerHTML = "";
    cv.skills.forEach(function (skill, index) {
      var chip = document.createElement("span");
      chip.className = "chip";
      chip.innerHTML = esc(skill) + ' <button type="button" data-skill-index="' + index + '" aria-label="remove">&times;</button>';
      chip.querySelector("button").addEventListener("click", function () {
        cv.skills.splice(index, 1);
        renderSkills();
        updatePreview();
        scheduleSave();
      });
      wrap.appendChild(chip);
    });
  }

  function updatePreview() {
    if (sheetEl) renderSheet(sheetEl, cv, uiLang, template);
  }

  function updateDownloadLinks() {
    var href = "/api/cv/" + cvId + "/pdf?lang=" + uiLang;
    ["download-pdf", "download-pdf-top", "download-pdf-mobile"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.dataset.href = href;
    });
  }

  // ------------------------------------------------------------ autosave
  function setStatus(state) {
    if (!statusDot || !statusText) return;
    statusDot.className = "status-dot " +
      (state === "saved-explicit" || state === "error-explicit"
        ? (state === "saved-explicit" ? "saved" : "error")
        : state);
    statusText.textContent =
      state === "saving" ? t("bld.saveStatus.saving")
      : state === "error" ? t("bld.saveStatus.error")
      : state === "translating" ? t("bld.saveStatus.translating")
      : state === "saved-explicit" ? t("bld.saveCvOk")
      : state === "error-explicit" ? t("bld.saveCvFail")
      : t("bld.saveStatus.saved");
  }

  function scheduleSave() {
    setStatus("saving");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { save(false); }, 700);
  }

  /* Sends the full CV to the existing API. Updates the current CV when it
     already exists, otherwise creates it first. Resolves true only after the
     server confirms the save. */
  async function persist(showToast) {
    try {
      var payload;
      if (cvId) {
        // CV already exists → UPDATE it (no duplicates are created).
        payload = { data: cv, template: template, lang: uiLang };
        var res = await api("/api/cv/" + cvId, {
          method: "PUT",
          body: JSON.stringify(payload)
        });
        if (res && typeof res.completion === "number") cv.completion = res.completion;
      } else {
        // New CV → CREATE it first, then fill it with the current data.
        var created = await api("/api/cvs", {
          method: "POST",
          body: JSON.stringify({ template: template, lang: uiLang })
        });
        if (created && created.cv && created.cv.id) {
          cvId = created.cv.id;
          payload = { data: cv, template: template, lang: uiLang };
          await api("/api/cv/" + cvId, {
            method: "PUT",
            body: JSON.stringify(payload)
          });
          updateDownloadLinks();
        }
      }
      if (showToast) toast(t("toast.saved"), "success");
      // Ensure any missing translations are generated when the CV is saved.
      scheduleTranslate();
      return true;
    } catch (err) {
      if (showToast) toast(errorMessage(err.message), "error");
      return false;
    }
  }

  async function save(showToast) {
    setStatus("saving");
    var ok = await persist(showToast);
    setStatus(ok ? "saved" : "error");
  }

  /* Explicit "Save CV" button: performs a real save and only reports success
     after the server has confirmed it. */
  async function explicitSave() {
    var btn = document.getElementById("save-cv");
    if (btn) btn.disabled = true;
    setStatus("saving");
    var ok = await persist(false);
    if (ok) {
      setStatus("saved-explicit");
      toast(t("bld.saveCvOk"), "success");
    } else {
      setStatus("error-explicit");
      toast(t("bld.saveCvFail"), "error");
    }
    if (btn) btn.disabled = false;
  }

  // ------------------------------------------------------------ translation
  /* Collects translatable fields whose English version is missing, corrupted
     (English === Somali, e.g. left over from a failed translation) or stale
     (Somali edited after the last successful translation).
     Only About Me, Experience Responsibilities/Achievements and Project
     Description are auto-translated. */
  function collectTranslations() {
    var needed = [];
    function consider(fieldKey, entryId, soText, enText, marker) {
      if (!soText) return;
      if (enText && enText !== soText && (marker === undefined || marker === soText)) return;
      needed.push({ fieldKey: fieldKey, entryId: entryId, so: soText });
    }
    consider("about", null, cv.about_so, cv.about_en, cv._trans.about);
    cv.experience.forEach(function (e) {
      consider("experience.description", e.id, e.description_so, e.description_en, cv._trans["experience." + e.id + ".description"]);
      consider("experience.achievements", e.id, e.achievements_so, e.achievements_en, cv._trans["experience." + e.id + ".achievements"]);
    });
    cv.projects.forEach(function (e) {
      consider("projects.description", e.id, e.description_so, e.description_en, cv._trans["projects." + e.id + ".description"]);
    });
    return needed;
  }

  /* Re-renders the form and live preview after translations complete. */
  function refreshAfterTranslation() {
    syncForm();
    SECTIONS.forEach(function (s) { renderEntries(s); });
    renderSkills();
    updatePreview();
  }

  /* Queues a translation pass shortly after the user stops interacting
     with a translatable field (finishes typing / moves elsewhere). */
  function scheduleTranslate() {
    if (translateTimer) clearTimeout(translateTimer);
    translateTimer = setTimeout(function () {
      translateTimer = null;
      if (translating) {
        scheduleTranslate();
        return;
      }
      ensureTranslations(true).then(function (done) {
        if (done) refreshAfterTranslation();
      });
    }, 450);
  }

  async function ensureTranslations(silent) {
    if (!cv) return false;
    if (!cv._trans) cv._trans = {};
    var needed = collectTranslations();
    if (!needed.length) return false;
    if (translating) return false;
    translating = true;
    setStatus("translating");
    try {
      var res = await api("/api/translate", {
        method: "POST",
        body: JSON.stringify({ texts: needed.map(function (n) { return n.so; }) })
      });
      if (res.error) throw new Error(res.error);
      needed.forEach(function (n, i) {
        var value = (res.translated && res.translated[i]) || n.so;
        if (n.fieldKey === "about") cv.about_en = value;
        else {
          var parts = n.fieldKey.split(".");
          var target = cv[parts[0]].find(function (e) { return e.id === n.entryId; });
          if (target) target[parts[1] + "_en"] = value;
        }
        cv._trans[transMarker(n.fieldKey, n.entryId)] = n.so;
      });
      await save(false);
      if (!silent) toast(t("toast.translated"), "success");
      return true;
    } catch (err) {
      // Do NOT persist the Somali text as a "translation" when the API fails.
      setStatus("saved");
      if (!silent) {
        var msg = err && err.message === "not_configured"
          ? t("toast.transNotConfigured")
          : t("toast.transError");
        toast(msg, "error");
      }
      return false;
    } finally {
      translating = false;
    }
  }

  // ------------------------------------------------------------ entries
  function addEntry(section) {
    cv[section].push(blankEntry(section));
    renderEntries(section);
    updatePreview();
    scheduleSave();
  }

  function removeEntry(section, id) {
    cv[section] = cv[section].filter(function (e) { return e.id !== id; });
    renderEntries(section);
    updatePreview();
    scheduleSave();
  }

  // ------------------------------------------------------------ steps
  function updateSteps() {
    var y = window.scrollY + 150;
    var active = "personal";
    ["education", "experience", "skills", "projects", "languages", "certifications"].forEach(function (key) {
      var el = document.getElementById("cv-" + key);
      if (el && el.getBoundingClientRect().top + window.scrollY <= y) active = key;
    });
    if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 140) active = "preview";
    document.querySelectorAll(".step-pill").forEach(function (pill) {
      pill.classList.toggle("step-active", pill.getAttribute("data-step") === active);
    });
  }

  // ------------------------------------------------------------ init
  async function init() {
    statusEl = document.getElementById("save-status");
    statusDot = document.getElementById("save-dot");
    statusText = document.getElementById("save-text");
    sheetEl = document.getElementById("cv-sheet");

    try {
      var res = await api("/api/cv/" + cvId);
      cv = res.cv.data || {};
      template = res.cv.template || "modern";
      cv.completion = res.cv.completion;
    } catch (err) {
      if (err.message === "unauthorized") window.location.href = "/login";
      else if (err.message === "not_found") window.location.href = "/dashboard";
      else toast(errorMessage(err.message), "error");
      return;
    }

    // ensure arrays exist
    SECTIONS.forEach(function (s) {
      if (!Array.isArray(cv[s])) cv[s] = [];
    });
    if (!Array.isArray(cv.skills)) cv.skills = [];
    if (!cv.personal) cv.personal = {};
    if (!cv._trans) cv._trans = {};

    document.querySelectorAll("#template-tabs .tpl-tab").forEach(function (tab) {
      tab.classList.toggle("tpl-active", tab.getAttribute("data-template") === template);
    });

    syncForm();
    SECTIONS.forEach(function (s) { renderEntries(s); });
    renderSkills();
    updatePreview();
    updateDownloadLinks();
    updateSteps();

    if (uiLang === "en") {
      // Translate on load, then re-render so the English text is shown immediately.
      ensureTranslations(true).then(function (translated) {
        if (translated) refreshAfterTranslation();
      });
    }
  }

  // ------------------------------------------------------------ events
  document.addEventListener("input", function (e) {
    var input = e.target;
    if (!input || !input.hasAttribute("data-field")) return;
    var fieldKey = input.getAttribute("data-field");
    var def = FIELDS[fieldKey];
    if (!def) return;
    var entry = input.closest(".entry");
    var entryId = entry ? entry.dataset.id : null;
    var value = def.checkbox ? input.checked : input.value;
    writeValue(def, targetFor(fieldKey, entryId), value, fieldKey, entryId);
    updatePreview();
    scheduleSave();
  });

  document.addEventListener("change", function (e) {
    var input = e.target;
    if (!input || !input.hasAttribute("data-field") || !FIELDS[input.getAttribute("data-field")].checkbox) return;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

  // Auto-translate when the user finishes typing a translatable field.
  document.addEventListener("focusout", function (e) {
    var input = e.target;
    if (!input || !input.hasAttribute("data-field")) return;
    var def = FIELDS[input.getAttribute("data-field")];
    if (def && def.translatable) scheduleTranslate();
  });

  document.getElementById("add-education").addEventListener("click", function () { addEntry("education"); });
  document.getElementById("add-experience").addEventListener("click", function () { addEntry("experience"); });
  document.getElementById("add-project").addEventListener("click", function () { addEntry("projects"); });
  document.getElementById("add-language").addEventListener("click", function () { addEntry("languages"); });
  document.getElementById("add-certification").addEventListener("click", function () { addEntry("certifications"); });

  var skillInput = document.getElementById("skill-input");
  var addSkillBtn = document.getElementById("add-skill");
  function addSkill() {
    var value = skillInput.value.trim();
    if (!value) return;
    if (cv.skills.indexOf(value) === -1) {
      cv.skills.push(value);
      renderSkills();
      updatePreview();
      scheduleSave();
    }
    skillInput.value = "";
    skillInput.focus();
  }
  addSkillBtn.addEventListener("click", addSkill);
  skillInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter") { e.preventDefault(); addSkill(); }
  });

  document.querySelectorAll("#template-tabs .tpl-tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      template = tab.getAttribute("data-template");
      document.querySelectorAll("#template-tabs .tpl-tab").forEach(function (t) {
        t.classList.toggle("tpl-active", t === tab);
      });
      updatePreview();
      scheduleSave();
    });
  });

  document.querySelectorAll(".step-pill").forEach(function (pill) {
    pill.addEventListener("click", function () {
      var key = pill.getAttribute("data-step");
      var target = key === "preview" ? document.getElementById("preview-panel") : document.getElementById("cv-" + key);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  ["download-pdf", "download-pdf-top", "download-pdf-mobile"].forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("click", function (e) {
      e.preventDefault();
      window.open(el.dataset.href || "/api/cv/" + cvId + "/pdf?lang=" + uiLang, "_blank");
    });
  });

  var saveCvBtn = document.getElementById("save-cv");
  if (saveCvBtn) saveCvBtn.addEventListener("click", explicitSave);

  window.addEventListener("scroll", updateSteps, { passive: true });

  window.addEventListener("language-changed", async function (e) {
    if (!cv) return;
    uiLang = e.detail.lang || "so";
    if (uiLang === "en") await ensureTranslations();
    syncForm();
    SECTIONS.forEach(function (s) { renderEntries(s); });
    renderSkills();
    updatePreview();
    updateDownloadLinks();
    updateSteps();
  });

  document.addEventListener("DOMContentLoaded", init);
})();