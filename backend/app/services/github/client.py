import httpx

from app.core.config import get_settings

DEFAULT_TIMEOUT = 10.0
MAX_FILE_BYTES = 65536


class GitHubAPIError(Exception):
    """Error raised when the GitHub REST API cannot be used."""

    def __init__(self, status_code: int, message: str, error_code: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message
        self.error_code = error_code


def _detail_from_response(response: httpx.Response) -> str:
    try:
        payload = response.json()
        if isinstance(payload, dict) and isinstance(payload.get("message"), str):
            return payload["message"]
    except ValueError:
        pass
    text = response.text.strip()
    if len(text) > 200:
        text = text[:200]
    return text or f"GitHub API request failed with status {response.status_code}."


class GitHubClient:
    """Small wrapper around the public GitHub REST API.

    The base URL is fixed at construction time (from settings or an
    explicitly provided base URL); it is never taken from request data.
    Redirects are not followed.
    """

    def __init__(
        self,
        base_url: str | None = None,
        timeout: float = DEFAULT_TIMEOUT,
        transport: httpx.BaseTransport | None = None,
    ):
        base = base_url or get_settings().github_api_base_url
        self._client = httpx.Client(
            base_url=base,
            timeout=timeout,
            follow_redirects=False,
            headers={
                "Accept": "application/vnd.github+json",
                "User-Agent": "MindTheGapAI/0.1",
            },
            transport=transport,
        )

    def get(self, path: str, params: dict | None = None, headers: dict | None = None):
        request = self._client.build_request("GET", path, params=params, headers=headers)
        try:
            return self._client.send(request)
        except httpx.TransportError as exc:
            raise GitHubAPIError(502, "GitHub API request failed.", "network") from exc

    def _is_rate_limited(self, response: httpx.Response) -> bool:
        remaining = response.headers.get("x-ratelimit-remaining")
        if remaining is not None:
            return remaining.strip() == "0"
        text = response.text.lower()
        return "rate limit" in text

    def _check_response(self, response: httpx.Response) -> None:
        if response.status_code == 429 or (
            response.status_code == 403 and self._is_rate_limited(response)
        ):
            raise GitHubAPIError(
                429, "GitHub API rate limit exceeded.", "rate_limit"
            )
        if response.status_code >= 400:
            if response.status_code == 404:
                error_code = "not_found"
            elif response.status_code == 403:
                error_code = "forbidden"
            else:
                error_code = f"http_{response.status_code}"
            raise GitHubAPIError(
                response.status_code,
                _detail_from_response(response) or "GitHub API request failed.",
                error_code,
            )

    def get_json(self, path: str, params: dict | None = None) -> dict:
        response = self.get(path, params=params)
        self._check_response(response)
        try:
            data = response.json()
        except ValueError as exc:
            raise GitHubAPIError(
                502, "GitHub API returned invalid JSON.", "bad_response"
            ) from exc
        if not isinstance(data, dict):
            raise GitHubAPIError(
                502, "GitHub API returned an unexpected payload.", "bad_response"
            )
        return data

    def get_file_text(self, path: str) -> str:
        response = self.get(path, headers={"Accept": "application/vnd.github.raw"})
        self._check_response(response)
        text = response.text
        if len(text) > MAX_FILE_BYTES:
            raise GitHubAPIError(
                502, "File content too large.", "file_too_large"
            )
        return text


_client_instance: GitHubClient | None = None


def get_github_client() -> GitHubClient:
    global _client_instance
    if _client_instance is None:
        _client_instance = GitHubClient()
    return _client_instance
