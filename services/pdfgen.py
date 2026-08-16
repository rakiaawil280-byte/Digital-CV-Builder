"""Professional CV PDF generation using ReportLab (pure Python, no system deps).

Produces a clean A4 PDF for each of the three templates:
  - modern      : navy sidebar with contact + skills, purple accents
  - professional: navy header band, teal accents, single column
  - creative    : purple header band with orange/pink shapes, orange accents
"""

import html as html_lib
import io
import re

from reportlab.lib import colors
from reportlab.lib.enums import TA_JUSTIFY, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    HRFlowable,
    KeepTogether,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

from services.cv import pick, pick_strict

NAVY = colors.HexColor("#0F1E3F")
NAVY2 = colors.HexColor("#14264B")
PURPLE = colors.HexColor("#7C3AED")
TEAL = colors.HexColor("#0D9488")
PINK = colors.HexColor("#EC4899")
ORANGE = colors.HexColor("#F97316")
DARK = colors.HexColor("#1E293B")
GREY = colors.HexColor("#64748B")
DIVIDER = colors.HexColor("#E2E8F0")
CHIP_BG = colors.HexColor("#EEF2FF")
CHIP_BORDER = colors.HexColor("#C7D2FE")
SIDEBAR_DIVIDER = colors.HexColor("#2A3E6B")
LIGHT_BLUE = colors.HexColor("#7DD3FC")
LIGHT_PURPLE = colors.HexColor("#C4B5FD")
LIGHT_TEXT = colors.HexColor("#E2E8F0")

LABELS = {
    "en": {
        "about": "Professional Summary", "experience": "Work Experience", "education": "Education",
        "skills": "Skills", "projects": "Projects", "contact": "Contact",
        "phone": "Phone", "email": "Email", "location": "Location",
        "languages": "Languages", "certifications": "Certifications",
        "current": "Present", "achievements": "Achievements",
    },
    "so": {
        "about": "Guud Ahaan", "experience": "Khibrada Shaqada", "education": "Waxbarasho",
        "skills": "Xirfadaha", "projects": "Mashaariicda", "contact": "Xiriir",
        "phone": "Tilifoonka", "email": "Email", "location": "Goobta",
        "languages": "Luuqadaha", "certifications": "Shahaadooyinka",
        "current": "Hadda", "achievements": "Guulaha",
    },
}

_ROW_STYLE = TableStyle([
    ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ("LEFTPADDING", (0, 0), (-1, -1), 0),
    ("RIGHTPADDING", (0, 0), (-1, -1), 0),
    ("TOPPADDING", (0, 0), (-1, -1), 0),
    ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
])


def esc(text):
    return html_lib.escape(str(text or ""))


def _clean_lines(value):
    text = str(value or "").replace("\r\n", "\n").replace("\r", "\n")
    kept = []
    for line in text.split("\n"):
        line = re.sub(r"\*\*(en|so)\*\*", "", line, flags=re.I)
        line = re.sub(r"__(en|so)__", "", line, flags=re.I)
        if re.sub(r"[*_~`]", "", line).strip().lower() in ("en", "so"):
            continue
        kept.append(line)
    text = "\n".join(kept)
    text = re.sub(r"^\s{0,3}#{1,6}\s*", "", text, flags=re.M)
    text = re.sub(r"^\s*[-+*]\s+", "", text, flags=re.M)
    text = re.sub(r"^\s*\d+[.)]\s+", "", text, flags=re.M)
    return text


def plain_text(value):
    if not value:
        return ""
    text = _clean_lines(value)
    if text.strip().lower() in ("en", "so"):
        return ""
    text = re.sub(r"\*\*([^*]+)\*\*", r"\1", text)
    text = re.sub(r"__([^_]+)__", r"\1", text)
    text = re.sub(r"~~([^~]+)~~", r"\1", text)
    text = re.sub(r"\*([^*]+)\*", r"\1", text)
    text = re.sub(r"`([^`]+)`", r"\1", text)
    return text.strip()


def esc_html(value):
    if not value:
        return ""
    text = _clean_lines(value)
    if text.strip().lower() in ("en", "so"):
        return ""
    s = clean_text(value)
    s = html_lib.escape(s, quote=False)
    s = re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", s)
    s = re.sub(r"__([^_]+)__", r"<b>\1</b>", s)
    s = re.sub(r"~~([^~]+)~~", r"<strike>\1</strike>", s)
    s = re.sub(r"`([^`]+)`", r"<code>\1</code>", s)
    s = re.sub(r"\*([^*]+)\*", r"<i>\1</i>", s)
    return s


def clean_text(value):
    return _clean_lines(value).strip()


def _wrap(canvas, text, font, size, max_width):
    words = (text or "").split()
    if not words:
        return [""]
    lines, current = [], ""
    for word in words:
        candidate = (current + " " + word).strip() if current else word
        if canvas.stringWidth(candidate, font, size) <= max_width:
            current = candidate
        else:
            if current:
                lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def generate_cv_pdf(cv, lang="en"):
    data = cv.get("data") or {}
    personal = data.get("personal") or {}
    template = cv.get("template") or "modern"
    lang = lang if lang in ("so", "en") else "en"

    name = plain_text(pick(personal, "full_name", lang))
    title = plain_text(pick(personal, "title", lang))

    def _dedupe(items):
        seen, out = set(), []
        for it in items:
            if not it:
                continue
            key = re.sub(r"\s+", " ", it).strip().lower()
            if key not in seen:
                seen.add(key)
                out.append(it)
        return out

    phone = plain_text(personal.get("phone", ""))
    email = plain_text(personal.get("email", ""))
    location = plain_text(personal.get("location", ""))
    linkedin = plain_text(personal.get("linkedin", ""))
    website = plain_text(personal.get("website", ""))
    # Two contact rows: Phone | Email | Location, then LinkedIn | Portfolio.
    row2_items = []
    if linkedin:
        row2_items.append("LinkedIn: " + linkedin)
    if website:
        row2_items.append("Portfolio: " + website)
    contact_rows = [_dedupe([phone, email, location]), row2_items]

    about = pick_strict(data, "about", lang)
    skills = [s for s in (plain_text(x) for x in (data.get("skills") or [])) if s and s.lower() not in ("en", "so")]
    experience = data.get("experience") or []
    education = data.get("education") or []
    projects = data.get("projects") or []
    languages = data.get("languages") or []
    certifications = data.get("certifications") or []

    buffer = io.BytesIO()
    doc = BaseDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=14 * mm,
        bottomMargin=14 * mm,
    )

    if template == "modern":
        sidebar_w = 62 * mm
        content_w = A4[0] - sidebar_w - 16 * mm - 2 * mm
        frame = Frame(
            sidebar_w + 2 * mm, 12 * mm, content_w, A4[1] - 24 * mm,
            id="main", leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0,
        )
        background = lambda c, d: _modern_sidebar(c, name, title, contact_rows, skills, languages, sidebar_w, lang)
    elif template == "creative":
        content_w = A4[0] - 32 * mm
        frame = Frame(
            16 * mm, 14 * mm, content_w, A4[1] - 64 * mm,
            id="main", leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0,
        )
        background = lambda c, d: _creative_header(c, name, title, contact_rows)
    else:  # professional
        content_w = A4[0] - 32 * mm
        frame = Frame(
            16 * mm, 14 * mm, content_w, A4[1] - 60 * mm,
            id="main", leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0,
        )
        background = lambda c, d: _professional_header(c, name, title, contact_rows)

    doc.addPageTemplates([PageTemplate(id="page", frames=[frame], onPage=background)])
    story = _build_story(
        template, lang, content_w, about, skills, experience, education, projects, languages, certifications
    )
    doc.build(story)
    buffer.seek(0)
    return buffer.getvalue()


def _year_key(value):
    m = re.search(r"(\d{4})", str(value or ""))
    return int(m.group(1)) if m else -1


def _experience_sorted(items):
    return sorted(items, key=lambda i: _year_key(i.get("end") or i.get("start")), reverse=True)


def _build_story(template, lang, width, about, skills, experience, education, projects, languages, certifications):
    labels = LABELS[lang]
    accent = PURPLE if template == "modern" else (ORANGE if template == "creative" else TEAL)
    body_color = DARK

    heading_style = ParagraphStyle(
        "heading", fontName="Helvetica-Bold", fontSize=11, leading=13, textColor=NAVY,
        spaceBefore=12, spaceAfter=5,
    )
    body = ParagraphStyle(
        "body", fontName="Helvetica", fontSize=9.5, leading=13.6, textColor=body_color,
        alignment=TA_JUSTIFY, spaceAfter=6,
    )
    title_left = ParagraphStyle(
        "titleLeft", fontName="Helvetica-Bold", fontSize=10, leading=12.5, textColor=NAVY,
    )
    dates = ParagraphStyle(
        "dates", fontName="Helvetica-Oblique", fontSize=8.5, leading=12.5,
        textColor=GREY, alignment=TA_RIGHT,
    )
    desc = ParagraphStyle(
        "desc", fontName="Helvetica", fontSize=9.3, leading=12.8, textColor=body_color,
        alignment=TA_JUSTIFY, spaceAfter=4,
    )
    bullet = ParagraphStyle(
        "bullet", fontName="Helvetica", fontSize=9.3, leading=12.6, textColor=DARK,
        alignment=TA_JUSTIFY, leftIndent=11, bulletIndent=0, spaceAfter=2,
        bulletFontName="Helvetica-Bold", bulletFontSize=9.3,
    )
    project = ParagraphStyle(
        "project", fontName="Helvetica-Bold", fontSize=10, leading=12.5, textColor=NAVY, spaceAfter=1,
    )

    def bullet_paragraphs(text):
        """Renders multi-line text as professional bullet points."""
        items = []
        for line in str(text or "").split("\n"):
            line = esc_html(line)
            if line:
                items.append(Paragraph(line or "&nbsp;", bullet, bulletText="\u2022"))
        return items

    def keep_head(chunks):
        """Keeps the header row glued to the first body block, but lets the rest
        flow across pages so long content is never cut off or overflowed."""
        if not chunks:
            return []
        if len(chunks) == 1:
            return chunks
        return [KeepTogether(chunks[:2])] + chunks[2:]

    def heading(text):
        return [
            HRFlowable(width="100%", thickness=1.6, color=accent, spaceBefore=12, spaceAfter=1),
            Paragraph(esc(text), heading_style),
            HRFlowable(width="100%", thickness=0.5, color=DIVIDER, spaceAfter=6),
        ]

    def header_row(left_html, right_text):
        row = Table(
            [[Paragraph(left_html or "&nbsp;", title_left), Paragraph(esc(right_text), dates)]],
            colWidths=[width - 45 * mm, 45 * mm],
        )
        row.setStyle(_ROW_STYLE)
        return row

    story = []

    if about:
        story += heading(labels["about"])
        story.append(Paragraph(esc_html(about) or "&nbsp;", body))

    if experience:
        story += heading(labels["experience"])
        for item in _experience_sorted(experience):
            role = esc(plain_text(pick(item, "role", lang)))
            company = esc(plain_text(pick(item, "company", lang)))
            exp_loc = esc(plain_text(item.get("location", "")))
            start = plain_text(item.get("start", ""))
            end = plain_text(item.get("end", ""))
            current = bool(item.get("current"))
            if current:
                period = (start or end) + " \u2014 " + labels["current"]
            else:
                period = " \u2014 ".join(x for x in (start, end) if x)
            pieces = [company, exp_loc]
            sub = " \u2014 ".join(x for x in pieces if x)
            left = role
            if role and sub:
                left = f"<b>{role}</b><br/><font color='#0D9488'>{sub}</font>"
            elif sub:
                left = f"<font color='#0D9488'>{sub}</font>"
            chunks = [header_row(left, period)]
            chunks += bullet_paragraphs(pick_strict(item, "description", lang))
            achievements = bullet_paragraphs(pick_strict(item, "achievements", lang))
            if achievements:
                chunks.append(Paragraph(
                    f"<font color='#0F766E'><b>{esc(labels['achievements'])}</b></font>",
                    ParagraphStyle("achLabel", parent=bullet, spaceBefore=4, bulletText=None, leftIndent=0, bulletIndent=0),
                ))
                chunks += achievements
            story += keep_head(chunks)

    if education:
        story += heading(labels["education"])
        for item in education:
            degree = esc(plain_text(pick(item, "degree", lang)))
            field = esc(plain_text(pick(item, "field", lang)))
            school = esc(plain_text(pick(item, "school", lang)))
            edu_loc = esc(plain_text(item.get("location", "")))
            period = plain_text(" \u2014 ".join(x for x in (item.get("start", ""), item.get("end", "")) if x))
            left = degree
            if degree and school:
                left = f"<b>{degree}</b><br/><font color='#0D9488'>{school}</font>"
            elif school:
                left = f"<font color='#0D9488'>{school}</font>"
            chunks = [header_row(left, period)]
            extra = [x for x in (field, edu_loc) if x]
            if extra:
                chunks.append(Paragraph(
                    f"<font color='#64748B'>{esc(' \u00b7 '.join(extra))}</font>",
                    ParagraphStyle("eduExtra", parent=bullet, spaceAfter=4, bulletText=None, leftIndent=0, bulletIndent=0),
                ))
            chunks += bullet_paragraphs(pick_strict(item, "description", lang))
            story += keep_head(chunks)

    if projects:
        story += heading(labels["projects"])
        for item in projects:
            name = esc_html(pick(item, "name", lang))
            link = esc(plain_text(item.get("link", "")))
            content = f"<b>{name}</b>" if name else ""
            if name and link:
                content += f" <font color='#64748B'>\u2014 {link}</font>"
            elif link:
                content = f"<font color='#64748B'>{link}</font>"
            chunks = [Paragraph(content or "&nbsp;", project)]
            chunks += bullet_paragraphs(pick_strict(item, "description", lang))
            techs = [plain_text(t) for t in _split_tech(item.get("technologies", ""))]
            if techs:
                chunks.append(_tech_chips(techs, width))
            story += keep_head(chunks)

    if languages:
        story += heading(labels["languages"])
        rows = []
        for item in languages:
            lang_name = esc(plain_text(pick(item, "language", lang) or item.get("language", "")))
            prof = esc(plain_text(pick(item, "proficiency", lang) or item.get("proficiency", "")))
            if lang_name:
                rows.append(Paragraph(
                    f"<b>{lang_name}</b>" + (f" <font color='#64748B'>\u2014 {prof}</font>" if prof else ""),
                    ParagraphStyle("lang", parent=bullet, spaceAfter=2, bulletText=None, leftIndent=0, bulletIndent=0),
                ))
        if rows:
            story.append(KeepTogether(rows))

    if certifications:
        story += heading(labels["certifications"])
        for item in certifications:
            cert_name = esc(plain_text(pick(item, "name", lang) or item.get("name", "")))
            org = esc(plain_text(pick(item, "org", lang) or item.get("org", "")))
            date = plain_text(item.get("date", ""))
            url = esc(plain_text(item.get("url", "")))
            if not cert_name and not org:
                continue
            cert_period = " \u2014 ".join(x for x in (cert_name or org, date) if x)
            chunks = []
            left = f"<b>{cert_name}</b>" if cert_name else ""
            if left and org:
                left += f"<br/><font color='#0D9488'>{org}</font>"
            elif org:
                left = f"<font color='#0D9488'>{org}</font>"
            row = Table([[Paragraph(left or "&nbsp;", title_left), Paragraph(esc(date or "&nbsp;"), dates)]],
                        colWidths=[width - 45 * mm, 45 * mm])
            row.setStyle(_ROW_STYLE)
            chunks.append(row)
            if url:
                chunks.append(Paragraph(
                    f"<font color='#64748B'>{url}</font>",
                    ParagraphStyle("certUrl", parent=bullet, spaceAfter=2, bulletText=None, leftIndent=0, bulletIndent=0),
                ))
            story += keep_head(chunks)

    if skills and template != "modern":
        story += heading(labels["skills"])
        story.append(_skills_chips(skills, width))

    if not story:
        # A CV whose user content lives only in the design elements drawn by
        # onPage (modern sidebar / header band: name, title, contacts, skills,
        # languages) must still produce at least one page. Otherwise ReportLab
        # emits a 0-page PDF and the name would never appear in the document.
        story.append(Spacer(1, 1))

    return story


def _split_tech(value):
    if not value:
        return []
    parts = re.split(r"[,;]+", str(value))
    out = []
    for p in parts:
        p = plain_text(p).replace("#", "").strip()
        if p and p.lower() not in ("en", "so"):
            out.append(p)
    return out


def _tech_chips(techs, width):
    return _skills_chips(techs, width)


def _skills_chips(skills, width):
    cols = 3
    chip = ParagraphStyle(
        "chip", fontName="Helvetica", fontSize=8.5, leading=11, textColor=colors.HexColor("#334155"),
    )
    items = [Paragraph(esc(s), chip) for s in skills]
    count = ((len(items) + cols - 1) // cols) * cols
    padded = items + [Paragraph("&nbsp;", chip)] * (count - len(items))
    rows = [padded[i:i + cols] for i in range(0, count, cols)]
    table = Table(rows, colWidths=[(width - 4) / cols] * cols, hAlign="LEFT")
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), CHIP_BG),
        ("BOX", (0, 0), (-1, -1), 0.5, CHIP_BORDER),
        ("INNERGRID", (0, 0), (-1, -1), 0.5, CHIP_BORDER),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    return table


def _modern_sidebar(canvas, name, title, contact_rows, skills, languages, sidebar_w, lang):
    labels = LABELS[lang]
    canvas.saveState()
    canvas.setFillColor(NAVY)
    canvas.rect(0, 0, sidebar_w, A4[1], stroke=0, fill=1)
    canvas.setFillColor(PURPLE)
    canvas.rect(sidebar_w, 0, 1.6 * mm, A4[1], stroke=0, fill=1)

    x = 9 * mm
    max_width = sidebar_w - 16 * mm
    y = A4[1] - 16 * mm

    canvas.setFillColor(colors.white)
    canvas.setFont("Helvetica-Bold", 17)
    for line in _wrap(canvas, name, "Helvetica-Bold", 17, max_width):
        canvas.drawString(x, y, line)
        y -= 19

    if title:
        canvas.setFont("Helvetica", 10)
        canvas.setFillColor(LIGHT_BLUE)
        for line in _wrap(canvas, title, "Helvetica", 10, max_width):
            canvas.drawString(x, y, line)
            y -= 13

    y -= 5
    canvas.setStrokeColor(SIDEBAR_DIVIDER)
    canvas.setLineWidth(0.6)
    canvas.line(x, y, sidebar_w - 9 * mm, y)
    y -= 9

    canvas.setFont("Helvetica-Bold", 9)
    canvas.setFillColor(LIGHT_PURPLE)
    canvas.drawString(x, y, labels["contact"])
    y -= 5
    canvas.setFont("Helvetica", 8.5)
    canvas.setFillColor(LIGHT_TEXT)
    for row_i, row in enumerate(contact_rows):
        for line in row:
            for part in _wrap(canvas, line, "Helvetica", 8.5, max_width):
                canvas.drawString(x, y, part)
                y -= 11
        if row_i == 0 and len(contact_rows) > 1 and contact_rows[1]:
            y -= 5
    if any(contact_rows):
        y -= 4

    if skills:
        canvas.setFont("Helvetica-Bold", 9)
        canvas.setFillColor(LIGHT_PURPLE)
        canvas.drawString(x, y, labels["skills"])
        y -= 5
        canvas.setFont("Helvetica", 8.5)
        canvas.setFillColor(colors.white)
        for skill in skills:
            for part in _wrap(canvas, "\u2022 " + skill, "Helvetica", 8.5, max_width):
                canvas.drawString(x, y, part)
                y -= 11
        y -= 4

    lang_items = []
    for item in languages:
        lang_name = plain_text(pick(item, "language", lang) or item.get("language", ""))
        prof = plain_text(pick(item, "proficiency", lang) or item.get("proficiency", ""))
        if lang_name:
            lang_items.append(lang_name + (f" \u2014 {prof}" if prof else ""))

    if lang_items:
        canvas.setFont("Helvetica-Bold", 9)
        canvas.setFillColor(LIGHT_PURPLE)
        canvas.drawString(x, y, labels["languages"])
        y -= 5
        canvas.setFont("Helvetica", 8.5)
        canvas.setFillColor(colors.white)
        for lang_item in lang_items:
            for part in _wrap(canvas, "\u2022 " + lang_item, "Helvetica", 8.5, max_width):
                canvas.drawString(x, y, part)
                y -= 11

    canvas.restoreState()


def _professional_header(canvas, name, title, contact_rows):
    band = A4[1] - 40 * mm
    canvas.saveState()
    canvas.setFillColor(NAVY2)
    canvas.rect(0, band, A4[0], 40 * mm, stroke=0, fill=1)
    canvas.setFillColor(TEAL)
    canvas.rect(0, band, A4[0], 1.1 * mm, stroke=0, fill=1)

    y = A4[1] - 18 * mm
    canvas.setFillColor(colors.white)
    canvas.setFont("Helvetica-Bold", 21)
    for line in _wrap(canvas, name, "Helvetica-Bold", 21, 110 * mm):
        canvas.drawString(16 * mm, y, line)
        y -= 22
    if title:
        canvas.setFont("Helvetica", 10)
        canvas.setFillColor(LIGHT_BLUE)
        for line in _wrap(canvas, title, "Helvetica", 10, 110 * mm):
            canvas.drawString(16 * mm, y, line)
            y -= 13

    canvas.setFont("Helvetica", 8.5)
    canvas.setFillColor(LIGHT_TEXT)
    yy = A4[1] - 12 * mm
    block_w = 58 * mm
    for row in contact_rows:
        if not row:
            continue
        joined = "  \u00b7  ".join(row)
        for part in _wrap(canvas, joined, "Helvetica", 8.5, block_w):
            width = canvas.stringWidth(part, "Helvetica", 8.5)
            canvas.drawString(A4[0] - 15 * mm - width, yy, part)
            yy -= 4.4 * mm
        yy -= 1.6 * mm

    canvas.restoreState()


def _creative_header(canvas, name, title, contact_rows):
    band = A4[1] - 52 * mm
    canvas.saveState()
    canvas.setFillColor(colors.HexColor("#1F1440"))
    canvas.rect(0, band, A4[0], 52 * mm, stroke=0, fill=1)
    canvas.setFillColor(ORANGE)
    canvas.circle(172 * mm, band + 40 * mm, 15 * mm, stroke=0, fill=1)
    canvas.setFillColor(PINK)
    canvas.circle(190 * mm, band + 28 * mm, 8 * mm, stroke=0, fill=1)

    y = A4[1] - 18 * mm
    canvas.setFillColor(colors.white)
    canvas.setFont("Helvetica-Bold", 22)
    for line in _wrap(canvas, name, "Helvetica-Bold", 22, 130 * mm):
        canvas.drawString(16 * mm, y, line)
        y -= 23
    if title:
        canvas.setFont("Helvetica", 11)
        canvas.setFillColor(colors.HexColor("#FDBA74"))
        for line in _wrap(canvas, title, "Helvetica", 11, 130 * mm):
            canvas.drawString(16 * mm, y, line)
            y -= 14

    canvas.setFont("Helvetica", 8.5)
    canvas.setFillColor(LIGHT_TEXT)
    yy = band + 7 * mm
    block_w = 120 * mm
    for row in contact_rows:
        if not row:
            continue
        joined = "  \u00b7  ".join(row)
        for part in _wrap(canvas, joined, "Helvetica", 8.5, block_w):
            canvas.drawString(16 * mm, yy, part)
            yy -= 4.4 * mm
        yy -= 1.6 * mm

    canvas.restoreState()
