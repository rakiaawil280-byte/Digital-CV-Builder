# 📄 Digital CV Builder

A modern, fully bilingual (🇸🇴 Somali / 🇬🇧 English) web application for building, customising, saving and downloading professional CVs.

**Tech stack:** Flask (Python) · Supabase (auth + database) · Tailwind CSS · HTML/CSS/JS · ReportLab (PDF) · AI translation API · Render (deployment)

---

## ✨ Features

- **Authentication** – Register, login, logout using Supabase Auth (email/password).
- **Dashboard** – Welcome message, CV list, CV completion percentage, simple statistics.
- **CV Builder** – Six sections: Personal Information, About Me, Education, Experience, Skills, Projects. Add / edit / delete entries inline.
- **Live Preview** – The CV updates in real time as you type (desktop: form on the left, preview on the right). Step flow: **Personal → Education → Experience → Skills → Projects → Preview**.
- **3 Professional Templates** – **Modern**, **Professional** and **Creative**, with a selector and mini previews.
- **Bilingual UI** – Somali and English for every label, button, message and instruction. Language switcher in the navbar. Default language: **Somali**.
- **Automatic Somali → English translation** – When the app language is switched to English, the About Me, Experience and Project description fields are automatically translated to professional English by an AI API. Both versions (`…_so` / `…_en`) are stored, the Somali original is never overwritten, and switching back shows the Somali text. The user can edit either language.
- **PDF Download** – A clean, professional A4 PDF is generated server-side (ReportLab) for the selected template and language.
- Fully **responsive** (desktop, laptop, tablet, mobile) with a polished SaaS-style UI (navy / purple / teal / pink / orange palette, gradients, soft shadows).

## 🗂 Project structure

```
.
├── app.py                  # Flask entry point
├── config.py               # Environment-variable configuration
├── db.py                   # Lazy Supabase client (server-side only)
├── auth.py                 # Session helpers + login guards
├── routes.py               # Pages, auth & JSON API routes
├── services/
│   ├── cv.py               # CV data helpers, completion %
│   ├── translation.py      # AI Somali → English translation
│   └── pdfgen.py           # ReportLab PDF generation (3 templates)
├── templates/              # Jinja2 templates (base, landing, auth, dashboard, builder, templates, preview)
├── static/
│   ├── css/                # style.css, cv-templates.css
│   └── js/                 # i18n.js, app.js, auth.js, dashboard.js, builder.js, cv-render.js, templates.js
├── supabase/schema.sql     # Database schema + Row Level Security
├── render.yaml             # Render blueprint
├── requirements.txt
└── README.md
```

## 🚀 Setup

### 1. Clone & install

```bash
pip install -r requirements.txt
```

### 2. Configure your `.env`

Copy `.env.example` to `.env` and fill in the values:

```bash
cp .env.example .env
```

| Variable            | Description                                                        |
| ------------------- | ------------------------------------------------------------------ |
| `SECRET_KEY`        | Flask secret key (use a long random string in production).         |
| `PORT`              | Local port (default `5000`).                                       |
| `FLASK_DEBUG`       | `1` in development, `0` in production.                             |
| `SUPABASE_URL`      | Your Supabase project URL, e.g. `https://xxxx.supabase.co`.        |
| `SUPABASE_KEY`      | Supabase **service_role** key (server-side only, never exposed).   |
| `AI_API_URL`        | OpenAI-compatible chat completions URL.                            |
| `AI_API_KEY`        | Your AI translation API key.                                       |
| `AI_MODEL`          | Model name, e.g. `gpt-4o-mini`.                                    |

> 🔒 `SUPABASE_KEY` and `AI_API_KEY` are used only on the server and are never sent to the browser. Keys are read from environment variables — never commit them.

### 3. Create the Supabase tables

1. Create a project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** and run the contents of [`supabase/schema.sql`](supabase/schema.sql).
3. In **Authentication → Providers → Email**, enable email sign-ups. For a seamless demo you can **disable “Confirm email”** so users are logged in immediately after registering (the app handles both cases).
4. Add the service_role key and project URL to your `.env`.

### 4. Run locally

```bash
python app.py
```

Then open `http://localhost:5000`.

## ☁️ Deploy to Render

1. Push this project to a Git repository (GitHub/GitLab).
2. On [render.com](https://render.com), click **New → Web Service** and select the repo.
3. Select **Python** as the runtime. Render will detect `render.yaml`, or configure manually:
   - **Build command:** `pip install -r requirements.txt`
   - **Start command:** `gunicorn app:app`
4. Add the environment variables from the table above (`render.yaml` also documents them).
5. Deploy. The root `/` page is the landing page.

## 🔊 Notes

- If `SUPABASE_URL` / `SUPABASE_KEY` are missing, public pages still render and a warning banner is shown; protected routes redirect to login.
- If the AI translation API is unavailable, translation gracefully falls back to the original text so the app never breaks.
- The CV completion percentage is derived from the six core sections.

## 🎓 University project

This application is suitable for a final-year Software Engineering project and demonstrates: full-stack web development, REST APIs, third-party service integration (Supabase, AI API), bilingual internationalisation, PDF generation, responsive UI design and secure cloud deployment.

© 2026 Digital CV Builder. All rights reserved.