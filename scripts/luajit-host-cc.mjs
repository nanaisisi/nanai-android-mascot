import { spawnSync } from "node:child_process";

// Host C compiler wrapper for cross-compiling `luajit-src` from Windows.
// `luajit-src` passes `-fPIC` via `XCFLAGS` and LuaJIT's Makefile passes `-lm`
// when linking `host/minilua`; MSVC-target `clang` rejects both flags.
const rawArgs = process.argv.slice(2);
const isCompileStep = rawArgs.includes("-c");
const filteredArgs = rawArgs.filter(
	(arg) => arg !== "-fPIC" && arg !== "-fpic" && arg !== "-lm",
);
if (isCompileStep) {
	filteredArgs.unshift("-D_CRT_SECURE_NO_WARNINGS");
}

const compiler = process.env.LUAJIT_HOST_CLANG || "clang";
const result = spawnSync(compiler, filteredArgs, {
	stdio: "inherit",
});

if (result.error) {
	console.error(
		`[luajit-host-cc] failed to spawn '${compiler}': ${result.error.message}`,
	);
	process.exit(1);
}

process.exit(result.status ?? 1);
