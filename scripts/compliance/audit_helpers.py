"""
scripts/compliance/audit_helpers.py

Audit file inspection and identification helpers.
"""

import os
import re

from scripts.compliance.config import EXCLUDED_STATUS_MARKERS


def is_excluded_status(status_text: str) -> bool:
    """Returns True if a status string marks the spec item as excluded (仕様対応除外 / 対象外)."""
    if not status_text:
        return False
    return any(marker in status_text for marker in EXCLUDED_STATUS_MARKERS)


def is_false_positive_status(status_text: str) -> bool:
    """Returns True if a status string is explicitly annotated as a false positive (誤検出)."""
    if not status_text:
        return False
    return "誤検出" in status_text


def extract_exclusion_reason(content: str) -> str:
    """Extracts the `- **除外理由**: ...` metadata value if present."""
    m = re.search(r"-\s*\*\*除外理由\*\*:\s*([^\r\n]+)", content)
    return m.group(1).strip() if m else ""


def normalize_exclusion_category(reason: str) -> str:
    """Normalizes an exclusion reason into its top-level category name."""
    if not reason:
        return "理由未分類"
    head = re.split(r"[（(：:―—\-/]", reason, maxsplit=1)[0].strip()
    return head or "理由未分類"


def extract_platform_scope(content: str) -> str:
    """Extracts the `- **プラットフォーム**: ...` metadata value if present."""
    m = re.search(r"-\s*\*\*プラットフォーム\*\*:\s*([^\r\n]+)", content)
    return m.group(1).strip() if m else ""


def normalize_platform_scope(scope: str) -> str:
    """Normalizes a platform scope label into its canonical category name."""
    if not scope:
        return "全OS共通"
    head = re.split(r"[（(：:―—\-/]", scope, maxsplit=1)[0].strip()
    return head or "全OS共通"


def get_actual_filename(filepath: str) -> str:
    """Returns the exact-case filename stored on disk (handling Windows case-insensitivity)."""
    dirname = os.path.dirname(filepath) or "."
    basename = os.path.basename(filepath)
    if os.path.isdir(dirname):
        try:
            for entry in os.listdir(dirname):
                if entry.lower() == basename.lower():
                    return entry
        except Exception:
            pass
    return basename


def is_spec_item_readme(filepath: str, content: str = None) -> bool:
    """Checks whether a readme.md / README.md path is a spec item file rather than a category README."""
    basename = os.path.basename(filepath)
    if basename.lower() != "readme.md":
        return False
    actual_name = get_actual_filename(filepath)
    if content is None:
        if not os.path.isfile(filepath):
            return False
        try:
            with open(filepath, "r", encoding="utf-8", errors="ignore") as f:
                content = f.read()
        except Exception:
            return False
    if r"\n" in content:
        content = content.replace(r"\n", "\n")
    has_status = bool(re.search(r"-\s*\*\*対応状況\*\*:\s*([^\r\n]+)", content))
    has_readme_kw = bool(re.search(r"-\s*\*\*検索語\*\*:\s*readme\b", content, re.IGNORECASE))
    if has_readme_kw:
        return True
    if actual_name == "readme.md" and has_status:
        return True
    return False


def is_category_table_index(filepath: str, content: str = None) -> bool:
    """Checks whether an index.md file is a category table index."""
    actual_name = get_actual_filename(filepath)
    if actual_name != "index.md":
        return False
    if content is None:
        if not os.path.isfile(filepath):
            return False
        try:
            with open(filepath, "r", encoding="utf-8", errors="ignore") as f:
                content = f.read()
        except Exception:
            return False
    if r"\n" in content:
        content = content.replace(r"\n", "\n")
    has_status = bool(re.search(r"-\s*\*\*対応状況\*\*:\s*([^\r\n]+)", content))
    has_table = "|" in content
    return has_table and not has_status


def is_spec_audit_file(filepath: str) -> bool:
    """Determines whether a markdown file is an individual spec item audit file."""
    actual_name = get_actual_filename(filepath)
    if actual_name in ("SUMMARY.md", "INDEX.md", "COVERAGE.md", "ukadoc-and-ssp-master-comparison.md"):
        return False
    if actual_name.lower() == "readme.md":
        return is_spec_item_readme(filepath)
    if actual_name == "index.md":
        if is_category_table_index(filepath):
            return False
        try:
            with open(filepath, "r", encoding="utf-8", errors="ignore") as f:
                content = f.read()
            if r"\n" in content:
                content = content.replace(r"\n", "\n")
            return bool(re.search(r"-\s*\*\*対応状況\*\*:\s*([^\r\n]+)", content))
        except Exception:
            return False
    return True
