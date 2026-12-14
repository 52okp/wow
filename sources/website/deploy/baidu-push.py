#!/usr/bin/env python3
import argparse
import fcntl
import hashlib
import http.client
import json
import os
import re
import sys
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from xml.etree import ElementTree


SITE = "https://wow.52okp.com"
PRIORITY = tuple(SITE + path for path in (
    "/", "/quests/", "/quests/paladin-warhorse/", "/guide-cooking/", "/ah/",
))
SITEMAP_LOC = "{http://www.sitemaps.org/schemas/sitemap/0.9}loc"
MAIN = re.compile(rb"<main\b[^>]*>(.*?)</main\s*>", re.IGNORECASE | re.DOTALL)
SCRIPT = re.compile(rb"<script\b[^>]*>.*?</script\s*>", re.IGNORECASE | re.DOTALL)
STYLE_SCOPE = re.compile(rb"\sdata-astro-cid-[\w-]+(?:=\"[^\"]*\")?")


def read_endpoint(path):
    endpoint = urlsplit(path.read_text(encoding="utf-8-sig").strip())
    params = parse_qs(endpoint.query)
    if (endpoint.scheme not in ("http", "https") or endpoint.netloc != "data.zz.baidu.com"
            or endpoint.path != "/urls" or not params.get("token")
            or params.get("site") != [SITE]):
        raise ValueError("Expected the full API address for https://wow.52okp.com from Baidu.")
    return endpoint


def published_pages(root):
    sitemap = ElementTree.parse(root / "sitemap-sections-1.xml")
    urls = dict.fromkeys((*PRIORITY, *(entry.text or "" for entry in sitemap.iter(SITEMAP_LOC))))
    pages = {}
    for url in urls:
        if not url.startswith(SITE + "/"):
            continue
        route = url[len(SITE):]
        if not re.fullmatch(r"/(?:[a-zA-Z0-9_-]+/)+", route):
            continue
        page = (root / route.strip("/") / "index.html").resolve()
        if root not in page.parents or not page.is_file():
            continue
        body = MAIN.search(page.read_bytes())
        if body:
            content = STYLE_SCOPE.sub(b"", SCRIPT.sub(b"", body[1]))
            pages[url] = hashlib.sha256(b" ".join(content.split())).hexdigest()
    return pages


def save_state(path, state):
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, path)


def push_url(endpoint, url):
    connection_type = http.client.HTTPSConnection if endpoint.scheme == "https" else http.client.HTTPConnection
    connection = connection_type(endpoint.hostname, timeout=15)
    try:
        target = endpoint.path + "?" + endpoint.query
        connection.request("POST", target, body=(url + "\n").encode("utf-8"),
                           headers={"Content-Type": "text/plain"})
        with connection.getresponse() as response:
            if response.status == 429:
                return response.status, {}
            payload = json.loads(response.read(8192))
            if not isinstance(payload, dict):
                raise ValueError("Unexpected Baidu API response.")
            return response.status, payload
    finally:
        connection.close()


def run(root, config_dir, limit):
    endpoint = read_endpoint(config_dir / "baidu-push-url.txt")
    pages = published_pages(root)
    if not pages:
        raise ValueError("No published pages found in the site's section sitemap.")

    state_path = config_dir / "baidu-push-state.json"
    if state_path.is_file():
        state = json.loads(state_path.read_text(encoding="utf-8"))
    else:
        # Keep the first batch small and watch the other published pages for future changes.
        state = {url: checksum for url, checksum in pages.items() if url not in PRIORITY}
        save_state(state_path, state)

    pending = [url for url, checksum in pages.items() if checksum != state.get(url)]
    print(f"{len(pending)} page(s) pending.", flush=True)
    rejected = False
    for url in pending[:limit]:
        status, result = push_url(endpoint, url)
        if status == 200 and result.get("success") == 1:
            state[url] = pages[url]
            save_state(state_path, state)
            print(f"Submitted {url} (remaining quota: {result.get('remain', 'unknown')}).", flush=True)
        elif result.get("not_same_site") or result.get("not_valid"):
            print(f"Baidu rejected {url}.", file=sys.stderr, flush=True)
            rejected = True
        elif status != 429 and result.get("message") != "over quota" and result.get("remain") != 0:
            raise ValueError(f"Baidu returned HTTP {status} without accepting a URL. Check the API address and quota.")

        if status == 429 or result.get("message") == "over quota" or result.get("remain") == 0:
            print("Quota exhausted. Remaining URLs will be retried on the next run.", flush=True)
            break
    return int(rejected)


def main():
    parser = argparse.ArgumentParser(description="Submit new and updated wow.52okp.com pages to Baidu.")
    parser.add_argument("site_root", type=Path)
    parser.add_argument("--limit", type=int, default=5, help="maximum URLs submitted per run (default: 5)")
    args = parser.parse_args()
    if args.limit < 1:
        parser.error("--limit must be at least 1")
    root = args.site_root.resolve()
    config_dir = Path(__file__).resolve().parent
    if config_dir == root or root in config_dir.parents:
        parser.error("Keep the script and its API address outside the public website directory")
    try:
        with (config_dir / "baidu-push.lock").open("a", encoding="utf-8") as lock:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                print("A submission job is already running.")
                return 0
            return run(root, config_dir, args.limit)
    except FileNotFoundError as error:
        print(f"Missing required file: {error.filename}", file=sys.stderr)
    except (OSError, http.client.HTTPException):
        print("The submission or state update failed. Check the connection and file permissions.", file=sys.stderr)
    except (ValueError, ElementTree.ParseError):
        print("Check the API address, Baidu quota and local sitemap. Unconfirmed URLs stay pending.", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
