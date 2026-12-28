"""
scripts/compliance/web_links.py

Resolves and validates official UKADOC web URLs (`ukadoc-spec` and `ukadoc-ssp`)
based on the upstream `oldstyle/build.py` and `scripts/prepare_site.py` rules.
"""

import ast
import os
import posixpath
import re
from urllib.parse import unquote

SPEC_SITE_URL = "https://ukatech.shillest.net/ukadoc-spec/"
SSP_SITE_URL = "https://ukatech.shillest.net/ukadoc-ssp/"

SPEC_BUNDLE_DIRS = ("descript", "list", "spec")
SPEC_SINGLE_DIRS = ("manual", "dev", "memo", "spec")
SPEC_NAME_EXCEPTIONS = {
    "memo/memo.md": "memo.html",
    "memo/shiori-event.md": "memo_shiorievent.html",
}

LEGACY_SPEC_ALIASES = {
    "spec/surfaces": f"{SPEC_SITE_URL}descript_shell_surfaces.html",
    "spec/sakura-script": f"{SPEC_SITE_URL}list_sakura_script.html",
    "spec/saori": f"{SPEC_SITE_URL}spec_saori_ex.html",
    "spec/balloon": f"{SPEC_SITE_URL}descript_balloon.html",
    "dev": SPEC_SITE_URL,
}

INDEX_SECTION = "\n## 一覧\n"
LIST_LINK_RE = re.compile(r"^- \[.*\]\(([^)]+)\)\s*$")
NOTE_AFTER_RE = re.compile(r"(.+)\.note(?:-(\d+))?\.md")

UKATECH_URL_RE = re.compile(
    r"https://ukatech\.shillest\.net/(ukadoc-spec|ukadoc-ssp)(/[^\s\)\"<>'`]*)?"
)

# Fallback PAGES map mirroring `docs/ukadoc-ssp/scripts/prepare_site.py`.
FALLBACK_SSP_PAGES = {
    "index": "INDEX.md",
    "howto": "howto/index.md",
    "howto-boot": "howto/boot.md",
    "howto-use": "howto/use.md",
    "howto-rclick": "howto/rclick.md",
    "howto-add": "howto/add.md",
    "howto-verup": "howto/verup.md",
    "howto-plugin": "howto/plugin.md",
    "howto-headline": "howto/headline.md",
    "functions": "functions/index.md",
    "calendar": "functions/calendar/index.md",
    "calendar-schedule": "functions/calendar/schedule.md",
    "calendar-menu": "functions/calendar/menu.md",
    "sspim": "functions/sspim/index.md",
    "sspim-addto": "functions/sspim/addto.md",
    "sspim-sendto": "functions/sspim/sendto.md",
    "explorer": "functions/explorer/index.md",
    "explorer-menu": "functions/explorer/menu.md",
    "pictureviewer": "functions/pictureviewer.md",
    "archiveviewer": "functions/archiveviewer.md",
    "backlog": "functions/backlog.md",
    "windowmode": "functions/windowmode.md",
    "speech_recognition": "functions/speech-recognition.md",
    "speech_synthesis": "functions/speech-synthesis.md",
    "other": "functions/other.md",
    "shortcut": "functions/shortcut.md",
    "option": "functions/option.md",
    "config": "config/index.md",
    "config-eachghost": "config/eachghost.md",
    "config-ippan": "config/ippan.md",
    "config-ghost": "config/ghost.md",
    "config-ghost2": "config/ghost2.md",
    "config-folder": "config/folder.md",
    "config-disp": "config/disp.md",
    "config-talk": "config/talk.md",
    "config-saveshare": "config/saveshare.md",
    "config-dictation": "config/dictation.md",
    "config-conn1": "config/conn1.md",
    "config-conn2": "config/conn2.md",
    "config-pop": "config/pop.md",
    "config-extprog": "config/extprog.md",
    "config-im": "config/im.md",
    "config-i18n": "config/i18n.md",
    "config-streamingtool": "config/streamingtool.md",
    "config-advanced": "config/advanced.md",
    "config-dev": "config/dev.md",
    "information": "about/information.md",
    "links": "about/links.md",
    "faq": "about/faq.md",
    "reference": "about/reference.md",
    "aboutssp": "about/ssp.md",
    "about-ssph": "about/ssph.md",
    "about-mcp-exe": "about/mcp-exe.md",
    "dev": "dev/index.md",
    "dev-scriptlog": "dev/scriptlog.md",
    "dev-palette": "dev/palette.md",
    "dev-links": "dev/links.md",
    "dev-faq": "dev/faq.md",
}


def spec_out_name(md_rel: str) -> str:
    """Mirrors `docs/ukadoc-spec/oldstyle/build.py:out_name`."""
    md_rel = md_rel.replace("\\", "/")
    if md_rel in SPEC_NAME_EXCEPTIONS:
        return SPEC_NAME_EXCEPTIONS[md_rel]
    if md_rel in ("index.md", "INDEX.md"):
        return "index.html"
    parts = md_rel[:-3].split("/")
    if parts[-1] == "index":
        parts = parts[:-1]
    return "_".join(p.replace("-", "_") for p in parts) + ".html"


def _note_sort_key(name: str) -> int:
    m = NOTE_AFTER_RE.fullmatch(name)
    return int(m.group(2) or 1) if m else 1


def _list_children(root: str, index_rel: str):
    full_path = os.path.join(root, index_rel)
    if not os.path.isfile(full_path):
        return []
    with open(full_path, "r", encoding="utf-8", errors="ignore") as f:
        text = f.read()
    if INDEX_SECTION not in text:
        return []
    section = text.split(INDEX_SECTION, 1)[1].split("\n## ", 1)[0]
    here = posixpath.dirname(index_rel)
    out = []
    for line in section.splitlines():
        m = LIST_LINK_RE.match(line)
        if m:
            out.append(posixpath.normpath(posixpath.join(here, unquote(m.group(1)))))

    notes = {}
    here_dir = os.path.join(root, here)
    if os.path.isdir(here_dir):
        for name in sorted(os.listdir(here_dir)):
            m = NOTE_AFTER_RE.fullmatch(name)
            if not m:
                continue
            target = posixpath.join(here, m.group(1) + ".md")
            if target in out:
                notes.setdefault(target, []).append(posixpath.join(here, name))

    result = []
    for path in out:
        result.append(path)
        result.extend(
            sorted(notes.get(path, []), key=lambda p: _note_sort_key(posixpath.basename(p)))
        )
    return result


def _collect_bundle(root: str, index_rel: str, depth: int = 1):
    yield index_rel, depth, True
    for child in _list_children(root, index_rel):
        if child.endswith("/index.md"):
            yield from _collect_bundle(root, child, depth + 1)
        else:
            yield child, depth + 1, False


def build_ukadoc_spec_url_map(ukadoc_spec_root: str = "docs/ukadoc-spec"):
    """
    Builds `(path_to_url, lower_path_to_url, valid_html_files)` from `docs/ukadoc-spec/`.
    Keys include relative markdown paths (with and without `.md`) and directory paths.
    """
    path_to_url = {}
    valid_html = {"index.html"}

    if not os.path.isdir(ukadoc_spec_root):
        return path_to_url, {}, valid_html

    def register(key: str, url: str):
        key = key.strip("/")
        if key:
            path_to_url[key] = url

    # 1. Bundled directories (`descript/<name>/`, `list/<name>/`, `spec/<name>/`)
    for bdir in SPEC_BUNDLE_DIRS:
        broot = os.path.join(ukadoc_spec_root, bdir)
        if not os.path.isdir(broot):
            continue
        for entry in sorted(os.listdir(broot)):
            page_dir = f"{bdir}/{entry}"
            idx_rel = f"{page_dir}/index.md"
            if not os.path.isfile(os.path.join(ukadoc_spec_root, idx_rel)):
                continue

            html_name = spec_out_name(idx_rel)
            valid_html.add(html_name)
            page_url = f"{SPEC_SITE_URL}{html_name}"

            units = list(_collect_bundle(ukadoc_spec_root, idx_rel, 1))

            def candidate(rel: str, is_index: bool) -> str:
                return posixpath.basename(posixpath.dirname(rel)) if is_index else posixpath.basename(rel)[:-3]

            counts = {}
            for rel, _, is_index in units:
                c = candidate(rel, is_index)
                counts[c] = counts.get(c, 0) + 1

            for rel, depth, is_index in units:
                c = candidate(rel, is_index)
                if counts[c] > 1:
                    sub = posixpath.relpath(posixpath.dirname(rel) if is_index else rel[:-3], page_dir)
                    key = sub.replace("/", "-") if sub != "." else c + "-page"
                else:
                    key = c

                url = page_url if rel == idx_rel else f"{page_url}#{key}"
                register(rel, url)
                if rel.endswith(".md"):
                    register(rel[:-3], url)
                if is_index:
                    register(posixpath.dirname(rel), url)

    # 2. Standalone pages (`manual/*.md`, `dev/*.md`, `memo/*.md`, `spec/*.md`)
    for sdir in SPEC_SINGLE_DIRS:
        sroot = os.path.join(ukadoc_spec_root, sdir)
        if not os.path.isdir(sroot):
            continue
        for entry in sorted(os.listdir(sroot)):
            if not entry.endswith(".md"):
                continue
            rel = f"{sdir}/{entry}"
            if rel in path_to_url:
                continue
            html_name = spec_out_name(rel)
            valid_html.add(html_name)
            url = f"{SPEC_SITE_URL}{html_name}"
            register(rel, url)
            register(rel[:-3], url)

    # 3. Also map top-level category paths (`manual`, `dev`, `memo`, `descript`, `list`, `spec`)
    register("index.md", SPEC_SITE_URL)
    register("INDEX.md", SPEC_SITE_URL)

    lower_map = {k.lower(): v for k, v in path_to_url.items()}
    return path_to_url, lower_map, valid_html


def load_ssp_pages(ukadoc_ssp_root: str = "docs/ukadoc-ssp") -> dict:
    """Loads the `PAGES` dictionary from `docs/ukadoc-ssp/scripts/prepare_site.py` (with fallback)."""
    prep_path = os.path.join(ukadoc_ssp_root, "scripts", "prepare_site.py")
    if os.path.isfile(prep_path):
        try:
            with open(prep_path, "r", encoding="utf-8", errors="ignore") as f:
                tree = ast.parse(f.read(), filename=prep_path)
            for node in tree.body:
                if isinstance(node, ast.Assign):
                    for target in node.targets:
                        if isinstance(target, ast.Name) and target.id == "PAGES":
                            pages = ast.literal_eval(node.value)
                            if isinstance(pages, dict) and pages:
                                return pages
        except Exception:
            pass
    return dict(FALLBACK_SSP_PAGES)


def build_ukadoc_ssp_url_map(ukadoc_ssp_root: str = "docs/ukadoc-ssp"):
    """
    Builds `(path_to_url, lower_path_to_url, valid_html_files)` from `docs/ukadoc-ssp/`.
    """
    pages = load_ssp_pages(ukadoc_ssp_root)
    path_to_url = {}
    valid_html = set()

    def register(key: str, url: str):
        key = key.strip("/")
        if key:
            path_to_url[key] = url

    for stem, md_rel in pages.items():
        html_name = f"{stem}.html"
        valid_html.add(html_name)
        url = SSP_SITE_URL if stem == "index" else f"{SSP_SITE_URL}{html_name}"
        register(md_rel, url)
        if md_rel.endswith(".md"):
            register(md_rel[:-3], url)
        if md_rel.endswith("/index.md"):
            register(posixpath.dirname(md_rel), url)
        register(stem, url)
        register(html_name, url)

    lower_map = {k.lower(): v for k, v in path_to_url.items()}
    return path_to_url, lower_map, valid_html


class UkatechUrlResolver:
    """Resolves and validates `https://ukatech.shillest.net/ukadoc-{spec,ssp}/...` URLs."""

    def __init__(self, base_dir: str = "."):
        self.base_dir = base_dir
        self.spec_root = os.path.join(base_dir, "docs", "ukadoc-spec")
        self.ssp_root = os.path.join(base_dir, "docs", "ukadoc-ssp")
        self.spec_map, self.spec_lower_map, self.spec_valid_html = build_ukadoc_spec_url_map(self.spec_root)
        self.ssp_map, self.ssp_lower_map, self.ssp_valid_html = build_ukadoc_ssp_url_map(self.ssp_root)

    def has_upstream_docs(self) -> bool:
        return bool(self.spec_map) and bool(self.ssp_map)

    def _lookup(self, key: str, exact_map: dict, lower_map: dict):
        key = key.strip("/")
        if not key:
            return None
        if key in exact_map:
            return exact_map[key]
        lk = key.lower()
        if lk in lower_map:
            return lower_map[lk]
        if lk.endswith(".md"):
            base = lk[:-3]
            if base in lower_map:
                return lower_map[base]
        return None

    def resolve_url(self, url: str) -> str:
        """
        Resolves a `ukatech.shillest.net/ukadoc-{spec,ssp}/...` URL to its canonical published URL.
        Returns the original URL unchanged if already canonical or unresolvable.
        """
        m = UKATECH_URL_RE.fullmatch(url)
        if not m:
            return url
        site = m.group(1)
        rest = m.group(2) or ""
        if rest in ("", "/"):
            return f"https://ukatech.shillest.net/{site}/"

        # Preserve template expressions like `${...}` in TS code
        if "${" in rest:
            return url

        path_part, _, frag = rest.lstrip("/").partition("#")
        path_clean = path_part.rstrip("/")

        if site == "ukadoc-spec":
            # Already a valid published .html file?
            if path_clean in self.spec_valid_html:
                return url
            # Legacy shorthand aliases used in historical docs
            if path_clean.lower() in LEGACY_SPEC_ALIASES:
                resolved = LEGACY_SPEC_ALIASES[path_clean.lower()]
                if frag and "#" not in resolved:
                    return f"{resolved}#{frag}"
                return resolved
            # Direct lookup (including `.md` or directory)
            resolved = self._lookup(path_clean, self.spec_map, self.spec_lower_map)
            if not resolved and "/" in path_clean:
                # Fallback: walk up parent segments (e.g. split sub-item under `dev/nar/gdm` -> `dev_nar.html`)
                cur = path_clean
                while "/" in cur:
                    cur = cur.rsplit("/", 1)[0]
                    resolved = self._lookup(cur, self.spec_map, self.spec_lower_map)
                    if resolved:
                        break
            if resolved:
                if frag and "#" not in resolved:
                    return f"{resolved}#{frag}"
                return resolved
            return url

        if site == "ukadoc-ssp":
            if path_clean in self.ssp_valid_html:
                return url
            resolved = self._lookup(path_clean, self.ssp_map, self.ssp_lower_map)
            if not resolved and "/" in path_clean:
                cur = path_clean
                while "/" in cur:
                    cur = cur.rsplit("/", 1)[0]
                    resolved = self._lookup(cur, self.ssp_map, self.ssp_lower_map)
                    if resolved:
                        break
            if resolved:
                if frag and "#" not in resolved:
                    return f"{resolved}#{frag}"
                return resolved
            return url

        return url

    def is_invalid_web_url(self, url: str) -> bool:
        """
        Returns True if a `ukatech.shillest.net/ukadoc-{spec,ssp}/...` URL uses the broken
        non-HTML directory path format instead of the published `.html` format.
        """
        m = UKATECH_URL_RE.fullmatch(url)
        if not m:
            return False
        site = m.group(1)
        rest = m.group(2) or ""
        if rest in ("", "/") or "${" in rest:
            return False
        path_part = rest.lstrip("/").partition("#")[0].rstrip("/")
        # Allow raw markdown/asset paths if explicitly referenced
        if path_part.startswith(("_raw/", "image/", "assets/")):
            return False
        if path_part in ("llms.txt", "sitemap.xml", "robots.txt"):
            return False
        if site == "ukadoc-spec":
            return path_part not in self.spec_valid_html
        if site == "ukadoc-ssp":
            return path_part not in self.ssp_valid_html
        return False

    def resolve_url_for_file(self, url: str, filepath: str) -> str:
        """
        Resolves a URL and, for individual audit files under `docs/spec/ukadoc-spec/`,
        upgrades bare parent bundle links (e.g. `descript_balloon.html`) to exact anchored links
        (e.g. `descript_balloon.html#arrow.filename`) when the file path matches an item in that bundle.
        """
        resolved = self.resolve_url(url)
        norm_fp = filepath.replace("\\", "/")
        marker = "docs/spec/ukadoc-spec/"
        if "#" not in resolved and marker in norm_fp and resolved.startswith(SPEC_SITE_URL):
            rel = norm_fp.split(marker, 1)[1]
            from_path = self._lookup(rel, self.spec_map, self.spec_lower_map)
            if from_path and "#" in from_path and from_path.split("#", 1)[0] == resolved:
                return from_path
        return resolved


def fix_web_links_in_file(filepath: str, resolver: UkatechUrlResolver, dry_run: bool = False) -> int:
    """Rewrites invalid or upgradeable UKADOC web URLs in a single file. Returns number of URLs changed."""
    with open(filepath, "r", encoding="utf-8", errors="ignore") as f:
        text = f.read()

    changes = 0

    def repl(match):
        nonlocal changes
        old_url = match.group(0)
        new_url = resolver.resolve_url_for_file(old_url, filepath)
        if new_url != old_url:
            changes += 1
        return new_url

    new_text = UKATECH_URL_RE.sub(repl, text)
    if changes > 0 and not dry_run:
        with open(filepath, "w", encoding="utf-8", newline="\n") as f:
            f.write(new_text)
    return changes

