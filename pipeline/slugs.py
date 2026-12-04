"""URL slugs for jurisdictions."""

import re
import unicodedata


def slugify(text: str) -> str:
    """Lowercase ASCII words joined by hyphens: "St. Louis city" -> "st-louis-city"."""
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    cleaned = ascii_text.lower().replace("'", "").replace(".", "")
    return re.sub(r"[^a-z0-9]+", "-", cleaned).strip("-")
