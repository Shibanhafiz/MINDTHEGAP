import threading
import time
from collections import defaultdict, deque


class RateLimiter:
    """In-memory, per-process sliding-window rate limiter.

    Limitations (documented, not a production replacement):
    - State is process-local and lost on restart; it does not synchronize
      across multiple workers, processes, or horizontal replicas. Real shared
      throttling would require an external shared store (e.g. Redis or a
      database table) - separate approval needed.
    - Identity keys are whatever the caller supplies. Auth routes key on
      ``request.client.host``; behind a reverse proxy that address is the
      proxy, which can throttle all users together (or let clients share a
      bucket). A trusted-proxy / forwarded-IP policy would be required to key
      on the original client.
    - Buckets are created per (key, identity); expired identities are not
      pruned, so long-lived processes accumulate keys. Acceptable for small
      single-process deployments; a shared store would need TTLs.
    """

    def __init__(self) -> None:
        self._events: dict[tuple[str, str], deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, key: str, identity: str, limit: int, window_seconds: int) -> bool:
        now = time.monotonic()
        bucket = (key, identity)
        with self._lock:
            events = self._events[bucket]
            while events and now - events[0] > window_seconds:
                events.popleft()
            if len(events) >= limit:
                return False
            events.append(now)
            return True


limiter = RateLimiter()
