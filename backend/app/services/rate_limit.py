import threading
import time
from collections import defaultdict, deque


class RateLimiter:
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
