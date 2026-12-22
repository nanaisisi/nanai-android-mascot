"""
tests/spec/test_verify_spec_web_links.py

Unit tests for official UKADOC (`ukadoc-spec` and `ukadoc-ssp`) web URL resolution
and validation.
"""

import os
import shutil
import tempfile
import unittest

from scripts.compliance.web_links import (
    UkatechUrlResolver,
    fix_web_links_in_file,
    spec_out_name,
)


class TestVerifySpecWebLinks(unittest.TestCase):
    def setUp(self):
        self.test_dir = tempfile.mkdtemp()
        spec_root = os.path.join(self.test_dir, "docs", "ukadoc-spec")
        ssp_root = os.path.join(self.test_dir, "docs", "ukadoc-ssp")

        # Build a minimal bundled ukadoc-spec directory with duplicate basenames
        os.makedirs(os.path.join(spec_root, "list", "shiori-event-ex", "saori-httpc-dll"), exist_ok=True)
        os.makedirs(os.path.join(spec_root, "descript", "balloon", "descript-txt"), exist_ok=True)
        os.makedirs(os.path.join(spec_root, "descript", "balloon", "balloonsoption"), exist_ok=True)
        os.makedirs(os.path.join(spec_root, "dev"), exist_ok=True)
        os.makedirs(os.path.join(spec_root, "memo"), exist_ok=True)
        os.makedirs(os.path.join(ssp_root, "scripts"), exist_ok=True)

        with open(os.path.join(spec_root, "list", "shiori-event-ex", "index.md"), "w", encoding="utf-8") as f:
            f.write("# Ex Events\n\n## 一覧\n- [saori](saori-httpc-dll/index.md)\n")
        with open(os.path.join(spec_root, "list", "shiori-event-ex", "saori-httpc-dll", "index.md"), "w", encoding="utf-8") as f:
            f.write("# saori-httpc-dll\n\n## 一覧\n- [OnHttpcNotify](OnHttpcNotify.md)\n")
        with open(os.path.join(spec_root, "list", "shiori-event-ex", "saori-httpc-dll", "OnHttpcNotify.md"), "w", encoding="utf-8") as f:
            f.write("# OnHttpcNotify\n")

        with open(os.path.join(spec_root, "descript", "balloon", "index.md"), "w", encoding="utf-8") as f:
            f.write(
                "# Balloon\n\n## 一覧\n"
                "- [descript](descript-txt/index.md)\n"
                "- [option](balloonsoption/index.md)\n"
            )
        with open(os.path.join(spec_root, "descript", "balloon", "descript-txt", "index.md"), "w", encoding="utf-8") as f:
            f.write("# descript.txt\n\n## 一覧\n- [name](name.md)\n")
        with open(os.path.join(spec_root, "descript", "balloon", "descript-txt", "name.md"), "w", encoding="utf-8") as f:
            f.write("# name\n")
        with open(os.path.join(spec_root, "descript", "balloon", "balloonsoption", "index.md"), "w", encoding="utf-8") as f:
            f.write("# balloonsoption\n\n## 一覧\n- [name](name.md)\n- [arrow](arrow.filename.md)\n")
        with open(os.path.join(spec_root, "descript", "balloon", "balloonsoption", "name.md"), "w", encoding="utf-8") as f:
            f.write("# name\n")
        with open(os.path.join(spec_root, "descript", "balloon", "balloonsoption", "arrow.filename.md"), "w", encoding="utf-8") as f:
            f.write("# arrow.filename\n")

        with open(os.path.join(spec_root, "dev", "nar.md"), "w", encoding="utf-8") as f:
            f.write("# NAR\n")
        with open(os.path.join(spec_root, "memo", "shiori-event.md"), "w", encoding="utf-8") as f:
            f.write("# Memo\n")

        self.resolver = UkatechUrlResolver(base_dir=self.test_dir)

    def tearDown(self):
        shutil.rmtree(self.test_dir, ignore_errors=True)

    def test_spec_out_name(self):
        self.assertEqual(spec_out_name("list/shiori-event-ex/index.md"), "list_shiori_event_ex.html")
        self.assertEqual(spec_out_name("descript/shell-surfaces/index.md"), "descript_shell_surfaces.html")
        self.assertEqual(spec_out_name("memo/memo.md"), "memo.html")
        self.assertEqual(spec_out_name("memo/shiori-event.md"), "memo_shiorievent.html")
        self.assertEqual(spec_out_name("dev/nar.md"), "dev_nar.html")

    def test_resolve_bundled_and_standalone_urls(self):
        self.assertEqual(
            self.resolver.resolve_url("https://ukatech.shillest.net/ukadoc-spec/list/shiori-event-ex/saori-httpc-dll/OnHttpcNotify/"),
            "https://ukatech.shillest.net/ukadoc-spec/list_shiori_event_ex.html#OnHttpcNotify",
        )
        # Duplicate basename `name.md` gets disambiguated path-based anchor
        self.assertEqual(
            self.resolver.resolve_url("https://ukatech.shillest.net/ukadoc-spec/descript/balloon/descript-txt/name/"),
            "https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#descript-txt-name",
        )
        self.assertEqual(
            self.resolver.resolve_url("https://ukatech.shillest.net/ukadoc-spec/descript/balloon/balloonsoption/name/"),
            "https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#balloonsoption-name",
        )
        self.assertEqual(
            self.resolver.resolve_url("https://ukatech.shillest.net/ukadoc-spec/dev/nar/"),
            "https://ukatech.shillest.net/ukadoc-spec/dev_nar.html",
        )
        self.assertEqual(
            self.resolver.resolve_url("https://ukatech.shillest.net/ukadoc-spec/memo/shiori-event/"),
            "https://ukatech.shillest.net/ukadoc-spec/memo_shiorievent.html",
        )
        # Legacy shorthand alias
        self.assertEqual(
            self.resolver.resolve_url("https://ukatech.shillest.net/ukadoc-spec/spec/surfaces/"),
            "https://ukatech.shillest.net/ukadoc-spec/descript_shell_surfaces.html",
        )

    def test_resolve_ssp_urls_and_validation(self):
        self.assertEqual(
            self.resolver.resolve_url("https://ukatech.shillest.net/ukadoc-ssp/dev/faq/"),
            "https://ukatech.shillest.net/ukadoc-ssp/dev-faq.html",
        )
        self.assertEqual(
            self.resolver.resolve_url("https://ukatech.shillest.net/ukadoc-ssp/about/ssp/"),
            "https://ukatech.shillest.net/ukadoc-ssp/aboutssp.html",
        )
        self.assertEqual(
            self.resolver.resolve_url("https://ukatech.shillest.net/ukadoc-ssp/functions/calendar/menu/"),
            "https://ukatech.shillest.net/ukadoc-ssp/calendar-menu.html",
        )

        self.assertTrue(self.resolver.is_invalid_web_url("https://ukatech.shillest.net/ukadoc-spec/list/shiori-event-ex/saori-httpc-dll/OnHttpcNotify/"))
        self.assertFalse(self.resolver.is_invalid_web_url("https://ukatech.shillest.net/ukadoc-spec/list_shiori_event_ex.html#OnHttpcNotify"))
        self.assertTrue(self.resolver.is_invalid_web_url("https://ukatech.shillest.net/ukadoc-ssp/dev/faq/"))
        self.assertFalse(self.resolver.is_invalid_web_url("https://ukatech.shillest.net/ukadoc-ssp/dev-faq.html"))
        self.assertFalse(self.resolver.is_invalid_web_url("https://ukatech.shillest.net/ukadoc-spec/"))
        self.assertFalse(self.resolver.is_invalid_web_url("https://ukatech.shillest.net/ukadoc-ssp/"))

    def test_resolve_url_for_file_upgrades_bare_parent_bundle_link(self):
        audit_file = os.path.join(
            self.test_dir,
            "docs", "spec", "ukadoc-spec", "descript", "balloon", "balloonsoption", "arrow.filename.md",
        )
        os.makedirs(os.path.dirname(audit_file), exist_ok=True)
        with open(audit_file, "w", encoding="utf-8") as f:
            f.write(
                "# arrow.filename\n\n"
                "- **規格**: [balloon](https://ukatech.shillest.net/ukadoc-spec/descript/balloon/)\n"
            )
        count = fix_web_links_in_file(audit_file, self.resolver, dry_run=False)
        self.assertEqual(count, 1)
        with open(audit_file, "r", encoding="utf-8") as f:
            updated = f.read()
        self.assertIn("https://ukatech.shillest.net/ukadoc-spec/descript_balloon.html#arrow.filename", updated)


if __name__ == "__main__":
    unittest.main()
