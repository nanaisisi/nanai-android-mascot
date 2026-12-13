#!/usr/bin/env node
/**
 * Live smoke QA against a running Nanai Android Mascot desktop instance
 * via its local MCP TCP server (mcp.port).
 *
 * Usage:
 *   node scripts/qa-live.mjs
 *   node scripts/qa-live.mjs --smoke-speak
 *   node scripts/qa-live.mjs --event OnAITalk
 *   node scripts/qa-live.mjs --reset
 *   node scripts/qa-live.mjs --optional   # Exit 0 with notice if app is not running
 */

import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const APP_IDENTIFIER = "com.nanai-android-mascot.mascot";
const argv = process.argv.slice(2);

if (argv.includes("--help") || argv.includes("-h")) {
	console.log(`Usage: node scripts/qa-live.mjs [options]

Options:
  --smoke-speak       Play a short test SakuraScript on the active ghost
  --speak <script>    Play a custom SakuraScript string
  --event <eventId>   Send a SHIORI/3.0 GET event (e.g. OnAITalk)
  --reset             Reset character & balloon positions and re-verify bounds
  --optional          Exit 0 if the desktop app is not running
  --help, -h          Show this help message
`);
	process.exit(0);
}

const isOptional = argv.includes("--optional");
const doReset = argv.includes("--reset");
const doSmokeSpeak = argv.includes("--smoke-speak");

function getArgValue(flag) {
	const idx = argv.indexOf(flag);
	if (idx >= 0 && idx + 1 < argv.length) {
		return argv[idx + 1];
	}
	return null;
}

const customSpeak = getArgValue("--speak");
const shioriEvent = getArgValue("--event");

function resolvePortFileCandidates() {
	const cands = [];
	if (process.env.NAM_MCP_PORT_FILE?.trim()) {
		cands.push(process.env.NAM_MCP_PORT_FILE.trim());
	}
	if (process.platform === "win32" && process.env.LOCALAPPDATA) {
		cands.push(path.join(process.env.LOCALAPPDATA, APP_IDENTIFIER, "mcp.port"));
	} else if (process.platform === "darwin") {
		cands.push(
			path.join(
				os.homedir(),
				"Library",
				"Application Support",
				APP_IDENTIFIER,
				"mcp.port",
			),
		);
	} else {
		const xdg =
			process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local", "share");
		cands.push(path.join(xdg, APP_IDENTIFIER, "mcp.port"));
	}
	return cands;
}

function resolveMcpPort() {
	if (process.env.NAM_MCP_PORT?.trim()) {
		const parsed = Number.parseInt(process.env.NAM_MCP_PORT.trim(), 10);
		if (Number.isInteger(parsed) && parsed > 0) return parsed;
		throw new Error(`Invalid NAM_MCP_PORT: ${process.env.NAM_MCP_PORT}`);
	}
	for (const candidate of resolvePortFileCandidates()) {
		if (fs.existsSync(candidate)) {
			const raw = fs.readFileSync(candidate, "utf8").trim();
			const parsed = Number.parseInt(raw, 10);
			if (Number.isInteger(parsed) && parsed > 0) return parsed;
		}
	}
	return null;
}

function createMcpClient(port) {
	return new Promise((resolve, reject) => {
		const socket = net.createConnection({ host: "127.0.0.1", port }, () => {
			let buffer = "";
			let nextId = 1;
			const pending = new Map();

			socket.on("data", (chunk) => {
				buffer += chunk.toString("utf8");
				for (;;) {
					const nl = buffer.indexOf("\n");
					if (nl < 0) break;
					const line = buffer.slice(0, nl).trim();
					buffer = buffer.slice(nl + 1);
					if (!line) continue;
					try {
						const msg = JSON.parse(line);
						if (msg.id !== undefined && pending.has(msg.id)) {
							const { res, rej } = pending.get(msg.id);
							pending.delete(msg.id);
							if (msg.error) {
								rej(new Error(msg.error.message || JSON.stringify(msg.error)));
							} else {
								res(msg.result);
							}
						}
					} catch (e) {
						console.error("Invalid JSON from MCP server:", e);
					}
				}
			});

			socket.on("error", (err) => {
				for (const { rej } of pending.values()) rej(err);
				pending.clear();
			});

			resolve({
				request(method, params = {}) {
					const id = nextId++;
					return new Promise((res, rej) => {
						pending.set(id, { res, rej });
						const payload = JSON.stringify({
							jsonrpc: "2.0",
							id,
							method,
							params,
						});
						socket.write(`${payload}\n`);
					});
				},
				async callTool(name, args = {}) {
					const result = await this.request("tools/call", {
						name,
						arguments: args,
					});
					const text = result?.content?.[0]?.text ?? "";
					if (result?.isError) {
						throw new Error(`Tool ${name} failed: ${text}`);
					}
					return text;
				},
				close() {
					socket.end();
				},
			});
		});
		socket.on("error", reject);
	});
}

function assertBalloonBounds(diagnostics) {
	const failures = [];
	const windows = diagnostics?.windows ?? {};
	for (const [label, info] of Object.entries(windows)) {
		const isBalloon = label.includes("balloon");
		const pos = info.position
			? `(${info.position.x}, ${info.position.y})`
			: "n/a";
		const size = info.size ? `${info.size.width}x${info.size.height}` : "n/a";
		console.log(
			`  - ${label}: visible=${info.visible} pos=${pos} size=${size} scale=${info.scaleFactor} withinWorkAreaY=${info.withinWorkAreaY}`,
		);
		if (isBalloon && info.visible && info.withinWorkAreaY === false) {
			failures.push(
				`${label} is outside monitor workArea Y bounds (pos=${pos}, size=${size}, workArea=${JSON.stringify(info.workArea)})`,
			);
		}
	}
	return failures;
}

async function main() {
	const port = resolveMcpPort();
	if (!port) {
		const msg =
			"Desktop app MCP port not found. Start the app (`npm run tauri dev`) before running `npm run qa:live`.";
		if (isOptional) {
			console.log(`ℹ️ [qa:live] ${msg}`);
			process.exit(0);
		}
		console.error(`❌ [qa:live] ${msg}`);
		process.exit(1);
	}

	console.log(`🔌 Connecting to local MCP server on 127.0.0.1:${port}...`);
	let client;
	try {
		client = await createMcpClient(port);
	} catch (err) {
		const msg = `Could not connect to MCP server on 127.0.0.1:${port} (${err.message}).`;
		if (isOptional) {
			console.log(`ℹ️ [qa:live] ${msg}`);
			process.exit(0);
		}
		console.error(`❌ [qa:live] ${msg}`);
		process.exit(1);
	}

	try {
		await client.request("initialize", {});
		const toolsRes = await client.request("tools/list", {});
		const toolNames = (toolsRes?.tools ?? []).map((t) => t.name);
		console.log(
			`✅ MCP connected (${toolNames.length} tools: ${toolNames.join(", ")})`,
		);

		const statusRaw = await client.callTool("get_ghost_status");
		const status = JSON.parse(statusRaw);
		console.log(
			`👻 Ghost: ${status.currentGhostName ?? "(none)"} | shioriLoaded=${status.shioriLoaded}`,
		);

		console.log("🪟 Window diagnostics:");
		const diagRaw = await client.callTool("get_window_diagnostics");
		const diag = JSON.parse(diagRaw);
		const boundFailures = assertBalloonBounds(diag);

		if (doReset) {
			console.log("🔄 Resetting character & balloon positions...");
			const resetMsg = await client.callTool("reset_positions", {
				target: "all",
			});
			console.log(`  ${resetMsg}`);
			const afterRaw = await client.callTool("get_window_diagnostics");
			const afterDiag = JSON.parse(afterRaw);
			boundFailures.push(...assertBalloonBounds(afterDiag));
		}

		const scriptToPlay =
			customSpeak ??
			(doSmokeSpeak ? "\\0\\s[0]Live QA テスト発話です。\\e" : null);
		if (scriptToPlay) {
			console.log(`💬 Playing SakuraScript: ${scriptToPlay}`);
			const speakMsg = await client.callTool("speak", { script: scriptToPlay });
			console.log(`  ${speakMsg}`);
		}

		if (shioriEvent) {
			console.log(`📡 Sending SHIORI event: ${shioriEvent}`);
			const evRaw = await client.callTool("send_shiori_event", {
				id: shioriEvent,
				play_script: true,
			});
			const ev = JSON.parse(evRaw);
			console.log(
				`  statusCode=${ev.statusCode ?? "n/a"} valueLen=${ev.value?.length ?? 0}`,
			);
		}

		if (boundFailures.length > 0) {
			console.error("\n❌ Live QA failed invariant checks:");
			for (const f of boundFailures) console.error(`  - ${f}`);
			process.exitCode = 1;
		} else {
			console.log("\n✅ Live smoke QA passed.");
		}
	} finally {
		client.close();
	}
}

main().catch((err) => {
	console.error(`❌ [qa:live] Unexpected error: ${err.message}`);
	process.exit(1);
});
