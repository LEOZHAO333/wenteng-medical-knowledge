"""Regression tests for the IndexNow live-page guard (GPT review on PR #92, 2026-12-01).

Run: python3 -m unittest discover -s pet-site/scripts -p 'test_indexnow_notify.py'
"""
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import indexnow_notify as n  # noqa: E402

URL = "https://pet.japanmedai.com/qa/cat-dandruff/"
HTML = {"Content-Type": "text/html; charset=utf-8"}


def page(head):
    return f"<!doctype html><html><head>{head}</head><body>x</body></html>".encode()


class CheckPage(unittest.TestCase):
    def test_ok(self):
        self.assertIsNone(n.check_page(URL, 200, URL, HTML, page(f'<link rel="canonical" href="{URL}">')))

    def test_missing_canonical_is_held(self):
        self.assertEqual(n.check_page(URL, 200, URL, HTML, page("<title>t</title>")), "missing canonical")

    def test_canonical_mismatch_is_held(self):
        other = "https://pet.japanmedai.com/zh-hant/qa/cat-dandruff/"
        self.assertIn("canonical mismatch", n.check_page(URL, 200, URL, HTML, page(f'<link rel="canonical" href="{other}">')))

    def test_meta_noindex_is_held(self):
        head = f'<meta name="robots" content="noindex, follow"><link rel="canonical" href="{URL}">'
        self.assertEqual(n.check_page(URL, 200, URL, HTML, page(head)), "HTML noindex")

    def test_header_noindex_is_held(self):
        hdr = dict(HTML, **{"X-Robots-Tag": "noindex"})
        self.assertEqual(n.check_page(URL, 200, URL, hdr, page(f'<link rel="canonical" href="{URL}">')), "X-Robots-Tag noindex")

    def test_redirect_or_error_is_held(self):
        self.assertIsNotNone(n.check_page(URL, 200, URL + "x/", HTML, page(f'<link rel="canonical" href="{URL}">')))
        self.assertIsNotNone(n.check_page(URL, 500, URL, HTML, b""))

    def test_not_html_is_held(self):
        self.assertEqual(n.check_page(URL, 200, URL, {"Content-Type": "text/plain"}, b"x"), "not HTML")


class Manifest(unittest.TestCase):
    def test_requested_urls_accepts_several(self):
        self.assertEqual(n.requested_urls(''), [])
        self.assertEqual(n.requested_urls(' https://pet.japanmedai.com/ '), ['https://pet.japanmedai.com/'])
        self.assertEqual(n.requested_urls('https://pet.japanmedai.com/,https://pet.japanmedai.com/cat/\nhttps://pet.japanmedai.com/ https://pet.japanmedai.com/dog/'),
                         ['https://pet.japanmedai.com/', 'https://pet.japanmedai.com/cat/', 'https://pet.japanmedai.com/dog/'])

    def test_manifest_urls_all_allowed_and_within_batch(self):
        text = (pathlib.Path(__file__).resolve().parent.parent / "indexnow-approved-urls.txt").read_text(encoding="utf-8")
        urls = n.manifest_urls(text)
        self.assertTrue(urls)
        self.assertEqual([u for u in urls if not n.url_allowed(u)], [])


if __name__ == "__main__":
    unittest.main()
