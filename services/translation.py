"""AI-powered Somali -> English translation.

Uses an OpenAI-compatible chat completions endpoint. When the API is not
configured or fails, the original text is returned unchanged so the app
never breaks — but the real translation API is used whenever available.
"""

import json

import requests

import config

SYSTEM_PROMPT = (
    "You are a literal English translator for a CV. Translate each Somali snippet "
    "into clear, natural English that preserves the EXACT meaning of the source. "
    "Rules: "
    "(1) Do NOT add, invent, summarize or embellish anything that is not in the source: "
    "no invented years, employers, roles, responsibilities or 'experience'. "
    "(2) Do NOT upgrade or downgrade words: a 'student' stays a 'student' (translate "
    "'arday' as 'student', never as 'engineer' or 'developer'). "
    "(3) Keep proper nouns, university and company names, skills, dates, phone numbers, "
    "emails, links, and technical terms such as 'Software Engineering' unchanged. "
    "(4) Use professional but faithful English. "
    "Return ONLY valid JSON: a single object mapping each input key to its English "
    'translation, for example {"0": "I am a software engineering student interested in web development.", "1": "..."}.'
)


def translate_texts(texts):
    """Translates a list of Somali strings to English.

    Returns (translations, error) where translations has the same length as texts
    and error is None on success or a short error code otherwise.
    """
    texts = [t for t in texts if t]
    if not texts:
        return [], None

    if not config.Config.AI_API_KEY or not config.Config.AI_API_URL:
        return texts, "not_configured"

    payload = {
        str(i): text for i, text in enumerate(texts)
    }

    try:
        response = requests.post(
            config.Config.AI_API_URL,
            headers={
                "Authorization": f"Bearer {config.Config.AI_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": config.Config.AI_MODEL,
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
                ],
                "temperature": 0.0,
            },
            timeout=60,
        )
        response.raise_for_status()
        data = response.json()
        content = ((data.get("choices") or [{}])[0].get("message") or {}).get("content", "")
    except Exception:
        return texts, "api_error"

    parsed = _parse_json(content)
    if parsed is None:
        return texts, "parse_error"

    result = []
    for i, text in enumerate(texts):
        translation = parsed.get(str(i)) or parsed.get(i)
        result.append(str(translation) if translation else text)
    return result, None


def _parse_json(content):
    """Parses the model output into a dict keyed by index. Returns None on failure."""
    if not content:
        return None
    content = content.strip()
    if content.startswith("```"):
        content = content.strip("`")
        if content.startswith("json"):
            content = content[4:]
        content = content.strip()
    try:
        value = json.loads(content)
    except Exception:
        return None

    if isinstance(value, list):
        return {str(i): item for i, item in enumerate(value)}
    if isinstance(value, dict):
        return value
    return None