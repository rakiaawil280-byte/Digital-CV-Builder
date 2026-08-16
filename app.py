"""Digital CV Builder — Flask application entry point."""

import os

from dotenv import load_dotenv

# Load .env BEFORE importing config so environment values are available.
load_dotenv()

from flask import Flask  # noqa: E402

import config  # noqa: E402
from routes import register_routes  # noqa: E402


def create_app():
    app = Flask(__name__)
    app.config.from_object(config.Config)
    app.secret_key = app.config["SECRET_KEY"]

    @app.context_processor
    def inject_globals():
        return {"config_ok": config.config_ok()}

    register_routes(app)
    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.getenv("PORT", "5000"))
    app.run(host="0.0.0.0", port=port, debug=os.getenv("FLASK_DEBUG", "1") == "1")