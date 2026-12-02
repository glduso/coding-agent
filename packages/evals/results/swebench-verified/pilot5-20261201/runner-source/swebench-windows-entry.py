"""Run the unchanged official grader with LF writes for Linux-bound scripts on Windows."""
import runpy
from pathlib import Path

original_write_text = Path.write_text


def write_linux_text(self, data, encoding=None, errors=None, newline=None):
    # Harness 5.0.2 writes patch.diff/eval.sh with Path.write_text's platform default.
    # Windows CRLF breaks Linux shell scripts and patch application. Only byte transport changes.
    return original_write_text(self, data, encoding=encoding or "utf-8", errors=errors,
                               newline="\n" if newline is None else newline)


Path.write_text = write_linux_text
runpy.run_module("swebench.harness.run_evaluation", run_name="__main__")
