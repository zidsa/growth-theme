import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
VERSION = re.compile(r"\?v=(\d+\.\d+\.\d+)")
# shortcut: styles.css also changes when a template adds a Tailwind class; extend this if that ships stale CSS
ASSET_SOURCES = ["assets/js", "assets/css", "assets/tailwindcss.css"]


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True).stdout


def test_every_template_uses_one_asset_version():
    found = {
        (path, v) for path in git("ls-files", "*.jinja").split() for v in VERSION.findall((ROOT / path).read_text())
    }
    assert len({v for _, v in found}) == 1, sorted(found)


def test_asset_version_raised_since_last_js_change():
    assert git("rev-parse", "--is-shallow-repository").strip() == "false", "shallow clone: run with full git history"
    bump = git("log", "-1", "--format=%H", r"-G\?v=[0-9]", "--", "*.jinja").strip()
    assert bump, "no commit sets ?v="
    stale = git("log", "--format=%h %s", f"{bump}..HEAD", "--", *ASSET_SOURCES).strip()
    assert not stale, f"raise ?v= in every template; JS changed after {bump[:7]}:\n{stale}"
