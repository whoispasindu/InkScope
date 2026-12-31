"""Lets only one InkScope change a project at a time."""
import os
from pathlib import Path

from .problems import Problem

if os.name == "nt":
    import msvcrt
else:
    import fcntl


class FolderLock:
    """The system frees the lock when the program stops, even after a crash. The file itself may stay."""

    def __init__(self, path: Path) -> None:
        self._file = open(path, "a+b")
        try:
            if os.name == "nt":
                self._file.seek(0)
                msvcrt.locking(self._file.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                fcntl.flock(self._file, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as error:
            self._file.close()
            raise Problem("This project is already open in another InkScope window.") from error

    def release(self) -> None:
        if not self._file.closed:
            if os.name == "nt":
                self._file.seek(0)
                msvcrt.locking(self._file.fileno(), msvcrt.LK_UNLCK, 1)
            self._file.close()
