from typing import Callable


class Observable:
    def __init__(self):
        self._subscribers: list[Callable[[], None]] = []
    
    def subscribe(self, callback: Callable[[], None]) -> None:
        if callback not in self._subscribers:
            self._subscribers.append(callback)
    
    def unsubscribe(self, callback: Callable[[], None]) -> None:
        if callback in self._subscribers:
            self._subscribers.remove(callback)
    
    def notify(self) -> None:
        for callback in self._subscribers:
            callback()

