"""INQUIRY-919 repro: a theme colour saved as null renders an empty CSS variable.

Jinja's default() only replaces undefined values, so `None | default('#FFFFFF')` prints None,
and vitrin's finalize prints None as "": `--background: ;` makes the mobile drawer transparent.

Run: python3 -m pytest tests/repro/test_inquiry_919_null_theme_colour.py -q
"""
import re

from test_inquiry_728_oos_markup import make_env

COLOURS = ["theme_background", "theme_foreground", "theme_primary", "theme_primary_foreground"]


def render_layout(settings):
    env = make_env()
    env.finalize = lambda v: "" if v is None else v  # vitrin sdk/safe_env.py finalize
    return env.get_template("layout.jinja").render(
        settings=settings,
        store={"name": "Test Store", "settings": {}},
        session={"lang": "ar", "template": "home", "locale": {"language": {"direction": "rtl"}}},
    )


def test_null_colours_fall_back_to_theme_defaults():
    css = render_layout({k: None for k in COLOURS})
    for var in ("background", "foreground", "primary", "primary-foreground"):
        value = re.search(rf"--{var}:\s*([^;]*);", css).group(1).strip()
        assert value.startswith("#"), f"--{var} rendered {value!r}"


def test_null_font_and_radius_fall_back_to_theme_defaults():
    css = render_layout({"font_family": None, "theme_radius": None})
    assert re.search(r"--font-family:\s*Roboto, sans-serif;", css)
    assert re.search(r"--radius:\s*4px;", css)


def test_saved_colour_still_wins():
    css = render_layout({"theme_background": "#FAFAFA", "theme_radius": 0})
    assert re.search(r"--background:\s*#FAFAFA;", css)
    assert re.search(r"--radius:\s*0px;", css)
