import assert from "node:assert/strict";
import { test } from "vitest";

globalThis.window = globalThis as unknown as Window & typeof globalThis;

import {
	confirmAppDialog,
	convertFileSrc,
	copyTextToClipboard,
	emit,
	getAppCacheValue,
	getCurrentWindowPosition,
	getOsInfo,
	invoke,
	ipcQueueStats,
	isAndroidMobile,
	isTauriAvailable,
	isWindowsDesktop,
	listen,
	moveCurrentWindowBy,
	openExternalUrl,
	openLocalPath,
	restartApplication,
	saveTextFileWithDialog,
	sendAppNotification,
	setAppCacheValue,
	showAppMessageDialog,
	startDraggingWindow,
} from "../../../ui/ts/core/tauri-helper.js";

test("convertFileSrc covers empty path, Tauri available, protocol startsWith branches, and fallback normalization", async () => {
	// 1. Empty path
	assert.equal(convertFileSrc(""), "");
	assert.equal(convertFileSrc(null), "");

	// 2. Tauri available
	globalThis.__TAURI_INTERNALS__ = {
		metadata: { currentWindow: { label: "main" } },
		convertFileSrc: (p: unknown, proto: unknown) => `${proto}://custom/${p}`,
	};
	assert.equal(
		convertFileSrc("image.png", "asset"),
		"asset://custom/image.png",
	);
	delete globalThis.__TAURI_INTERNALS__;

	// 3. Tauri unavailable, startsWith matching
	assert.equal(
		convertFileSrc("http://example.com/img.png"),
		"http://example.com/img.png",
	);
	assert.equal(
		convertFileSrc("https://example.com/img.png"),
		"https://example.com/img.png",
	);
	assert.equal(
		convertFileSrc("asset://localhost/img.png"),
		"asset://localhost/img.png",
	);
	assert.equal(convertFileSrc("./img.png"), "./img.png");
	assert.equal(convertFileSrc("/img.png"), "/img.png");

	// 4. Fallback normalization (Windows path or relative file)
	const res = convertFileSrc("C:\\folder\\image.png");
	assert.ok(res.startsWith("asset://localhost/"));

	// 5. listen and emit when Tauri unavailable
	const dummyUnlisten = await listen("test-event", () => {});
	assert.equal(typeof dummyUnlisten, "function");
	dummyUnlisten();
	await emit("test-event", {});

	// 6. startDraggingWindow when Tauri unavailable
	await startDraggingWindow();

	// 6b. isWindowsDesktop and isAndroidMobile helpers
	assert.equal(typeof isWindowsDesktop(), "boolean");
	assert.equal(typeof isAndroidMobile(), "boolean");

	// 6c. isTauriAvailable detects __TAURI_POST_MESSAGE__ and __TAURI_IPC__
	(globalThis as unknown as Record<string, unknown>).__TAURI_POST_MESSAGE__ =
		() => {};
	assert.equal(isTauriAvailable(), true);
	delete (globalThis as unknown as Record<string, unknown>)
		.__TAURI_POST_MESSAGE__;

	// 7. startDraggingWindow when Tauri available (success and catch error)
	let dragCalled = false;
	globalThis.__TAURI_INTERNALS__ = {
		metadata: { currentWindow: { label: "main" } },
		invoke: async (cmd: string) => {
			if (cmd === "plugin:window|start_dragging") {
				dragCalled = true;
			}
		},
		transformCallback: (cb: unknown) => cb,
	};
	assert.equal(isTauriAvailable(), true);
	await startDraggingWindow();
	assert.equal(dragCalled, true);

	// Error catch branch in startDraggingWindow
	globalThis.__TAURI_INTERNALS__ = {
		metadata: { currentWindow: { label: "main" } },
		invoke: async () => {
			throw new Error("drag error");
		},
		transformCallback: (cb: unknown) => cb,
	};
	await startDraggingWindow();

	delete globalThis.__TAURI_INTERNALS__;
	assert.ok(true);
});

test("invoke, listen, emit, moveCurrentWindowBy, getCurrentWindowPosition, and ipcQueueStats coverage", async () => {
	// Verify __NANAI_IPC_QUEUE_STATS__ attachment
	assert.equal(
		(globalThis as unknown as Record<string, unknown>)
			.__NANAI_IPC_QUEUE_STATS__,
		ipcQueueStats,
	);

	// 1. invoke when Tauri unavailable (throws error)
	delete globalThis.__TAURI_INTERNALS__;
	await assert.rejects(async () => {
		await invoke("test_cmd");
	}, /WasmHostBridge|Tauri is not available/);

	// 2. moveCurrentWindowBy & getCurrentWindowPosition when Tauri unavailable
	await moveCurrentWindowBy(10, 10, { x: 0, y: 0 });
	assert.equal(await getCurrentWindowPosition(), null);

	// 3. Tauri available tests
	let invokedCmd = "";
	let _invokedArgs = null;
	const tauriGlobal = globalThis as unknown as {
		__TAURI_INTERNALS__?: {
			metadata: { currentWindow: { label: string } };
			invoke: (cmd: string, args: unknown) => Promise<unknown>;
			transformCallback: (cb: unknown) => unknown;
			plugins: unknown;
		};
	};
	const mockInternals = {
		metadata: { currentWindow: { label: "main" } },
		invoke: async (cmd: string, args: unknown) => {
			invokedCmd = cmd;
			_invokedArgs = args;
			if (cmd === "plugin:window|outer_position") {
				return { x: 150, y: 250 };
			}
			if (cmd === "plugin:event|listen") {
				return 100;
			}
			return "cmd_ok";
		},
		transformCallback: (cb: unknown) => cb,
		plugins: {
			event: {
				listeners: {},
				listen: async () => 1,
				emit: async () => {},
				unregisterListener: () => {},
			},
		},
	};
	tauriGlobal.__TAURI_INTERNALS__ = mockInternals;

	// Successful invoke
	ipcQueueStats.reset();
	const invokeRes = await invoke("test_cmd", { a: 1 });
	assert.equal(invokeRes, "cmd_ok");
	assert.equal(ipcQueueStats.totalCalls, 1);

	// Invoke when pendingCount <= peakPendingCount
	ipcQueueStats.peakPendingCount = 10;
	ipcQueueStats.pendingCount = 1;
	await invoke("normal_cmd");

	// Queue alerts at 100, 1000, 5000
	ipcQueueStats.pendingCount = 99;
	await invoke("alert_100");
	assert.equal(ipcQueueStats.peakPendingCount, 100);

	ipcQueueStats.pendingCount = 999;
	await invoke("alert_1000");
	assert.equal(ipcQueueStats.peakPendingCount, 1000);

	ipcQueueStats.pendingCount = 4999;
	await invoke("alert_5000");
	assert.equal(ipcQueueStats.peakPendingCount, 5000);

	ipcQueueStats.reset();

	// listen and emit when Tauri available
	const unlistenFn = await listen("custom-event", () => {});
	assert.equal(typeof unlistenFn, "function");
	await emit("custom-event", { data: 123 });

	// moveCurrentWindowBy when Tauri available
	await moveCurrentWindowBy(20, 30, { x: 100, y: 200 });
	assert.equal(invokedCmd, "plugin:window|set_position");

	// getCurrentWindowPosition when Tauri available
	const pos = await getCurrentWindowPosition();
	assert.equal(pos?.x, 150);
	assert.equal(pos?.y, 250);

	// Error catch branches for moveCurrentWindowBy and getCurrentWindowPosition
	mockInternals.invoke = async () => {
		throw new Error("window error");
	};
	await moveCurrentWindowBy(10, 10, { x: 0, y: 0 });
	assert.equal(await getCurrentWindowPosition(), null);

	delete tauriGlobal.__TAURI_INTERNALS__;
	assert.ok(true);
});

test("plugin wrapper helpers fallback safely in non-Tauri environments", async () => {
	const origConfirm = globalThis.confirm;
	const origAlert = globalThis.alert;
	const origOpen = globalThis.open;
	const origClipboard = Object.getOwnPropertyDescriptor(
		globalThis,
		"navigator",
	);

	try {
		delete (globalThis as unknown as Record<string, unknown>)
			.__TAURI_INTERNALS__;
		delete (globalThis as unknown as Record<string, unknown>).__TAURI__;

		globalThis.confirm = () => false;
		assert.equal(await confirmAppDialog("確認?"), false);
		globalThis.confirm = () => true;
		assert.equal(await confirmAppDialog("確認?"), true);

		let alerted = "";
		globalThis.alert = (msg?: unknown) => {
			alerted = String(msg ?? "");
		};
		await showAppMessageDialog("通知メッセージ");
		assert.equal(alerted, "通知メッセージ");

		let openedUrl = "";
		globalThis.open = ((url?: string | URL) => {
			openedUrl = String(url ?? "");
			return null;
		}) as typeof globalThis.open;
		assert.equal(await openExternalUrl(""), false);
		assert.equal(await openLocalPath(""), false);
		assert.equal(await openLocalPath("readme.txt"), false);
		assert.equal(await openExternalUrl("https://example.com"), true);
		assert.equal(openedUrl, "https://example.com");

		let copied = "";
		Object.defineProperty(globalThis, "navigator", {
			configurable: true,
			value: {
				clipboard: {
					writeText: async (t: string) => {
						copied = t;
					},
				},
			},
		});
		assert.equal(await copyTextToClipboard("hello"), true);
		assert.equal(copied, "hello");

		assert.equal(await sendAppNotification("title", "body"), false);
		const osInfo = await getOsInfo();
		assert.equal(typeof osInfo.platform, "string");
		assert.ok(osInfo.platform.length > 0);
		await setAppCacheValue("test_cache_key", { ok: true });
		assert.equal(await getAppCacheValue(""), null);
		await restartApplication();
		assert.equal(await saveTextFileWithDialog("debug.txt", "log"), false);
	} finally {
		globalThis.confirm = origConfirm;
		globalThis.alert = origAlert;
		globalThis.open = origOpen;
		if (origClipboard) {
			Object.defineProperty(globalThis, "navigator", origClipboard);
		}
	}
});
