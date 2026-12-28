#!/usr/bin/env python3
"""Restrict pet IndexNow notifications to explicitly approved, live indexable pages."""
from html.parser import HTMLParser
import os
from pathlib import Path
import re
import subprocess
import urllib.error
import urllib.request
from urllib.parse import urlsplit

ORIGIN = "https://pet.japanmedai.com"
KEY = "02665677707787c9ab712f090a86e364"
KEY_URL = f"{ORIGIN}/{KEY}.txt"
ALLOWLIST = Path("pet-site/indexnow-approved-urls.txt")
MAX_BATCH = 1100  # Founder 2026-11-13: one-time backfill (300); 2026-12-01: 334 新问答 + 4 专题 + 繁體版 /zh-hant/ 一次通知

class MetaRules(HTMLParser):
    def __init__(self):
        super().__init__()
        self.noindex = False
        self.canonical = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "meta" and attrs.get("name", "").lower() in ("robots", "bingbot"):
            self.noindex |= "noindex" in attrs.get("content", "").lower()
        if tag == "link" and "canonical" in attrs.get("rel", "").lower().split():
            self.canonical = attrs.get("href")

def url_allowed(url):
    parsed = urlsplit(url)
    return (parsed.scheme == "https" and parsed.netloc == "pet.japanmedai.com"
            and not parsed.query and not parsed.fragment and url == ORIGIN + (parsed.path or "/"))

def fetch(url, tries=10, wait=20):
    """The workflow starts on push, before Vercel finishes deploying: retry 404/5xx/network errors for up to ~3 minutes."""
    import time
    for i in range(tries):
        req = urllib.request.Request(url, headers={"User-Agent": "RiChongTong-IndexNow/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                return resp.status, resp.geturl(), resp.headers, resp.read()
        except urllib.error.HTTPError as e:
            if e.code not in (404, 429, 500, 502, 503, 504) or i == tries - 1:
                raise
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if i == tries - 1:
                raise
        time.sleep(wait)


def check_page(url, status, resolved, headers, data):
    """Return None if the live page may be notified, else the HOLD reason.

    Canonical is required and must equal the notified URL exactly: a page without a canonical is held too
    (GPT review on PR #92, 2026-12-01).
    """
    if status != 200 or resolved != url:
        return f"live page invalid (HTTP {status}, final URL {resolved})"
    if "text/html" not in headers.get("Content-Type", "").lower():
        return "not HTML"
    if "noindex" in headers.get("X-Robots-Tag", "").lower():
        return "X-Robots-Tag noindex"
    head = MetaRules()
    head.feed(data.decode("utf-8", errors="replace"))
    if head.noindex:
        return "HTML noindex"
    if head.canonical is None:
        return "missing canonical"
    if head.canonical != url:
        return f"canonical mismatch ({head.canonical})"
    return None


def manifest_urls(text):
    return {line.strip() for line in text.splitlines() if line.strip() and not line.lstrip().startswith("#")}


def urls_added_since(base_sha, approved):
    """URLs in the current manifest that were not in the manifest at base_sha (push diff or manual re-run)."""
    if not re.fullmatch(r"[a-f0-9]{40}", base_sha or "") or base_sha == "0" * 40:
        raise SystemExit("HOLD: cannot inspect manifest changes (need a full 40-character base SHA)")
    path = base_sha + ":pet-site/indexnow-approved-urls.txt"
    exists = subprocess.run(["git", "cat-file", "-e", path], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0
    if subprocess.run(["git", "cat-file", "-e", base_sha], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode != 0:
        raise SystemExit(f"HOLD: base SHA {base_sha} not found in checkout (fetch-depth too shallow?)")
    previous = subprocess.check_output(["git", "show", path], stderr=subprocess.DEVNULL).decode("utf-8") if exists else ""
    return sorted(approved - manifest_urls(previous))


def requested_urls(value):
    """workflow_dispatch input: one URL, or several separated by spaces, commas or newlines; order kept, duplicates dropped."""
    return list(dict.fromkeys(u for u in value.replace(",", " ").split() if u))


def main():
    approved = manifest_urls(ALLOWLIST.read_text(encoding="utf-8"))
    if any(not url_allowed(url) for url in approved):
        raise SystemExit("HOLD: invalid URL in approval manifest")
    since = os.getenv("SINCE_SHA", "").strip()
    if os.getenv("EVENT_NAME") == "push":
        urls = urls_added_since(os.getenv("BEFORE_SHA", ""), approved)
    elif since:
        # Manual re-run after a HOLD: re-notify everything the manifest added since that commit.
        urls = urls_added_since(since, approved)
    else:
        # One URL, or several separated by spaces/commas/newlines (Founder 2026-12-28: re-notify revised hub pages)
        urls = requested_urls(os.environ.get("REQUESTED_URL", ""))
    if not urls:
        print("No newly approved URL. No request sent.")
        return
    if len(urls) > MAX_BATCH or any(url not in approved for url in urls):
        raise SystemExit(f"HOLD: unapproved URL or >{MAX_BATCH} URLs")
    status, resolved, headers, data = fetch(KEY_URL)
    if status != 200 or resolved != KEY_URL or data.decode("utf-8").strip() != KEY:
        raise SystemExit("HOLD: public domain key check failed")

    from concurrent.futures import ThreadPoolExecutor

    def verify(url):
        try:
            return url, check_page(url, *fetch(url))
        except Exception as e:  # noqa: BLE001 - report every failing URL, then hold the whole batch
            return url, f"fetch failed: {e}"

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(verify, urls))
    problems = [(u, why) for u, why in results if why]
    if problems:
        for u, why in problems[:50]:
            print(f"HOLD {u}: {why}")
        raise SystemExit(f"HOLD: {len(problems)} of {len(urls)} URLs failed live checks; nothing was sent. "
                         "Fix them, then re-run via workflow_dispatch with since_sha set to the manifest's previous commit.")
    safe = [u for u, _ in results]
    import json
    body = json.dumps({"host": "pet.japanmedai.com", "key": KEY, "keyLocation": KEY_URL, "urlList": safe}).encode("utf-8")
    req = urllib.request.Request("https://api.indexnow.org/indexnow", data=body, method="POST",
                                 headers={"Content-Type": "application/json; charset=utf-8", "User-Agent": "RiChongTong-IndexNow/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            code = r.status
    except urllib.error.HTTPError as e:
        code = e.code
    print(f"IndexNow batch: {len(safe)} URLs => HTTP {code}")
    if code not in (200, 202):
        raise SystemExit(f"IndexNow did not accept: HTTP {code}")

if __name__ == "__main__":
    main()
