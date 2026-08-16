"""All routes: pages, authentication and JSON APIs."""

from io import BytesIO

from flask import (
    jsonify,
    redirect,
    render_template,
    request,
    send_file,
    session,
    url_for,
)

import config
from auth import api_login_required, current_user, login_required, login_user, logout
import db
from services import cv as cv_service
from services import pdfgen, translation


def register_routes(app):
    # ------------------------------------------------------------------ pages
    @app.get("/")
    def index():
        return render_template("index.html")

    @app.get("/login")
    def login():
        if current_user():
            return redirect(url_for("dashboard"))
        return render_template("login.html")

    @app.get("/register")
    def register():
        if current_user():
            return redirect(url_for("dashboard"))
        return render_template("register.html")

    @app.get("/dashboard")
    @login_required
    def dashboard():
        return render_template("dashboard.html")

    @app.get("/templates")
    def templates_page():
        return render_template("templates.html")

    @app.get("/builder")
    @login_required
    def builder_new():
        """Creates a fresh CV and jumps straight into the builder."""
        data = {"title": "My CV", "template": "modern", "lang": "so"}
        try:
            res = db.retry(
                lambda: db.get_client()
                .table("cvs")
                .insert({"user_id": session["uid"], **data, "data": cv_service.new_cv_data()})
                .execute()
            )
            cv_id = res.data[0]["id"]
        except Exception as exc:
            return _error_page(f"Could not create CV: {exc}")
        return redirect(url_for("builder_edit", cv_id=cv_id))

    @app.get("/builder/<cv_id>")
    @login_required
    def builder_edit(cv_id):
        row = _own_cv(cv_id)
        if row is None:
            return redirect(url_for("dashboard"))
        return render_template("builder.html", cv_id=cv_id, cv=row)

    @app.get("/preview/<cv_id>")
    @login_required
    def preview(cv_id):
        row = _own_cv(cv_id)
        if row is None:
            return redirect(url_for("dashboard"))
        return render_template("preview.html", cv_id=cv_id, cv=row)

    @app.post("/logout")
    def do_logout():
        logout()
        return redirect(url_for("index"))

    # ---------------------------------------------------------------- auth API
    @app.post("/api/auth/register")
    def api_register():
        payload = request.get_json(silent=True) or {}
        full_name = (payload.get("full_name") or "").strip()
        email = (payload.get("email") or "").strip().lower()
        password = payload.get("password") or ""

        if not full_name or not email or not password:
            return jsonify(error="required"), 400
        if len(password) < 6:
            return jsonify(error="password_short"), 400

        try:
            client = db.get_client()
            res = client.auth.sign_up(
                {"email": email, "password": password,
                 "options": {"data": {"full_name": full_name}}}
            )
            user = res.user
            if not user:
                return jsonify(error="email_confirm"), 200

            try:
                client.table("profiles").insert(
                    {"id": user.id, "full_name": full_name}
                ).execute()
            except Exception:
                pass

            if res.session:
                login_user(res.session.access_token, res.session.refresh_token, user)
            else:
                session["pending_email"] = email
            return jsonify(ok=True, email_confirm=res.session is None)
        except Exception as exc:
            message = str(exc)
            low = message.lower()
            if "rate limit" in low:
                app.logger.error("Registration blocked by Supabase rate limit: %s", message)
                return jsonify(error="rate_limit", detail=message), 429
            if any(word in low for word in ("already", "registered", "exists")):
                return jsonify(error="exists"), 400
            app.logger.error("Registration failed: %s", message)
            return jsonify(error="server", detail=message), 400

    @app.post("/api/auth/login")
    def api_login():
        payload = request.get_json(silent=True) or {}
        email = (payload.get("email") or "").strip().lower()
        password = payload.get("password") or ""
        if not email or not password:
            return jsonify(error="required"), 400
        try:
            client = db.get_client()
            res = client.auth.sign_in_with_password({"email": email, "password": password})
            login_user(res.session.access_token, res.session.refresh_token, res.user)
            return jsonify(ok=True)
        except Exception:
            return jsonify(error="invalid"), 401

    @app.get("/api/auth/session")
    def api_session():
        user = current_user()
        if user is None:
            return jsonify(user=None)
        return jsonify(
            user={"id": user.id, "email": user.email, "full_name": session.get("full_name", "")}
        )

    # ----------------------------------------------------------------- CV CRUD
    @app.get("/api/cvs")
    @api_login_required
    def api_list_cvs():
        rows = db.retry(
            lambda: db.get_client()
            .table("cvs")
            .select("id, title, template, lang, created_at, updated_at, data")
            .eq("user_id", session["uid"])
            .order("updated_at", desc=True)
            .execute()
        ).data
        cvs = []
        for row in rows:
            cvs.append(
                {
                    "id": row["id"],
                    "title": row.get("title", "My CV"),
                    "template": row.get("template", "modern"),
                    "lang": row.get("lang", "so"),
                    "created_at": row.get("created_at"),
                    "updated_at": row.get("updated_at"),
                    "completion": cv_service.completion(row.get("data")),
                }
            )
        return jsonify(cvs=cvs)

    @app.post("/api/cvs")
    @api_login_required
    def api_create_cv():
        payload = request.get_json(silent=True) or {}
        template = payload.get("template") or "modern"
        if template not in ("modern", "professional", "creative"):
            template = "modern"
        res = db.retry(
            lambda: db.get_client()
            .table("cvs")
            .insert(
                {
                    "user_id": session["uid"],
                    "title": "My CV",
                    "template": template,
                    "lang": "so",
                    "data": cv_service.new_cv_data(),
                }
            )
            .execute()
        )
        row = res.data[0]
        return jsonify(
            cv={
                "id": row["id"],
                "title": row["title"],
                "template": row["template"],
                "lang": row["lang"],
                "completion": 0,
            }
        )

    @app.get("/api/cv/<cv_id>")
    @api_login_required
    def api_get_cv(cv_id):
        row = _own_cv(cv_id)
        if row is None:
            return jsonify(error="not_found"), 404
        return jsonify(
            cv={
                "id": row["id"],
                "title": row.get("title", "My CV"),
                "template": row.get("template", "modern"),
                "lang": row.get("lang", "so"),
                "data": row.get("data") or {},
                "completion": cv_service.completion(row.get("data")),
            }
        )

    @app.put("/api/cv/<cv_id>")
    @api_login_required
    def api_update_cv(cv_id):
        row = _own_cv(cv_id)
        if row is None:
            return jsonify(error="not_found"), 404
        payload = request.get_json(silent=True) or {}
        template = payload.get("template") or row.get("template", "modern")
        if template not in ("modern", "professional", "creative"):
            template = row.get("template", "modern")
        lang = payload.get("lang") or row.get("lang", "so")
        if lang not in ("so", "en"):
            lang = "so"
        data = cv_service.sanitize_data(payload.get("data") or {})
        db.retry(
            lambda: db.get_client()
            .table("cvs")
            .update(
                {
                    "data": data,
                    "template": template,
                    "lang": lang,
                    "updated_at": _now(),
                }
            )
            .eq("id", cv_id)
            .execute()
        )
        return jsonify(ok=True, completion=cv_service.completion(data))

    @app.delete("/api/cv/<cv_id>")
    @api_login_required
    def api_delete_cv(cv_id):
        row = _own_cv(cv_id)
        if row is None:
            return jsonify(error="not_found"), 404
        db.retry(lambda: db.get_client().table("cvs").delete().eq("id", cv_id).execute())
        return jsonify(ok=True)

    # ---------------------------------------------------------------- translation
    @app.post("/api/translate")
    @api_login_required
    def api_translate():
        payload = request.get_json(silent=True) or {}
        texts = [t for t in (payload.get("texts") or []) if isinstance(t, str) and t.strip()]
        if not texts:
            return jsonify(translated=[], error=None)
        translated, error = translation.translate_texts(texts)
        if error:
            app.logger.warning("Translation failed (%s) — set AI_API_KEY/AI_API_URL to enable AI translation.", error)
        return jsonify(translated=translated, error=error)

    # ----------------------------------------------------------------------- PDF
    @app.get("/api/cv/<cv_id>/pdf")
    @api_login_required
    def api_cv_pdf(cv_id):
        row = _own_cv(cv_id)
        if row is None:
            return jsonify(error="not_found"), 404
        lang = request.args.get("lang", "en")
        if lang not in ("so", "en"):
            lang = "en"
        pdf_bytes = pdfgen.generate_cv_pdf(row, lang)
        name = cv_service.pick(row.get("data", {}).get("personal", {}), "full_name", lang)
        filename = "CV.pdf"
        if name:
            filename = f"CV_{name.replace(' ', '_')}.pdf"
        return send_file(
            BytesIO(pdf_bytes),
            mimetype="application/pdf",
            as_attachment=True,
            download_name=filename,
        )

    # ------------------------------------------------------------------ helpers
    def _own_cv(cv_id):
        try:
            rows = db.retry(
                lambda: db.get_client()
                .table("cvs")
                .select("*")
                .eq("id", cv_id)
                .eq("user_id", session["uid"])
                .execute()
            ).data
            return rows[0] if rows else None
        except Exception:
            return None

    def _error_page(message):
        return render_template("index.html", fatal_error=message)

    @app.errorhandler(404)
    def not_found(_):
        if request.path.startswith("/api/"):
            return jsonify(error="not_found"), 404
        return redirect(url_for("index"))

    @app.errorhandler(500)
    def server_error(error):
        if request.path.startswith("/api/"):
            return jsonify(error="server", detail=str(error)), 500
        return _error_page("Internal server error. Check the server logs.")


def _now():
    from datetime import datetime, timezone

    return datetime.now(timezone.utc).isoformat()
