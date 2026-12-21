import re

import pytest

from test_inquiry_728_oos_markup import make_env


def image_url(src, w=None, q=None, f=None):
    return f"https://img.zid.store/img/w={w},q={q},f={f}/{src}"


def render(count=5, with_mobile=True):
    env = make_env()
    env.globals.update(image_url=image_url)
    gallery = [
        {"src": f"desk{i}.jpg", "src_mobile": f"mob{i}.jpg" if with_mobile else "", "alt": f"a{i}"}
        for i in range(1, count + 1)
    ]
    return env.get_template("sections/gallery.jinja").render(
        sectionId="s1", settings={"order": 1, "title": "", "gallery": gallery}
    )


def tiles(html):
    return re.findall(r"<picture>.*?</picture>", html, flags=re.S)


def attr(tag, name):
    m = re.search(rf'\b{name}="([^"]*)"', tag, flags=re.S)
    assert m, f"no {name} on {tag}"
    return " ".join(m.group(1).split())


def widths(srcset, src_file):
    candidates = re.findall(r"(\S+)\s+(\d+)w\b", srcset)
    for url, n in candidates:
        assert f"w={n}," in url, f"{n}w descriptor points at another file: {url}"
        assert src_file in url, f"{n}w candidate is not {src_file}: {url}"
    return sorted(int(n) for _, n in candidates)


def big_tile(count, index):
    return count in (1, 2, 4) or (index == 0 and count in (3, 5))


def phone_sizes(count, index):
    return "calc(100vw - 32px)" if big_tile(count, index) else "calc((100vw - 48px) / 2)"


def desktop_sizes(count, index):
    if count == 3 and index == 0:
        return "(min-width: 1568px) 1440px, calc(100vw - 128px)"
    if count == 3 or big_tile(count, index):
        return "(min-width: 1568px) 712px, calc((100vw - 144px) / 2)"
    return "(min-width: 1568px) 348px, calc((100vw - 176px) / 4)"


@pytest.mark.parametrize("count", range(1, 6))
def test_harness_rendered_every_gallery_item(count):
    assert len(tiles(render(count))) == count


@pytest.mark.parametrize("count", range(1, 6))
def test_phone_source_offers_a_3x_file_for_the_big_tile(count):
    rendered = tiles(render(count))
    assert len(rendered) == count
    for index, tile in enumerate(rendered):
        source = re.search(r"<source\b[^>]*>", tile, flags=re.S).group(0)
        w = widths(attr(source, "srcset"), f"mob{index + 1}.jpg")
        assert w == [400, 800, 1200], f"phone srcset widths changed: {w}"
        assert max(w) >= 1074, f"phone srcset has no 3x candidate for a 358px tile: {w} in {source}"
        assert attr(source, "sizes") == phone_sizes(count, index), f"phone sizes wrong for {count} items tile {index}: {source}"


@pytest.mark.parametrize("with_mobile", [True, False])
@pytest.mark.parametrize("count", range(1, 6))
def test_desktop_img_offers_a_2x_file_for_the_big_tile(count, with_mobile):
    rendered = tiles(render(count, with_mobile=with_mobile))
    assert len(rendered) == count
    for index, tile in enumerate(rendered):
        if with_mobile:
            assert re.search(r"<source\b", tile), f"phone source dropped for tile {index}"
        else:
            assert "<source" not in tile, f"phone source rendered without src_mobile for tile {index}"
        img = re.search(r"<img\b[^>]*>", tile, flags=re.S).group(0)
        assert attr(img, "src").endswith(f"/desk{index + 1}.jpg"), f"img lost its src fallback: {img}"
        w = widths(attr(img, "srcset"), f"desk{index + 1}.jpg")
        assert w == [800, 1600], f"desktop srcset widths changed: {w}"
        assert max(w) >= 1296, f"desktop srcset has no 2x candidate for a 648px tile: {w}"
        expected = f"(max-width: 767px) {phone_sizes(count, index)}, {desktop_sizes(count, index)}"
        assert attr(img, "sizes") == expected, f"desktop sizes wrong for {count} items tile {index}: {img}"
