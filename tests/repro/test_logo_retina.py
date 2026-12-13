"""Store logo (header, footer and logo-social section) stays sharp on a 3x phone.

Run: uv run --with jinja2 --with pytest python -m pytest tests/repro/test_logo_retina.py -q
"""
import re

import pytest

from test_inquiry_728_oos_markup import make_env

PHONE_DPR = 3
LOGO_HEIGHT_CSS = 44
LOGO_ASPECT = 800 / 320  # moshatat.zid.store [3295761] logo file


def image_url(src, w=None, q=None, f=None):
    return f"https://img.zid.store/img/w={w},q={q},f={f}/{src}"


CASES = {
    "header-desktop-and-mobile": ("components/header/logo.jinja", {"logo_desktop": "logo.png", "logo_mobile": "logo.png"}),
    "header-store-logo": ("components/header/logo.jinja", {}),
    "footer-desktop-and-mobile": ("footer.jinja", {"logo_logo_desktop": "logo.png", "logo_logo_mobile": "logo.png"}),
    "footer-store-logo": ("footer.jinja", {}),
    "logo-social-desktop-and-mobile": ("sections/logo-social.jinja", {"logo_logo_desktop": "logo.png", "logo_logo_mobile": "logo.png"}),
    "logo-social-store-logo": ("sections/logo-social.jinja", {}),
}


def logo_imgs(template, settings):
    env = make_env()
    env.globals.update(image_url=image_url)
    store = {"logo": "logo.png", "name": "store", "settings": {"contact": {}}}
    html = env.get_template(template).render(settings=settings, store=store)
    imgs = [i for i in re.findall(r"<img\b[^>]*>", html, flags=re.S) if "logo.png" in i]
    assert imgs, html[:500]
    return imgs


@pytest.mark.parametrize("case", CASES)
def test_logo_offers_a_file_sharp_on_a_3x_phone(case):
    needed = round(LOGO_HEIGHT_CSS * LOGO_ASPECT * PHONE_DPR)
    for img in logo_imgs(*CASES[case]):
        widths = [int(n) for n in re.findall(r"w=(\d+),", img)]
        assert max(widths) >= needed, f"largest logo file is w={max(widths)}, a 3x phone needs {needed}"


@pytest.mark.parametrize("case", CASES)
def test_each_density_descriptor_gets_its_own_width(case):
    for img in logo_imgs(*CASES[case]):
        srcset = re.search(r'srcset="([^"]*)"', img)
        assert srcset, f"logo has no srcset: {img}"
        pairs = re.findall(r"w=(\d+),[^ ]* (\d)x", srcset.group(1))
        assert [(int(w), int(n)) for w, n in pairs] == [(220, 1), (440, 2), (660, 3)], srcset.group(1)
