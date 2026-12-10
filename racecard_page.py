"""把 frontend 里的排位页碎片拼回一份 HTML。

浏览器入口是 Vue 应用 `frontend/index.html`。
这里的拼接给 `/embed/racecard` 和源码断言用：拼出来的文档与拆分前的单文件一致。
"""

from __future__ import annotations

import json
from pathlib import Path

_ROOT = Path(__file__).resolve().parent
_SRC = _ROOT / "frontend" / "src"
_DOC = _SRC / "document"


def _vue_template(rel: str) -> str:
    text = (_SRC / rel).read_text(encoding="utf-8")
    prefix = "<template>\n"
    suffix = "</template>\n"
    if not text.startswith(prefix) or not text.endswith(suffix):
        raise RuntimeError(f"组件模板缺少固定包裹: {rel}")
    return text[len(prefix) : -len(suffix)]


def compose_racecard_html() -> str:
    """按 document 清单把样式、组件模板和脚本按原顺序接回去。"""
    order = json.loads((_DOC / "body-order.json").read_text(encoding="utf-8"))
    body: list[str] = []
    for item in order:
        kind = item["t"]
        if kind in ("glue", "open", "close"):
            body.append(item["s"])
        elif kind == "file":
            body.append(_vue_template(item["f"]))
        else:
            raise RuntimeError(f"未知正文片段: {kind}")
    parts = json.loads((_DOC / "runtime-order.json").read_text(encoding="utf-8"))
    script = "".join(
        (_SRC / "runtime" / "parts" / name).read_text(encoding="utf-8") for name in parts
    )
    return (
        (_DOC / "before-style.html").read_text(encoding="utf-8")
        + "<style>"
        + (_SRC / "styles" / "racecard.css").read_text(encoding="utf-8")
        + (_DOC / "mid.html").read_text(encoding="utf-8")
        + "".join(body)
        + (_DOC / "before-script.html").read_text(encoding="utf-8")
        + script
        + (_DOC / "after-script.html").read_text(encoding="utf-8")
    )
