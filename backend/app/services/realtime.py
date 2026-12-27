import asyncio
import json
import logging
from typing import Any

logger = logging.getLogger(__name__)


class RealtimeHub:
    """In-process pub/sub hub for Server-Sent Events (SSE) in the Ops Console."""

    def __init__(self) -> None:
        self._subscribers: set[asyncio.Queue[str]] = set()

    def subscribe(self) -> asyncio.Queue[str]:
        queue: asyncio.Queue[str] = asyncio.Queue(maxsize=100)
        self._subscribers.add(queue)
        return queue

    def unsubscribe(self, queue: asyncio.Queue[str]) -> None:
        self._subscribers.discard(queue)

    def publish(self, event_type: str, data: dict[str, Any]) -> None:
        if not self._subscribers:
            return
        payload = json.dumps({"type": event_type, **data}, default=str)
        for queue in list(self._subscribers):
            try:
                queue.put_nowait(payload)
            except asyncio.QueueFull:
                # Drop oldest or skip slow consumer without blocking workers/requests
                pass


realtime_hub = RealtimeHub()
