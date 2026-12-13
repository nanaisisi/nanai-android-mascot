#!/usr/bin/env node
/**
 * Android device / emulator QA helper for nanai-android-mascot.
 *
 * Usage:
 *   node scripts/qa-android.mjs                  # Check adb devices, package status, overlay permission, and env
 *   node scripts/qa-android.mjs --build          # Run Android build (via npm run android:build)
 *   node scripts/qa-android.mjs --grant-overlay  # Grant SYSTEM_ALERT_WINDOW permission via adb
 *   node scripts/qa-android.mjs --logs           # Stream filtered logcat (Rust / Tauri / Overlay / Crash)
 *   node scripts/qa-android.mjs --logs --clear   # Clear logcat buffer first, then stream
 */

import { execFileSync, spawnSync } from "node:child_process";

const APP_ID = "com.nanai-android-mascot.mascot";
const args = new Set(process.argv.slice(2));
const isWindows = process.platform === "win32";

if (args.has("--help") || args.has("-h")) {
	console.log(`Usage: node scripts/qa-android.mjs [options]

Options:
  --status         Show adb devices, install status, overlay permission, and Android env (default)
  --build          Run Android build (npm run android:build)
  --grant-overlay  Grant SYSTEM_ALERT_WINDOW permission on the connected device
  --logs           Stream filtered adb logcat for Rust/Tauri/Overlay/Errors
  --clear          Clear adb logcat buffer before streaming (with --logs)
  --help, -h       Show this help message
`);
	process.exit(0);
}

function runCapture(cmd, cmdArgs) {
	try {
		const out = execFileSync(cmd, cmdArgs, {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
		});
		return { ok: true, out: out.trim() };
	} catch (err) {
		return {
			ok: false,
			out: `${err.stdout ?? ""}\n${err.stderr ?? err.message}`.trim(),
		};
	}
}

function getConnectedDevices() {
	const res = runCapture("adb", ["devices"]);
	if (!res.ok) {
		return { adbAvailable: false, devices: [], error: res.out };
	}
	const devices = res.out
		.split(/\r?\n/)
		.slice(1)
		.map((line) => line.trim())
		.filter((line) => line && /\s+device$/.test(line))
		.map((line) => line.split(/\s+/)[0]);
	return { adbAvailable: true, devices, error: null };
}

function checkEnvironment() {
	console.log("🔧 Android Build Environment:");
	for (const key of ["ANDROID_HOME", "NDK_HOME", "JAVA_HOME"]) {
		const val = process.env[key];
		console.log(`  - ${key}: ${val ? val : "(not set)"}`);
	}
}

if (args.has("--build")) {
	console.log("📦 Building Android APK/AAB via npm run android:build...");
	const res = isWindows
		? spawnSync("npm run android:build", { stdio: "inherit", shell: true })
		: spawnSync("npm", ["run", "android:build"], { stdio: "inherit" });
	process.exit(res.status ?? 1);
}

const { adbAvailable, devices, error } = getConnectedDevices();
if (!adbAvailable) {
	console.error(`❌ adb is not available in PATH: ${error}`);
	checkEnvironment();
	process.exit(1);
}

if (devices.length === 0) {
	console.log("⚠️ No connected Android devices/emulators in 'device' state.");
	checkEnvironment();
	console.log(
		"\n💡 Connect a device with USB debugging enabled or start an AVD, then re-run `npm run qa:android`.",
	);
	process.exit(0);
}

console.log(`📱 Connected Android device(s): ${devices.join(", ")}`);

if (args.has("--grant-overlay")) {
	console.log(`🔓 Granting SYSTEM_ALERT_WINDOW to ${APP_ID}...`);
	const res = runCapture("adb", [
		"shell",
		"appops",
		"set",
		APP_ID,
		"SYSTEM_ALERT_WINDOW",
		"allow",
	]);
	if (!res.ok) {
		console.error(`❌ Failed to grant overlay permission: ${res.out}`);
		process.exit(1);
	}
	console.log("✅ SYSTEM_ALERT_WINDOW granted.");
	process.exit(0);
}

if (args.has("--logs")) {
	if (args.has("--clear")) {
		runCapture("adb", ["logcat", "-c"]);
	}
	console.log(
		"📜 Streaming filtered logcat (RustStdoutStderr, Tauri, AndroidRuntime:E, *:S)... Press Ctrl+C to stop.",
	);
	const res = spawnSync(
		"adb",
		[
			"logcat",
			"-v",
			"time",
			"RustStdoutStderr:V",
			"Tauri:V",
			"tauri:V",
			"chromium:W",
			"AndroidRuntime:E",
			"*:S",
		],
		{ stdio: "inherit" },
	);
	process.exit(res.status ?? 0);
}

// Default: status check
const pkgCheck = runCapture("adb", ["shell", "pm", "path", APP_ID]);
if (pkgCheck.ok && pkgCheck.out) {
	console.log(`✅ App installed: ${pkgCheck.out}`);
	const opCheck = runCapture("adb", [
		"shell",
		"appops",
		"get",
		APP_ID,
		"SYSTEM_ALERT_WINDOW",
	]);
	console.log(
		`🛡️ Overlay permission: ${opCheck.ok ? opCheck.out.replace(/\r?\n/g, " ") : "unknown"}`,
	);
} else {
	console.log(`ℹ️ App (${APP_ID}) is not installed on the target device.`);
}

checkEnvironment();
console.log("\n📋 Android QA quick actions:");
console.log(
	"  - Grant overlay permission : node scripts/qa-android.mjs --grant-overlay",
);
console.log(
	"  - Stream filtered logs     : node scripts/qa-android.mjs --logs --clear",
);
console.log("  - Build Android package    : npm run qa:android -- --build");
