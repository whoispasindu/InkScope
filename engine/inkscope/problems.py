"""Errors whose text is shown to the person using the app, so it must be plain and helpful."""
from typing import Any


class Problem(Exception):
    """Something the user can understand and act on."""


class Cancelled(Exception):
    """The user stopped the job."""


class UnfinishedReport(Problem):
    """A calculation without a result. `more` is what the report can still show, such as the curve from the starting values."""

    def __init__(self, text: str, more: dict[str, Any]) -> None:
        super().__init__(text)
        self.more = more
