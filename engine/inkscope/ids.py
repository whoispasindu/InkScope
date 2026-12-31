"""The IDs of tables, files, graphs and columns inside a project."""
import re
import uuid

ID = re.compile(r"[0-9a-f]{12}")
COLUMN_ID = re.compile(r"c[1-9]\d{0,5}")


def new_id() -> str:
    return uuid.uuid4().hex[:12]
