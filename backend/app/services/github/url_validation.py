import re
from urllib.parse import urlsplit

from app.core.errors import AppError

_OWNER_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$")
_REPO_RE = re.compile(r"^[A-Za-z0-9._-]+$")


class InvalidRepositoryUrlError(AppError):
    pass


def parse_repository_url(url: str) -> tuple[str, str]:
    """Strictly validate a public GitHub repository URL.

    Only ``https://github.com/owner/repository`` (optional trailing slash
    or ``.git`` suffix) is accepted. Arbitrary hosts, credentials,
    non-HTTPS schemes, queries, fragments and extra path segments are
    rejected.
    """
    if not isinstance(url, str) or not url.strip():
        raise InvalidRepositoryUrlError("Repository URL is required.")
    url = url.strip()
    try:
        parts = urlsplit(url)
    except ValueError as exc:
        raise InvalidRepositoryUrlError("Invalid repository URL.") from exc
    if parts.scheme != "https":
        raise InvalidRepositoryUrlError("Repository URL must use HTTPS.")
    if parts.username is not None or parts.password is not None:
        raise InvalidRepositoryUrlError("Repository URL must not contain credentials.")
    if parts.port is not None:
        raise InvalidRepositoryUrlError("Repository URL must not contain a port.")
    hostname = (parts.hostname or "").lower()
    if hostname != "github.com":
        raise InvalidRepositoryUrlError(
            "Only github.com repository URLs are supported."
        )
    if parts.query or parts.fragment:
        raise InvalidRepositoryUrlError(
            "Repository URL must not contain a query or fragment."
        )
    segments = [segment for segment in parts.path.split("/") if segment]
    if len(segments) != 2:
        raise InvalidRepositoryUrlError(
            "Repository URL must be https://github.com/owner/repository"
        )
    owner, repository = segments
    if repository.lower().endswith(".git"):
        repository = repository[:-4]
    if not _OWNER_RE.match(owner) or len(owner) > 39:
        raise InvalidRepositoryUrlError("Invalid GitHub owner name.")
    if not _REPO_RE.match(repository) or len(repository) > 100:
        raise InvalidRepositoryUrlError("Invalid GitHub repository name.")
    return owner, repository
