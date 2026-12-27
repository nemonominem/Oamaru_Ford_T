"""The files of branch main that the dashboard reads, in a temporary folder.

Newest first: the commit origin/main points to (fetched if it can be), so that a stale checkout beside this one
never decides what the page says. Without origin/main, the checkout in the folder above is used.
"""
import atexit, io, pathlib, shutil, subprocess, sys, tarfile, tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
WANTED = ["STANDARDS.md", "HISTORY.md", "APPLICATIONS.md", "ISSUES.md", "entries", "harden", "tools", "docs/history"]


def git(*args, **kw):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, **kw)


def main_tree():
    """(folder, label): the folder holds WANTED; the label names the commit for the page."""
    try:
        git("fetch", "-q", "origin", "+refs/heads/main:refs/remotes/origin/main", timeout=120)
    except subprocess.TimeoutExpired:
        pass
    head = git("rev-parse", "--short", "origin/main")
    if head.returncode == 0:
        tar = git("archive", "origin/main", *WANTED)
        if tar.returncode == 0:
            folder = pathlib.Path(tempfile.mkdtemp(prefix="oamaru-main-"))
            atexit.register(shutil.rmtree, folder, ignore_errors=True)
            with tarfile.open(fileobj=io.BytesIO(tar.stdout)) as t:
                t.extractall(folder, filter="data") if hasattr(tarfile, "data_filter") else t.extractall(folder)
            return folder, "main " + head.stdout.decode().strip()
    if (ROOT.parent / "HISTORY.md").exists():
        return ROOT.parent, "the checkout beside qa (origin/main could not be read)"
    sys.exit("main cannot be read: no origin/main here and no checkout in the folder above")
