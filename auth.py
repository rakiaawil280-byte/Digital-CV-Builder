"""Authentication helpers built on top of Supabase auth.

The Supabase access token is stored in the signed Flask session cookie
and verified server-side on every protected request.
"""

from functools import wraps

from flask import jsonify, redirect, session, url_for

import db


def _db():
    try:
        return db.get_client()
    except RuntimeError:
        return None


def current_user():
    """Validates the session and returns the Supabase user object or None."""
    uid = session.get("uid")
    if not uid:
        return None
    client = _db()
    if not client:
        return None

    token = session.get("sb_token")
    if token:
        try:
            res = client.auth.get_user(token)
            return res.user
        except Exception:
            pass

    # Try to refresh the session with the stored refresh token.
    refresh_token = session.get("sb_refresh")
    if refresh_token:
        try:
            res = client.auth.refresh_session(refresh_token)
            session["sb_token"] = res.session.access_token
            session["sb_refresh"] = res.session.refresh_token
            return res.user
        except Exception:
            pass

    _clear_session()
    return None


def login_user(access_token, refresh_token, user):
    session["uid"] = user.id
    session["full_name"] = _full_name_from(user)
    session["sb_token"] = access_token
    session["sb_refresh"] = refresh_token


def _full_name_from(user):
    meta = getattr(user, "user_metadata", {}) or {}
    return meta.get("full_name") or user.email or ""


def _clear_session():
    for key in ("uid", "full_name", "sb_token", "sb_refresh"):
        session.pop(key, None)


def logout():
    client = _db()
    if client:
        try:
            client.auth.sign_out()
        except Exception:
            pass
    _clear_session()


def login_required(f):
    """Page-level guard: redirects to /login when the user is not authenticated."""

    @wraps(f)
    def wrapper(*args, **kwargs):
        if current_user() is None:
            return redirect(url_for("login"))
        return f(*args, **kwargs)

    return wrapper


def api_login_required(f):
    """API-level guard: returns a 401 JSON response when unauthenticated."""

    @wraps(f)
    def wrapper(*args, **kwargs):
        if current_user() is None:
            return jsonify(error="unauthorized"), 401
        return f(*args, **kwargs)

    return wrapper