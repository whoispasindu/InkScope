"""Small helpers for the sentences that a user reads."""


def many(count: int, what: str) -> str:
    """“1 point” or “1,200 points”"""
    return f"{count:,} {what}{'' if count == 1 else 's'}"
