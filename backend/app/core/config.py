from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# config.py → core → app → backend → repo root
REPO_ROOT = Path(__file__).resolve().parents[3]


# The one place the product name lives (API title, exports). Chosen 11.12.2026.
PROJECT_NAME = {"ru": "Что видел спутник", "en": "What the Satellite Saw"}

# Settings and secrets live in <repo>/.env (gitignored); the Earthdata token is typed in by hand.
ENV_FILE = REPO_ROOT / ".env"


class Settings(BaseSettings):
    """Runtime configuration from SEL_* environment variables or <repo>/.env."""

    model_config = SettingsConfigDict(env_prefix="SEL_", env_file=ENV_FILE, extra="ignore")

    data_dir: Path = REPO_ROOT / "data" / "derived"
    # Hand-written, committed: the event, its reports and its stacks (see features/event).
    event_file: Path = REPO_ROOT / "data" / "event.json"
    # Unpublished reports (gitignored). Read only by local tools, never by the API or export.
    event_private_file: Path = REPO_ROOT / "data" / "private" / "event-private.json"
    cors_origins: list[str] = ["http://localhost:5173"]
