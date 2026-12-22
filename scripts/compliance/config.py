"""
scripts/compliance/config.py

Constants and configuration definitions for spec compliance verification.
"""

GENERIC_KEYWORDS = {
    "number", "bytes", "format", "add", "convert", "sign", "encrypt", "decrypt",
    "digest", "compare", "protect", "loop", "path", "playing", "position", "pause",
    "name", "duration", "error", "preload", "version", "meta.", "type", "id", "file",
    "title", "text", "value", "width", "height", "x", "y", "status", "index", "key",
    "data", "mode", "scope", "time", "open", "close", "save", "load", "clear", "reset",
    "set", "get", "item", "list", "count", "string", "bool", "boolean", "int", "integer",
    "float", "array", "map", "object", "null", "none", "true", "false", "default", "initial",
    "final", "temp", "line", "row", "col", "column", "size", "len", "length",
    "char", "animation", "element", "collision"
}

LAYER_ORDER = ("core", "backend", "ui_logic", "ui_view", "tests", "other")
KNOWN_LAYERS = ("core", "backend", "ui_logic", "ui_view", "tests")
MAX_MATCHES_PER_LAYER = 5
MAX_IMPL_LOCATIONS = 6

# First-token command prefixes for comma-delimited compound syntax (e.g. `\![execute,rdap-get]`, `interval,bind`)
# that must NOT be split into individual generic words when written without spaces after commas.
COMPOUND_COMMA_PREFIXES = {
    "execute", "cancel", "set", "get", "open", "close", "lock", "unlock",
    "enter", "leave", "raise", "change", "call", "bind", "move", "notify",
    "embed", "sound", "timerraise", "reload", "update", "vanish", "interval",
    "timemachine", "quicksession", "anim", "balloon", "surface", "property",
}

EXCLUDED_STATUS_MARKERS = ("➖", "🚫", "対象外", "対応除外", "仕様対応除外")

