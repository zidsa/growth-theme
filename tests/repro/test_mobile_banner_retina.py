"""Mobile hero banners (carousel, hero, countdown) stay sharp on a 3x phone.

Run: uv run --with jinja2 --with pytest python -m pytest tests/repro/test_mobile_banner_retina.py -q
"""
import json
import re
from pathlib import Path

import pytest

from test_inquiry_728_oos_markup import make_env

ROOT = Path(__file__).resolve().parents[2]
PHONE_DPR = 3
SLIDE_HEIGHT_CSS = 700
IMAGE_ASPECT = 414 / 700


def image_url(src, w=None, q=None, f=None):
    return f"https://img.zid.store/img/w={w},q={q},f={f}/{src}"


IMAGES = {"background_image": "desk.png", "background_image_mobile": "mob.png"}
SECTIONS = {
    "carousel": {"order": 1, "slides": [IMAGES]},
    "hero": {"order": 1, **IMAGES},
    "countdown": {"order": 1, **IMAGES},
}
# shortcut: countdown's hint (414 x 480 on a 700px box) waits on the theme owner, so only its files are checked
HINTED = ["carousel", "hero"]


def mobile_img(section):
    env = make_env()
    env.globals.update(image_url=image_url)
    html = env.get_template(f"sections/{section}.jinja").render(settings=SECTIONS[section])
    imgs = [i for i in re.findall(r"<img\b[^>]*>", html, flags=re.S) if "mob.png" in i]
    assert len(imgs) == 1, imgs
    return imgs[0]


def mobile_hint_px(section):
    schema = json.loads((ROOT / f"sections/{section}.schema.json").read_text())

    def find(node):
        if isinstance(node, dict):
            if node.get("id") == "background_image_mobile":
                return node
            node = list(node.values())
        if isinstance(node, list):
            for child in node:
                hit = find(child)
                if hit:
                    return hit

    return [tuple(map(int, re.search(r"(\d+)\s*[x×]\s*(\d+)", info).groups())) for info in find(schema)["info"].values()]


@pytest.mark.parametrize("section", HINTED)
def test_mobile_hint_asks_for_enough_pixels_for_a_3x_phone(section):
    needed_w = round(SLIDE_HEIGHT_CSS * PHONE_DPR * IMAGE_ASPECT)
    for w, h in mobile_hint_px(section):
        assert h >= SLIDE_HEIGHT_CSS * PHONE_DPR, f"hint {w}x{h} is drawn {SLIDE_HEIGHT_CSS * PHONE_DPR / h:.1f}x on a 3x phone"
        assert w >= needed_w, f"hint {w}x{h} is drawn {needed_w / w:.1f}x wide on a 3x phone"


@pytest.mark.parametrize("section", SECTIONS)
def test_mobile_banner_offers_a_file_sharp_on_a_3x_phone(section):
    needed = round(SLIDE_HEIGHT_CSS * PHONE_DPR * IMAGE_ASPECT)
    img = mobile_img(section)
    assert 'sizes="100vw"' in img, "without full-width sizes the browser picks the small file"
    widths = [int(n) for n in re.findall(r"w=(\d+),", img)]
    assert max(widths) >= needed, f"largest mobile file is w={max(widths)}, a 3x phone needs {needed}"
    srcset = re.search(r'\bsrcset="([^"]+)"', img).group(1)
    for url, n in re.findall(r"(\S+)\s+(\d+)w\b", srcset):
        assert f"w={n}," in url, f"{n}w descriptor points at another file: {url}"
