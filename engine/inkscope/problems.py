"""Errors whose text is shown to the person using the app, so it must be plain and helpful."""


class Problem(Exception):
    """Something the user can understand and act on."""


class Cancelled(Exception):
    """The user stopped the job."""
