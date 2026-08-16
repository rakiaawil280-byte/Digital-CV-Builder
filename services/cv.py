"""CV data helpers: defaults, bilingual picking and completion calculation."""

import uuid

# Sections that store both a Somali and an English variant.
# Only these fields are auto-translated by the AI endpoint.
TRANSLATABLE_FIELDS = (
    "about",
    "experience.description",
    "experience.achievements",
    "projects.description",
)


def new_personal():
    return {
        "full_name_so": "",
        "full_name_en": "",
        "title_so": "",
        "title_en": "",
        "phone": "",
        "email": "",
        "location": "",
        "linkedin": "",
        "website": "",
    }


def new_cv_data():
    return {
        "personal": new_personal(),
        "about_so": "",
        "about_en": "",
        "education": [],
        "experience": [],
        "skills": [],
        "projects": [],
        "languages": [],
        "certifications": [],
        "_trans": {},
    }


def new_entry(section):
    base = {"id": uuid.uuid4().hex}
    if section == "education":
        base.update({
            "school_so": "", "school_en": "",
            "degree_so": "", "degree_en": "",
            "field_so": "", "field_en": "",
            "start": "", "end": "",
            "location": "",
            "description_so": "", "description_en": "",
        })
    elif section == "experience":
        base.update({
            "role_so": "", "role_en": "",
            "company_so": "", "company_en": "",
            "start": "", "end": "",
            "location": "",
            "current": "",
            "description_so": "", "description_en": "",
            "achievements_so": "", "achievements_en": "",
        })
    elif section == "projects":
        base.update({
            "name_so": "", "name_en": "",
            "description_so": "", "description_en": "",
            "link": "",
            "technologies": "",
        })
    elif section == "languages":
        base.update({
            "language_so": "", "language_en": "",
            "proficiency_so": "", "proficiency_en": "",
        })
    elif section == "certifications":
        base.update({
            "name_so": "", "name_en": "",
            "org_so": "", "org_en": "",
            "date": "",
            "url": "",
        })
    return base


def pick(obj, key, lang):
    """Returns the value of a bilingual field for the given language,
    falling back to the other variant when the requested one is empty."""
    if not obj:
        return ""
    value = obj.get(f"{key}_{lang}") or obj.get(f"{key}_so") or obj.get(f"{key}_en") or ""
    return value or ""


def pick_strict(obj, key, lang):
    """Returns the value of a bilingual field for the given language ONLY.
    Used for auto-translated fields so an English document never shows the
    Somali source text when the translation is missing."""
    if not obj:
        return ""
    return obj.get(f"{key}_{lang}") or ""


def completion(data):
    """CV completion percentage based on the core sections."""
    if not data:
        return 0
    p = data.get("personal") or {}
    name = p.get("full_name_so") or p.get("full_name_en") or ""
    contact = p.get("email") or p.get("phone") or ""
    sections = [
        bool(name and contact),
        bool(data.get("about_so") or data.get("about_en")),
        bool(data.get("education")),
        bool(data.get("experience")),
        bool(data.get("skills")),
        bool(data.get("projects")),
    ]
    return round(sum(1 for s in sections if s) / len(sections) * 100)


def sanitize_data(raw):
    """Coerces incoming data into a well-formed CV dict, preserving user content."""
    data = new_cv_data()
    if not isinstance(raw, dict):
        return data

    raw_p = raw.get("personal") if isinstance(raw.get("personal"), dict) else {}
    data["personal"] = {
        "full_name_so": str(raw_p.get("full_name_so", "") or ""),
        "full_name_en": str(raw_p.get("full_name_en", "") or ""),
        "title_so": str(raw_p.get("title_so", "") or ""),
        "title_en": str(raw_p.get("title_en", "") or ""),
        "phone": str(raw_p.get("phone", "") or ""),
        "email": str(raw_p.get("email", "") or ""),
        "location": str(raw_p.get("location", "") or ""),
        "linkedin": str(raw_p.get("linkedin", "") or ""),
        "website": str(raw_p.get("website", "") or ""),
    }
    data["about_so"] = str(raw.get("about_so", "") or "")
    data["about_en"] = str(raw.get("about_en", "") or "")
    data["skills"] = [str(s) for s in raw.get("skills", []) if str(s).strip()]

    raw_trans = raw.get("_trans")
    data["_trans"] = (
        {str(k): str(v) for k, v in raw_trans.items()}
        if isinstance(raw_trans, dict)
        else {}
    )

    for section in ("education", "experience", "projects", "languages", "certifications"):
        items = raw.get(section)
        if not isinstance(items, list):
            items = []
        cleaned = []
        for item in items:
            if not isinstance(item, dict):
                continue
            entry = new_entry(section)
            for key, value in item.items():
                if key in entry and not key.startswith("id"):
                    entry[key] = str(value or "")
            cleaned.append(entry)
        data[section] = cleaned

    return data