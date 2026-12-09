"""Language statistics analysis for GitHub repositories."""


def analyze_languages(languages: dict[str, int]) -> list[dict]:
    """Convert GitHub's language -> bytes mapping into percentage data."""
    total = sum(languages.values())
    result = []
    for name, bytes_count in languages.items():
        percentage = round((bytes_count / total * 100), 2) if total else 0.0
        result.append(
            {
                "language_name": name,
                "bytes_count": bytes_count,
                "percentage": percentage,
            }
        )
    result.sort(key=lambda item: (-item["bytes_count"], item["language_name"]))
    return result
