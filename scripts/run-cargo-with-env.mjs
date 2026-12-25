import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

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

const env = { ...process.env };

// Only override codegen-backend to LLVM when a local config enables cranelift,
// avoiding unstable Cargo env vars on stable toolchains.
const localConfigPath = ".cargo/config.local.toml";
if (existsSync(localConfigPath)) {
	const localConfig = readFileSync(localConfigPath, "utf8");
	if (/^\s*codegen-backend\s*=\s*"cranelift"/m.test(localConfig)) {
		env.CARGO_UNSTABLE_CODEGEN_BACKEND = "true";
		env.CARGO_PROFILE_DEV_CODEGEN_BACKEND = "llvm";
	}
}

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
