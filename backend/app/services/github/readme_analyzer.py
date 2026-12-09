"""README summarization for GitHub repository analysis.

README content is treated as untrusted data. We extract a short,
plain-text summary (no HTML, no scripts) for display. Claims from the
README are not used as technology evidence.
"""

import re

MAX_README_CHARS = 2000


def summarize_readme(text: str | None) -> str | None:
    if not text:
        return None
    # Remove fenced code blocks and inline code.
    cleaned = re.sub(r"```.*?```", " ", text, flags=re.DOTALL)
    cleaned = re.sub(r"`[^`]+`", " ", cleaned)
    # Remove images and links markup, keep link text.
    cleaned = re.sub(r"!\[[^\]]*\]\([^)]+\)", " ", cleaned)
    cleaned = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", cleaned)
    # Remove HTML tags.
    cleaned = re.sub(r"<[^>]+>", " ", cleaned)
    # Remove markdown headings markers but keep text.
    cleaned = re.sub(r"^\s{0,3}#{1,6}\s*", "", cleaned, flags=re.MULTILINE)
    # Collapse whitespace.
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if not cleaned:
        return None
    if len(cleaned) > MAX_README_CHARS:
        cleaned = cleaned[: MAX_README_CHARS - 3].rstrip() + "..."
    return cleaned
