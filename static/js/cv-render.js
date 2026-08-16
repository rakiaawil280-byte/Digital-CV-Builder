/* Shared CV sheet renderer — used by the live builder preview and the
   standalone preview page. Renders the sheet for a given template + language.

   All user content is run through cleanText()/mdText() before being inserted,
   so raw Markdown markers (**, *, `, #, ~) and stray language tokens such as
   "en"/"so" NEVER appear in the rendered CV.
   Accepts either the full CV row ({ ... data }) or the raw data object.
   Empty sections are hidden automatically. */

window.renderSheet = function (sheet, cv, lang, template) {
  var data = (cv && (cv.data || cv)) || {};
  var personal = data.personal || {};
  var name = mdText(getVal(personal, "full_name", lang));
  var title = mdText(getVal(personal, "title", lang));
  var phone = stripMD(personal.phone || "");
  var email = stripMD(personal.email || "");
  var location = stripMD(personal.location || "");
  var linkedin = stripMD(personal.linkedin || "");
  var website = stripMD(personal.website || "");
  var about = mdText(data["about_" + lang] || "");
  var skills = (data.skills || [])
    .map(function (s) { return stripMD(s); })
    .filter(function (s) { return s; });
  var experience = data.experience || [];
  var education = data.education || [];
  var projects = data.projects || [];
  var languages = data.languages || [];
  var certifications = data.certifications || [];

  template = template || "modern";
  sheet.className = sheet.className.replace(/\btpl-\w+/g, "").trim() + " tpl-" + template;

  var hasAny =
    !!personal.full_name_so || !!personal.full_name_en || !!data.about_so || !!data.about_en ||
    !!experience.length || !!education.length || !!skills.length || !!projects.length ||
    !!languages.length || !!certifications.length;

  if (!hasAny) {
    sheet.innerHTML =
      '<div class="cv-empty">' +
      '<div style="font-size:20px;margin-bottom:8px">📄</div>' +
      (lang === "so"
        ? "Fadlan buuxi macluumaadkaaga — horudhaca ayaa halkan ku soo bixi doona."
        : "Fill in your information — your live preview will appear here.") +
      "</div>";
    return;
  }

  if (template === "modern") sheet.innerHTML = modernHTML();
  else if (template === "professional") sheet.innerHTML = professionalHTML();
  else sheet.innerHTML = creativeHTML();

  /* ============================== helpers ============================== */

  function L(key, l) {
    return (window.I18N[l] && window.I18N[l][key]) || window.I18N.en[key] || key;
  }

  /* Strict bilingual read for auto-translated fields: returns ONLY the value
     for the active language, never the Somali fallback. */
  function pickLang(obj, key, lang) {
    if (!obj) return "";
    return obj[key + "_" + lang] || "";
  }

  /* First contact row: Phone | Email | Location (non-empty, de-duplicated). */
  function contacts() {
    var items = [phone, email, location].filter(function (x) { return x; });
    var seen = {};
    return items.filter(function (x) {
      var t = x.replace(/\s+/g, " ").toLowerCase();
      if (seen[t]) return false;
      seen[t] = true;
      return true;
    });
  }

  /* Second contact row: LinkedIn | Portfolio (hidden when empty). */
  function contactRow2() {
    var out = [];
    if (linkedin) out.push({ label: "LinkedIn:", value: linkedin });
    if (website) out.push({ label: "Portfolio:", value: website });
    return out;
  }

  function period(item) {
    var start = stripMD(item.start || "");
    var end = stripMD(item.end || "");
    var txt = [start, end].filter(function (x) { return x; }).join(" — ");
    if (!txt) return "";
    if (item.current) {
      var from = start || end;
      return from ? (from + " — " + L("gen.current", lang)) : L("gen.current", lang);
    }
    return txt;
  }

  /* A named section: title bar + body. Empty inner → nothing. */
  function section(key, inner) {
    if (!inner) return "";
    return (
      '<div class="cv-section">' +
      '<div class="main-section-title">' + esc(L("gen." + key, lang)) + "</div>" +
      '<div class="section-body">' + inner + "</div>" +
      "</div>"
    );
  }

  function headEntry(titleText, subText, dateText) {
    var info = "";
    if (titleText) info += '<div class="entry-title">' + titleText + "</div>";
    if (subText) info += '<div class="entry-sub">' + subText + "</div>";
    return (
      '<div class="entry-head">' +
      '<div class="entry-info">' + info + "</div>" +
      (dateText ? '<div class="entry-date">' + dateText + "</div>" : "") +
      "</div>"
    );
  }

  /* Multi-line text → clean professional bullet points (one bullet per line). */
  function bullets(text) {
    if (!text) return "";
    var items = String(text)
      .split("\n")
      .map(function (line) { return mdText(line); })
      .filter(function (line) { return String(line).trim(); });
    if (!items.length) return "";
    return '<div class="cv-bullets">' +
      items.map(function (line) { return '<div class="cv-bullet">' + line + "</div>"; }).join("") +
      "</div>";
  }

  /* A small sub-label used above achievements etc. */
  function miniLabel(key) {
    return '<div class="mini-label">' + esc(L("gen." + key, lang)) + "</div>";
  }

  /* ============================== sections ============================== */

  function experienceHTML() {
    if (!experience.length) return "";
    var newestFirst = experience.slice().sort(function (a, b) {
      return yearDesc(a.end || a.start) - yearDesc(b.end || b.start);
    });
    var h = "";
    newestFirst.forEach(function (item) {
      var role = mdText(getVal(item, "role", lang));
      var company = mdText(getVal(item, "company", lang));
      var expLoc = stripMD(item.location || "");
      var subBits = [company, expLoc].filter(function (x) { return x; });
      var subTitle = subBits.length ? subBits.join(", ") : "";
      var desc = bullets(mdText(pickLang(item, "description", lang)));
      var ach = bullets(mdText(pickLang(item, "achievements", lang)));
      h += '<div class="entry">' +
        headEntry(role, subTitle, esc(period(item)));
      if (desc) h += desc;
      if (ach) h += miniLabel("achievements") + ach;
      h += "</div>";
    });
    return section("experience", h);
  }

  function yearDesc(dateStr) {
    var m = /(\d{4})/.exec(String(dateStr || ""));
    return m ? -parseInt(m[1], 10) : -1;
  }

  function educationHTML() {
    if (!education.length) return "";
    var h = "";
    education.forEach(function (item) {
      var degree = mdText(getVal(item, "degree", lang));
      var field = mdText(getVal(item, "field", lang));
      var school = mdText(getVal(item, "school", lang));
      var eduLoc = stripMD(item.location || "");
      var subBits = [school].filter(function (x) { return x; });
      var extra = [field, eduLoc].filter(function (x) { return x; });
      var subTitle = subBits.join(", ");
      var desc = bullets(mdText(pickLang(item, "description", lang)));
      h += '<div class="entry">' +
        headEntry(degree, subTitle, esc(period(item)));
      if (extra.length) h += '<div class="entry-sub entry-sub-extra">' + esc(extra.join(" · ")) + "</div>";
      if (desc) h += desc;
      h += "</div>";
    });
    return section("education", h);
  }

  function projectsHTML() {
    if (!projects.length) return "";
    var h = "";
    projects.forEach(function (item) {
      var name = mdText(getVal(item, "name", lang));
      var link = stripMD(item.link || "");
      var techs = splitTech(item.technologies);
      var desc = mdText(pickLang(item, "description", lang));
      var techHTML = techs.length
        ? '<div class="skills-wrap">' + techs.map(function (t) {
            return '<span class="skill-tag">' + esc(t) + "</span>";
          }).join("") + "</div>"
        : "";
      h += '<div class="entry">';
      if (name) h += '<div class="entry-title">' + name + "</div>";
      if (link) h += '<div class="proj-link">' + esc(link) + "</div>";
      if (desc) h += '<div class="entry-desc">' + desc + "</div>";
      if (techHTML) h += techHTML;
      h += "</div>";
    });
    return section("projects", h);
  }

  function splitTech(t) {
    if (!t) return [];
    return String(t)
      .split(/[,;]+/)
      .map(function (s) { return stripMD(s).replace(/^#+\s*/, "").trim(); })
      .filter(function (s) { return s && !/^(en|so)$/i.test(s); });
  }

  function skillsHTML() {
    if (!skills.length) return "";
    var chips = skills
      .map(function (s) { return '<span class="skill-tag">' + mdText(s) + "</span>"; })
      .join("");
    return section("skills", '<div class="skills-wrap">' + chips + "</div>");
  }

  /* Languages: chips of "Language — Proficiency". */
  function languagesHTML() {
    if (!languages.length) return "";
    var rows = languages
      .filter(function (item) { return getVal(item, "language", lang); })
      .map(function (item) {
        var langName = mdText(getVal(item, "language", lang));
        var prof = mdText(pickLang(item, "proficiency", lang));
        return '<span class="skill-tag">' + langName + (prof ? " — " + prof : "") + "</span>";
      })
      .join("");
    if (!rows) return "";
    return section("languages", '<div class="skills-wrap">' + rows + "</div>");
  }

  function certificationsHTML() {
    if (!certifications.length) return "";
    var h = "";
    certifications.forEach(function (item) {
      var name = mdText(getVal(item, "name", lang));
      var org = mdText(getVal(item, "org", lang));
      var date = stripMD(item.date || "");
      var url = stripMD(item.url || "");
      if (!name && !org) return;
      var subBits = [org].filter(function (x) { return x; });
      h += '<div class="entry">' +
        headEntry(name, subBits.join(", "), esc(date || "")) +
        (url ? '<div class="proj-link">' + esc(url) + "</div>" : "") +
        "</div>";
    });
    return section("certifications", h);
  }

  function aboutHTML() {
    if (!about) return "";
    return section("about", '<div class="about-text">' + about + "</div>");
  }

  /* Languages shown in the modern sidebar too, as compact lines. */
  function sidebarLanguages() {
    var rows = languages
      .filter(function (item) { return getVal(item, "language", lang); })
      .map(function (item) {
        var langName = mdText(getVal(item, "language", lang));
        var prof = mdText(pickLang(item, "proficiency", lang));
        return '<div class="sb-skill">' + langName + (prof ? " — " + prof : "") + "</div>";
      })
      .join("");
    if (!rows) return "";
    return '<div><div class="sb-h">' + esc(L("gen.languages", lang)) + "</div>" + rows + "</div>";
  }

  /* ============================== templates ============================== */

  function modernHTML() {
    var contactRows = "";
    var row1 = contacts();
    var row2 = contactRow2();
    if (row1.length) {
      contactRows += '<div class="sb-contact-row">' +
        row1.map(function (c) {
          return '<span class="sb-contact">' + esc(c) + "</span>";
        }).join('<span class="sb-sep">·</span>') + "</div>";
    }
    if (row2.length) {
      contactRows += '<div class="sb-contact-row">' +
        row2.map(function (c) {
          return '<span class="sb-contact"><b>' + esc(c.label) + "</b> " + esc(c.value) + "</span>";
        }).join('<span class="sb-sep">·</span>') + "</div>";
    }
    var skillLines = skills
      .map(function (s) { return '<div class="sb-skill">' + mdText(s) + "</div>"; })
      .join("");
    return (
      '<div class="cv-sidebar">' +
      '<div><div class="sb-name">' + name + "</div>" +
      (title ? '<div class="sb-title">' + title + "</div>" : "") + "</div>" +
      (contactRows || skillLines || sidebarLanguages() ? '<div class="sb-divider"></div>' : "") +
      (contactRows
        ? '<div><div class="sb-h">' + esc(L("gen.contact", lang)) + "</div>" + contactRows + "</div>"
        : "") +
      (skillLines
        ? '<div><div class="sb-h">' + esc(L("gen.skills", lang)) + "</div>" + skillLines + "</div>"
        : "") +
      sidebarLanguages() +
      "</div>" +
      '<div class="cv-main">' +
      aboutHTML() + experienceHTML() + educationHTML() + projectsHTML() + certificationsHTML() +
      "</div>"
    );
  }

  function headerContactBlock() {
    var row1 = contacts();
    var row2 = contactRow2();
    var h = "";
    if (row1.length) {
      h += '<div class="hd-contact-row">' +
        row1.map(function (c) {
          return "<span>" + esc(c) + "</span>";
        }).join('<span class="hd-sep">·</span>') + "</div>";
    }
    if (row2.length) {
      h += '<div class="hd-contact-row">' +
        row2.map(function (c) {
          return "<span><b>" + esc(c.label) + "</b> " + esc(c.value) + "</span>";
        }).join('<span class="hd-sep">·</span>') + "</div>";
    }
    return h;
  }

  function professionalHTML() {
    var contactBlock = headerContactBlock();
    return (
      '<div class="cv-header">' +
      '<div class="hd-name">' + name + "</div>" +
      (title ? '<div class="hd-title">' + title + "</div>" : "") +
      (contactBlock ? '<div class="hd-contact">' + contactBlock + "</div>" : "") +
      "</div>" +
      '<div class="cv-main">' +
      aboutHTML() + experienceHTML() + educationHTML() +
      skillsHTML() + languagesHTML() + projectsHTML() + certificationsHTML() +
      "</div>"
    );
  }

  function creativeHTML() {
    var contactBlock = headerContactBlock();
    return (
      '<div class="cv-header">' +
      '<div class="hd-name">' + name + "</div>" +
      (title ? '<div class="hd-title">' + title + "</div>" : "") +
      (contactBlock ? '<div class="hd-contact">' + contactBlock + "</div>" : "") +
      "</div>" +
      '<div class="cv-main">' +
      aboutHTML() + skillsHTML() + languagesHTML() +
      experienceHTML() + educationHTML() + projectsHTML() + certificationsHTML() +
      "</div>"
    );
  }
};

/* Removes structural Markdown and stray language tokens from a string.
   Inline emphasis markers (**, *, _, `, ~) are left intact for mdText() to
   convert; use cleanText() for places that need plain text only. */
function cleanText(s) {
  if (s == null) return "";
  var text = String(s).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  var lines = [];
  text.split("\n").forEach(function (line) {
    line = line.replace(/\*\*(en|so)\*\*/gi, "").replace(/__(en|so)__/gi, "");
    var plain = line.replace(/[*_~`]/g, "").trim();
    if (/^(en|so)$/i.test(plain)) return; // drop "**en**" style language markers
    lines.push(line);
  });
  text = lines.join("\n");
  text = text.replace(/^\s{0,3}#{1,6}\s*/gm, "");  // Markdown headings
  text = text.replace(/^\s*[-+*]\s+/gm, "");       // bullet lists
  text = text.replace(/^\s*\d+[.)]\s+/gm, "");     // numbered lists
  return text;
}

/* Plain-only variant: strips all inline Markdown emphasis markers so the
   result contains no *, _, `, ~ at all (used for dates, phones, links). */
function stripMD(s) {
  if (s == null) return "";
  return cleanText(s).replace(/[*_~`]/g, "").trim();
}

/* Escapes and converts a safe subset of inline Markdown into HTML so
   "**bold**" renders as <b>bold</b> and nothing leaks as literal markers. */
function mdText(s) {
  var t = cleanText(s);
  if (t == null) return "";
  t = String(t).trim();
  if (!t) return "";
  if (/^(en|so)$/i.test(t)) return ""; // bare language token is never content
  var e = esc(t);
  e = e.replace(/\*\*([^\n*]+?)\*\*/g, "<b>$1</b>");
  e = e.replace(/__([^\n_]+?)__/g, "<b>$1</b>");
  e = e.replace(/~~([^\n~]+?)~~/g, "<s>$1</s>");
  e = e.replace(/\*([^\n*]+?)\*/g, "<i>$1</i>");
  e = e.replace(/`([^`\n]+?)`/g, "<code>$1</code>");
  return e;
}

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function L(key, l) {
  return (window.I18N[l] && window.I18N[l][key]) || window.I18N.en[key] || key;
}