#!/usr/bin/env python3
"""把霞鹜文楷裁剪成只含页面用到的字，生成 fonts/ 下的两个 woff2。

页面文案（index.html、i18n.js）改动后需要重新运行，否则新出现的字会回退到系统字体。

用法：
    npm install --no-save @fontsource/lxgw-wenkai
    pip install fonttools brotli
    python3 tools/subset_font.py
"""
import pathlib
import string
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
SOURCE_DIR = ROOT / "node_modules" / "@fontsource" / "lxgw-wenkai" / "files"
SOURCES = {
    "wenkai-regular.woff2": "lxgw-wenkai-latin-500-normal.woff2",
    "wenkai-bold.woff2": "lxgw-wenkai-latin-700-normal.woff2",
}
TEXT_FILES = ["index.html", "i18n.js", "app.js"]
# 界面上会动态出现、但源码里不一定写全的字符
EXTRA = string.printable + "，。、：；！？“”‘’（）《》…—·0123456789秒分钟"


def collect_chars():
    chars = set(EXTRA)
    for name in TEXT_FILES:
        chars.update((ROOT / name).read_text(encoding="utf-8"))
    return {c for c in chars if c.isprintable() or c == " "}


def main():
    source_dir = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else SOURCE_DIR
    chars = collect_chars()
    out_dir = ROOT / "fonts"
    out_dir.mkdir(exist_ok=True)

    for out_name, src_name in SOURCES.items():
        src = source_dir / src_name
        if not src.exists():
            sys.exit(f"找不到字体源文件：{src}\n先运行 npm install --no-save @fontsource/lxgw-wenkai")
        font = TTFont(src)
        missing = sorted(c for c in chars if ord(c) not in font.getBestCmap() and ord(c) > 0x20)

        options = subset.Options()
        options.flavor = "woff2"
        options.hinting = False
        options.desubroutinize = True
        options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]  # 保留版权与授权信息
        options.notdef_outline = True
        subsetter = subset.Subsetter(options)
        subsetter.populate(unicodes=[ord(c) for c in chars])
        subsetter.subset(font)
        font.flavor = "woff2"
        out = out_dir / out_name
        font.save(out)
        print(f"{out_name}: {len(chars)} 个字符, {out.stat().st_size / 1024:.1f} KB"
              + (f", 字体中缺少: {''.join(missing)}" if missing else ""))


if __name__ == "__main__":
    main()
