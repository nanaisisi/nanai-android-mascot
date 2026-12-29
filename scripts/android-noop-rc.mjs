import fs from "node:fs";
import path from "node:path";

// No-op RC wrapper for cross-compiling to Android from Windows hosts.
// `embed-resource 3.0.12` invokes `rc.exe` unconditionally on Windows MSVC hosts
// even for non-Windows targets (such as `pasta_shiori`'s cdylib on Android),
// emitting a Windows COFF `.lib` that `ld.lld` rejects with `unknown file type`.
// Writing an empty UNIX static archive (`!<arch>\n`) satisfies `ld.lld` harmlessly.
const args = process.argv.slice(2);
let outFile = null;

for (let i = 0; i < args.length; i++) {
	const arg = args[i];
	const lower = arg.toLowerCase();
	if (lower === "/fo" || lower === "-fo") {
		outFile = args[i + 1] ?? null;
		break;
	}
	if (lower.startsWith("/fo") || lower.startsWith("-fo")) {
		outFile = arg.slice(3);
		break;
	}
}

if (!outFile) {
	console.error(
		`[android-noop-rc] missing /fo output path in args: ${args.join(" ")}`,
	);
	process.exit(1);
}

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, Buffer.from("!<arch>\n", "ascii"));
