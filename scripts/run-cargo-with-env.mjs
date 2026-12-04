import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const sepIdx = args.indexOf("--");
const flags = sepIdx === -1 ? [] : args.slice(0, sepIdx);
const cmdArgs = sepIdx === -1 ? args : args.slice(sepIdx + 1);

if (cmdArgs.length === 0) {
	console.error(
		"Usage: node scripts/run-cargo-with-env.mjs [--clear-wrapper] -- <command> [args...]",
	);
	process.exit(2);
}

const env = {
	...process.env,
	CARGO_UNSTABLE_CODEGEN_BACKEND: "true",
	CARGO_PROFILE_DEV_CODEGEN_BACKEND: "llvm",
};

if (flags.includes("--clear-wrapper")) {
	env.RUSTC_WRAPPER = "";
}

const [cmd, ...rest] = cmdArgs;
const result = spawnSync(cmd, rest, {
	stdio: "inherit",
	env,
	shell: process.platform === "win32",
});

process.exit(result.status ?? 1);
