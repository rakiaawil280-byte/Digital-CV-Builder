import os


class Config:
    """Application configuration loaded from environment variables."""

    # Flask
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret-key-change-me-in-production")

    # Supabase (keys are only ever used server-side)
    SUPABASE_URL = os.getenv("SUPABASE_URL", "")
    SUPABASE_KEY = os.getenv(
        "SUPABASE_KEY", ""
    )  # use the SERVICE_ROLE key on the server. Never expose it in frontend code.

    # AI Translation API (OpenAI-compatible chat completions endpoint)
    AI_API_URL = os.getenv("AI_API_URL", "https://api.openai.com/v1/chat/completions")
    AI_API_KEY = os.getenv("AI_API_KEY", "")
    AI_MODEL = os.getenv("AI_MODEL", "gpt-4o-mini")

    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"


def config_ok() -> bool:
    return bool(Config.SUPABASE_URL and Config.SUPABASE_KEY)