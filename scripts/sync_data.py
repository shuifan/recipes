#!/usr/bin/env python3
"""Validate data/recipes.json and emit data/recipes.js for static hosting."""

from collections import Counter
import json
from pathlib import Path
from urllib.parse import urlparse


ROOT = Path(__file__).resolve().parent.parent
JSON_PATH = ROOT / "data" / "recipes.json"
JS_PATH = ROOT / "data" / "recipes.js"


def main() -> None:
    data = json.loads(JSON_PATH.read_text(encoding="utf-8"))
    groups = data["groups"]
    recipes = data["recipes"]

    assert len(groups) == 8, f"Expected 8 groups, got {len(groups)}"
    expected_total = sum(g["count"] for g in groups)
    assert len(recipes) == expected_total, f"Expected {expected_total} recipes from group counts, got {len(recipes)}"

    group_by_id = {g["id"]: g for g in groups}
    counts = Counter()
    seen_ids = set()
    seen_names = set()
    url_count = 0

    for idx, r in enumerate(recipes, start=1):
        rid = r["id"]
        assert rid not in seen_ids, f"Duplicate id: {rid}"
        seen_ids.add(rid)

        name = r["name"].strip()
        assert name and name not in seen_names, f"Invalid or duplicate name: {name}"
        seen_names.add(name)

        gid = r["group"]
        assert gid in group_by_id, f"Unknown group {gid} on {name}"
        assert r["category"] == group_by_id[gid]["name"], f"Category mismatch on {name}"
        counts[gid] += 1

        assert r["ingredients"].strip(), f"Empty ingredients on {name}"
        assert isinstance(r["steps"], list) and len(r["steps"]) >= 2, f"Invalid steps on {name}"

        url = r.get("url")
        if url is not None:
            parsed = urlparse(url)
            assert parsed.scheme == "https", f"Expected https URL: {url}"
            assert not parsed.query and not parsed.fragment, f"URL must be cleaned of query/fragment: {url}"
            is_xhs = parsed.netloc == "www.xiaohongshu.com" and parsed.path.startswith("/explore/")
            is_bili = parsed.netloc == "www.bilibili.com" and parsed.path.startswith("/video/")
            assert is_xhs or is_bili, f"Unexpected URL: {url}"
            url_count += 1
        else:
            assert r.get("source") == "用户提供", f"Missing URL on non-user recipe: {name}"

    for g in groups:
        actual = counts[g["id"]]
        assert actual == g["count"], f"Group {g['name']} expected {g['count']}, got {actual}"

    user_provided = sum(1 for r in recipes if r.get("source") == "用户提供" and r.get("url") is None)
    assert url_count == len(recipes) - user_provided, f"Expected {len(recipes) - user_provided} cleaned source URLs, got {url_count}"

    js_content = (
        "// Auto-generated from data/recipes.json by scripts/sync_data.py\n"
        f"window.RECIPE_DATA = {json.dumps(data, ensure_ascii=False, indent=2)};\n"
    )
    JS_PATH.write_text(js_content, encoding="utf-8")
    print(f"OK: validated {len(recipes)} recipes across {len(groups)} groups ({url_count} cleaned source URLs) -> {JS_PATH.name}")


if __name__ == "__main__":
    main()
