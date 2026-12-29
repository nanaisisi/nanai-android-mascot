import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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

function toPosixPath(filePath) {
	return filePath.replace(/\\/g, "/");
}

function resolveAndroidNdkBinDir(currentEnv) {
	const directNdk = currentEnv.NDK_HOME || currentEnv.ANDROID_NDK_HOME;
	let ndkDir = directNdk && existsSync(directNdk) ? directNdk : null;

	if (!ndkDir) {
		const sdkRoot = currentEnv.ANDROID_HOME || currentEnv.ANDROID_SDK_ROOT;
		const ndkRoot = sdkRoot ? path.join(sdkRoot, "ndk") : null;
		if (ndkRoot && existsSync(ndkRoot)) {
			const versions = readdirSync(ndkRoot).sort();
			if (versions.length > 0) {
				ndkDir = path.join(ndkRoot, versions[versions.length - 1]);
			}
		}
	}

	if (!ndkDir) {
		return null;
	}

	const binDir = path.join(
		ndkDir,
		"toolchains",
		"llvm",
		"prebuilt",
		"windows-x86_64",
		"bin",
	);
	return existsSync(binDir) ? binDir : null;
}

function escapeGnuMakeArg(value) {
	return value.replace(/([ \\])/g, "\\$1");
}

const isAndroidCmd =
	cmdArgs.includes("android") ||
	cmdArgs.some((arg) => arg.includes("-linux-android"));

// Work around `luajit-src` cross-compilation bugs on Windows hosts:
// 1. `luajit-src` checks `llvm-strip` without `.exe`, so set `TARGET_STRIP`.
// 2. `cargo tauri android` sets `TARGET_AR` to plain `llvm-ar.exe` (for `cc`),
//    which fails LuaJIT's Makefile (`$(TARGET_AR) $@ ...`) without `rcus`.
//    Pass `TARGET_AR=<llvm-ar.exe> rcus` via `GNUMAKEFLAGS` so only GNU `make`
//    sees `rcus` while `cc` crate still receives plain `TARGET_AR`.
// 3. `luajit-src` forwards `-fPIC` and `-lm` to `HOST_CC`, which MSVC-target
//    `clang` rejects; wrap `clang` via `scripts/luajit-host-cc.mjs`.
if (process.platform === "win32" && isAndroidCmd) {
	const ndkBinDir = resolveAndroidNdkBinDir(env);
	if (ndkBinDir) {
		if (!env.TARGET_STRIP) {
			const llvmStrip = path.join(ndkBinDir, "llvm-strip.exe");
			if (existsSync(llvmStrip)) {
				env.TARGET_STRIP = toPosixPath(llvmStrip);
			}
		}

		const llvmAr = path.join(ndkBinDir, "llvm-ar.exe");
		if (
			existsSync(llvmAr) &&
			!(env.GNUMAKEFLAGS || "").includes("TARGET_AR=")
		) {
			const arCmd = `${toPosixPath(llvmAr)} rcus`;
			const override = `TARGET_AR=${escapeGnuMakeArg(arCmd)}`;
			env.GNUMAKEFLAGS = env.GNUMAKEFLAGS
				? `${env.GNUMAKEFLAGS} ${override}`
				: override;
		}
	}

	if (!env.HOST_CC) {
		const scriptDir = path.dirname(fileURLToPath(import.meta.url));
		const hostCcScript = toPosixPath(
			path.join(scriptDir, "luajit-host-cc.mjs"),
		);
		const quotedScript = hostCcScript.includes(" ")
			? `"${hostCcScript}"`
			: hostCcScript;
		env.HOST_CC = `node ${quotedScript}`;
	}

	// Prevent LuaJIT's Makefile from failing `TARGET_TESTUNWIND` on Windows
	// (`exec 2>/dev/null; ... grep ... eh_frame`), which causes `lj_err.c` to
	// error out on x86_64-linux-android. Android NDK Clang always emits `.eh_frame`.
	// Also pair `HOST_SYS=Windows` with `HOST_MSYS=mingw` when running under bash
	// so `GIT_RELVER` stays POSIX shell syntax while host binaries use `.exe`.
	if (!env.HOST_SYS) {
		env.HOST_SYS = "Windows";
	}
	if (!env.HOST_MSYS) {
		env.HOST_MSYS = "mingw";
	}
	if (!env.TARGET_TESTUNWIND) {
		env.TARGET_TESTUNWIND = "E";
	}

	// Work around `embed-resource 3.0.12` bug on Windows MSVC hosts:
	// `windows_msvc::ResourceCompiler::is_supported()` ignores `TARGET`, causing
	// `pasta_shiori`'s `build.rs` to run `rc.exe` and link a Windows COFF `.lib`
	// into Android's `libpasta.so`. Point Android-specific `RC_<target>` vars to
	// a wrapper that writes a valid empty UNIX archive (`!<arch>\n`) for `ld.lld`.
	const scriptDir = path.dirname(fileURLToPath(import.meta.url));
	const noopRcCmd = path.join(scriptDir, "android-noop-rc.cmd");
	if (existsSync(noopRcCmd)) {
		for (const androidTarget of [
			"aarch64_linux_android",
			"armv7_linux_androideabi",
			"i686_linux_android",
			"x86_64_linux_android",
		]) {
			const rcVar = `RC_${androidTarget}`;
			if (!env[rcVar]) {
				env[rcVar] = noopRcCmd;
			}
		}
	}
}

const [cmd, ...rest] = cmdArgs;
const result = spawnSync(cmd, rest, {
	stdio: "inherit",
	env,
	shell: process.platform === "win32",
});

process.exit(result.status ?? 1);
