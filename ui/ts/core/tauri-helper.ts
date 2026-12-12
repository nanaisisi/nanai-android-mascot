/**
 * Tauri API Helper
 * `@tauri-apps/api` の公式バインディングを使用しつつ、
 * Web/ブラウザ単体プレビュー時やフォールバック環境でも動作するようにラップします。
 */
import {
	convertFileSrc as tauriConvertFileSrc,
	invoke as tauriInvoke,
} from "@tauri-apps/api/core";
import {
	emit as tauriEmit,
	listen as tauriListen,
} from "@tauri-apps/api/event";
import { getCurrentWindow, PhysicalPosition } from "@tauri-apps/api/window";

interface AndroidOverlayIpcBridge {
	invoke?: (reqId: string, cmd: string, argsJson: string) => void;
	emitEvent?: (eventName: string, payloadJson: string) => void;
	moveWindowBy?: (dx: number, dy: number) => void;
	startDragging?: () => void;
	getWindowPosition?: () => string;
}

const overlayPending = new Map<
	string,
	{ resolve: (v: unknown) => void; reject: (err: unknown) => void }
>();
const overlayEventListeners = new Map<string, Set<(event: unknown) => void>>();
const overlayBufferedEvents = new Map<
	string,
	Array<{ event: string; payload: unknown }>
>();
const MAX_BUFFERED_OVERLAY_EVENTS = 20;
const overlayInstanceId = Math.random().toString(36).slice(2, 10);
let overlayReqSeq = 0;

const gOverlay = globalThis as unknown as {
	__NANAI_OVERLAY_IPC__?: AndroidOverlayIpcBridge;
	__NANAI_OVERLAY_IPC_RESOLVE__?: (
		reqId: string,
		ok: boolean,
		payloadJson: string,
	) => void;
	__NANAI_OVERLAY_EVENT_DISPATCH__?: (
		eventName: string,
		payloadJson: string,
	) => void;
	__NANAI_PENDING_OVERLAY_EVENTS__?: Array<{
		event: string;
		payload: string;
	}>;
};

gOverlay.__NANAI_OVERLAY_EVENT_DISPATCH__ = (
	eventName: string,
	payloadJson: string,
) => {
	let payload: unknown = payloadJson;
	try {
		payload = JSON.parse(payloadJson);
	} catch (_err) {}
	const eventObj = { event: eventName, payload };
	const listeners = overlayEventListeners.get(eventName);
	if (!listeners || listeners.size === 0) {
		const queue = overlayBufferedEvents.get(eventName) ?? [];
		queue.push(eventObj);
		if (queue.length > MAX_BUFFERED_OVERLAY_EVENTS) {
			queue.shift();
		}
		overlayBufferedEvents.set(eventName, queue);
		return;
	}
	for (const handler of Array.from(listeners)) {
		try {
			handler(eventObj);
		} catch (err) {
			console.warn(`Overlay event handler error (${eventName}):`, err);
		}
	}
};

if (Array.isArray(gOverlay.__NANAI_PENDING_OVERLAY_EVENTS__)) {
	const pending = gOverlay.__NANAI_PENDING_OVERLAY_EVENTS__.splice(0);
	for (const item of pending) {
		if (item && typeof item.event === "string") {
			gOverlay.__NANAI_OVERLAY_EVENT_DISPATCH__(
				item.event,
				typeof item.payload === "string"
					? item.payload
					: JSON.stringify(item.payload ?? null),
			);
		}
	}
}

gOverlay.__NANAI_OVERLAY_IPC_RESOLVE__ = (
	reqId: string,
	ok: boolean,
	payloadJson: string,
) => {
	const entry = overlayPending.get(reqId);
	if (!entry) return;
	overlayPending.delete(reqId);
	try {
		const parsed = JSON.parse(payloadJson);
		if (ok) {
			entry.resolve(parsed);
		} else {
			entry.reject(
				new Error(typeof parsed === "string" ? parsed : payloadJson),
			);
		}
	} catch (err) {
		if (ok) entry.resolve(payloadJson);
		else entry.reject(err);
	}
};

export function isOverlayWindow(): boolean {
	if (typeof location === "undefined") return false;
	return new URLSearchParams(location.search).get("overlay") === "1";
}

export function isOverlayIpcAvailable(): boolean {
	return Boolean(gOverlay.__NANAI_OVERLAY_IPC__?.invoke);
}

/**
 * Tauri環境で動作しているかどうかを判定
 */
export function isTauriAvailable(): boolean {
	if (isOverlayIpcAvailable()) return true;
	const g = globalThis as unknown as Record<string, unknown>;
	const win =
		typeof window !== "undefined"
			? window
			: (g.window as Window & { location?: Location; navigator?: Navigator });
	const loc = win?.location;
	const nav = win?.navigator;

	return (
		!!g.__TAURI__ ||
		!!g.__TAURI_INTERNALS__ ||
		!!g.__TAURI_IPC__ ||
		!!g.__TAURI_POST_MESSAGE__ ||
		typeof g.ipc === "function" ||
		typeof (g as { rpc?: unknown }).rpc === "function" ||
		!!(nav?.userAgent && /Tauri/i.test(nav.userAgent)) ||
		!!(
			loc &&
			(loc.protocol?.startsWith("tauri") ||
				loc.hostname === "tauri.localhost" ||
				loc.hostname === "tauri.app")
		)
	);
}

let cachedTauriOsPlatform: string | null = null;
let cachedOsInfo: AppOsInfo | null = null;

/**
 * キャッシュ済みの OS 情報（tauri-plugin-os 取得結果）を同期的に返す
 */
export function getCachedOsInfo(): AppOsInfo | null {
	return cachedOsInfo;
}

/**
 * 静的コンパイル時確定: Windows / デスクトップ環境かどうかを判定
 */
export function isWindowsDesktop(): boolean {
	if (typeof __IS_WINDOWS__ !== "undefined") {
		return __IS_WINDOWS__;
	}
	if (cachedTauriOsPlatform !== null) {
		return cachedTauriOsPlatform === "windows";
	}
	if (typeof navigator !== "undefined" && navigator.userAgent) {
		return /Windows|Win32|Win64|x86_64|WOW64/i.test(navigator.userAgent);
	}
	return typeof process !== "undefined" && process.platform === "win32";
}

/**
 * 静的コンパイル時確定: Android / モバイル環境かどうかを判定
 */
export function isAndroidMobile(): boolean {
	if (typeof __IS_ANDROID__ !== "undefined") {
		return __IS_ANDROID__;
	}
	if (cachedTauriOsPlatform !== null) {
		return cachedTauriOsPlatform === "android";
	}
	if (isWindowsDesktop()) return false;
	if (typeof navigator === "undefined" || !navigator.userAgent) return false;
	return /Android/i.test(navigator.userAgent);
}

export interface AppOsInfo {
	platform: string;
	osType: string;
	version: string;
	arch: string;
	locale: string | null;
}

/**
 * OS 情報（tauri-plugin-os 優先、非 Tauri 環境では navigator/process フォールバック）を取得する
 */
export async function getOsInfo(): Promise<AppOsInfo> {
	if (isTauriAvailable()) {
		try {
			const osPlugin = await import("@tauri-apps/plugin-os");
			const [osPlatform, osType, osVersion, osArch, osLocale] =
				await Promise.all([
					Promise.resolve(osPlugin.platform()),
					Promise.resolve(osPlugin.type()),
					Promise.resolve(osPlugin.version()),
					Promise.resolve(osPlugin.arch()),
					osPlugin.locale().catch(() => null),
				]);
			cachedTauriOsPlatform = osPlatform;
			cachedOsInfo = {
				platform: osPlatform,
				osType,
				version: osVersion,
				arch: osArch,
				locale: osLocale,
			};
			return cachedOsInfo;
		} catch (_err) {}
	}
	const fallbackPlatform = isAndroidMobile()
		? "android"
		: isWindowsDesktop()
			? "windows"
			: typeof process !== "undefined"
				? process.platform
				: "web";
	return {
		platform: fallbackPlatform,
		osType: fallbackPlatform,
		version: "",
		arch: typeof process !== "undefined" ? process.arch : "",
		locale:
			typeof navigator !== "undefined" && navigator.language
				? navigator.language
				: null,
	};
}

export interface AppVersionInfo {
	appVersion: string;
	tauriVersion: string | null;
}

export const FALLBACK_APP_VERSION = "0.2.2";

/**
 * アプリバージョン・Tauri バージョンを取得する（非 Tauri 環境ではフォールバック）
 */
export async function getAppVersionInfo(): Promise<AppVersionInfo> {
	if (isTauriAvailable()) {
		try {
			const [appVersion, tauriVersion] = await Promise.all([
				invoke<string>("plugin:app|version").catch(() => FALLBACK_APP_VERSION),
				invoke<string>("plugin:app|tauri_version").catch(() => null),
			]);
			return {
				appVersion:
					typeof appVersion === "string" && appVersion
						? appVersion
						: FALLBACK_APP_VERSION,
				tauriVersion:
					typeof tauriVersion === "string" && tauriVersion
						? tauriVersion
						: null,
			};
		} catch (_err) {}
	}
	return {
		appVersion: FALLBACK_APP_VERSION,
		tauriVersion: null,
	};
}

if (isTauriAvailable()) {
	void getOsInfo().catch(() => {});
}

export function getOverlayWindowOrigin(): { x: number; y: number } {
	if (gOverlay.__NANAI_OVERLAY_IPC__?.getWindowPosition) {
		try {
			const parsed = JSON.parse(
				gOverlay.__NANAI_OVERLAY_IPC__.getWindowPosition(),
			) as { x?: number; y?: number };
			if (typeof parsed.x === "number" && typeof parsed.y === "number") {
				return { x: parsed.x, y: parsed.y };
			}
		} catch (_err) {}
	}
	return {
		x: (globalThis as { screenX?: number }).screenX ?? 0,
		y: (globalThis as { screenY?: number }).screenY ?? 0,
	};
}

/**
 * Windows ネイティブ透過マルチウィンドウ、または Android 独立オーバーレイマルチウィンドウ環境かどうかを判定
 */
export function isNativeMultiWindow(): boolean {
	return !isAndroidMobile() || isOverlayWindow();
}

/**
 * Android / Web ブラウザ仮想 Single Page UI 環境かどうかを判定
 */
export function isSinglePageUi(): boolean {
	return !isTauriAvailable() || isAndroidMobile();
}

/**
 * IPC キュー統計管理（最大キュー数・同時保留数・警告検知）
 */
export const ipcQueueStats = {
	pendingCount: 0,
	peakPendingCount: 0,
	totalCalls: 0,
	reset() {
		this.pendingCount = 0;
		this.peakPendingCount = 0;
		this.totalCalls = 0;
	},
};

/**
 * Tauri IPCコマンドの呼び出しラッパー
 */
export async function invoke<T = unknown>(
	cmd: string,
	args: Record<string, unknown> = {},
): Promise<T> {
	if (!isTauriAvailable()) {
		const { getHostBridge } = await import("./wasm/host-bridge.js");
		return await getHostBridge().invokeCommand<T>(cmd, args);
	}

	ipcQueueStats.totalCalls++;
	ipcQueueStats.pendingCount++;
	if (ipcQueueStats.pendingCount > ipcQueueStats.peakPendingCount) {
		ipcQueueStats.peakPendingCount = ipcQueueStats.pendingCount;
		console.log(
			`📊 [IPC Queue] 最大キュー数更新: ${ipcQueueStats.peakPendingCount} (直近実行: ${cmd}, 累積呼出: ${ipcQueueStats.totalCalls})`,
		);
	}

	if (ipcQueueStats.pendingCount === 100) {
		console.warn(
			`⚠️ [IPC Queue Alert] キュー軽度滞留 (100件到達): 直近実行=${cmd}, 最大記録=${ipcQueueStats.peakPendingCount}`,
		);
	} else if (ipcQueueStats.pendingCount === 1000) {
		console.warn(
			`🚨 [IPC Queue Warning] キュー重度滞留 (1000件到達): 直近実行=${cmd}, 最大記録=${ipcQueueStats.peakPendingCount}`,
		);
	} else if (ipcQueueStats.pendingCount === 5000) {
		console.error(
			`🔥 [IPC Queue CRITICAL] キュー危険域 (5000件到達 - Win32上限10,000件の50%): 直近実行=${cmd}, 最大記録=${ipcQueueStats.peakPendingCount}`,
		);
	}

	try {
		if (isOverlayIpcAvailable() && gOverlay.__NANAI_OVERLAY_IPC__?.invoke) {
			const reqId = `ov_${overlayInstanceId}_${++overlayReqSeq}`;
			return await new Promise<T>((resolve, reject) => {
				overlayPending.set(reqId, {
					resolve: resolve as (v: unknown) => void,
					reject,
				});
				try {
					gOverlay.__NANAI_OVERLAY_IPC__?.invoke?.(
						reqId,
						cmd,
						JSON.stringify(args ?? {}),
					);
				} catch (err) {
					overlayPending.delete(reqId);
					reject(err);
				}
			});
		}
		return await tauriInvoke(cmd, args);
	} finally {
		ipcQueueStats.pendingCount--;
	}
}

/**
 * ローカルファイルパスをアセットURLに変換
 */
export function convertFileSrc(
	filePath: string | null | undefined,
	protocol: string = "asset",
): string {
	if (!filePath) return "";
	if (isTauriAvailable() && typeof tauriConvertFileSrc === "function") {
		try {
			return tauriConvertFileSrc(filePath, protocol);
		} catch (_e) {}
	}
	if (
		filePath.startsWith("http://") ||
		filePath.startsWith("https://") ||
		filePath.startsWith("asset://") ||
		filePath.startsWith("./") ||
		filePath.startsWith("/")
	) {
		return filePath;
	}
	const normalized = filePath.replace(/\\/g, "/");
	return `asset://localhost/${encodeURI(normalized)}`;
}

/**
 * イベントリスナー登録
 */
export async function listen(
	event: string,
	handler: (event: unknown) => void,
): Promise<() => void> {
	if (!isTauriAvailable()) return () => {};
	if (isOverlayIpcAvailable()) {
		let set = overlayEventListeners.get(event);
		if (!set) {
			set = new Set();
			overlayEventListeners.set(event, set);
		}
		set.add(handler);
		const buffered = overlayBufferedEvents.get(event);
		if (buffered && buffered.length > 0) {
			overlayBufferedEvents.delete(event);
			queueMicrotask(() => {
				for (const ev of buffered) {
					if (!set?.has(handler)) break;
					try {
						handler(ev);
					} catch (err) {
						console.warn(`Overlay buffered event error (${event}):`, err);
					}
				}
			});
		}
		return () => {
			set?.delete(handler);
		};
	}
	return await tauriListen(event, handler);
}

/**
 * イベント発火
 */
export async function emit(event: string, payload?: unknown): Promise<void> {
	if (!isTauriAvailable()) return;
	if (isOverlayIpcAvailable()) {
		gOverlay.__NANAI_OVERLAY_IPC__?.emitEvent?.(
			event,
			JSON.stringify(payload ?? null),
		);
		return;
	}
	await tauriEmit(event, payload);
}

/**
 * 現在のウィンドウのドラッグ移動を開始
 */
export async function startDraggingWindow(): Promise<void> {
	if (!isTauriAvailable()) return;
	if (isOverlayIpcAvailable()) {
		try {
			gOverlay.__NANAI_OVERLAY_IPC__?.startDragging?.();
		} catch (err) {
			console.warn("startDraggingWindow (overlay) failed:", err);
		}
		return;
	}
	try {
		getCurrentWindow()
			.startDragging()
			.catch((err) => {
				console.warn("startDraggingWindow failed:", err);
			});
	} catch (err) {
		console.warn("startDraggingWindow failed:", err);
	}
}

/**
 * 現在のウィンドウを指定量だけ移動する。
 */
export async function moveCurrentWindowBy(
	x: number,
	y: number,
	origin: { x: number; y: number },
): Promise<void> {
	if (!isTauriAvailable()) return;
	if (isOverlayIpcAvailable() && gOverlay.__NANAI_OVERLAY_IPC__?.moveWindowBy) {
		const cur = getOverlayWindowOrigin();
		const dx = Math.round(origin.x + x - cur.x);
		const dy = Math.round(origin.y + y - cur.y);
		if (dx !== 0 || dy !== 0) {
			gOverlay.__NANAI_OVERLAY_IPC__.moveWindowBy(dx, dy);
		}
		return;
	}
	try {
		await getCurrentWindow().setPosition(
			new PhysicalPosition(Math.round(origin.x + x), Math.round(origin.y + y)),
		);
	} catch (err) {
		console.warn("moveCurrentWindowBy failed:", err);
	}
}

export async function getCurrentWindowPosition(): Promise<{
	x: number;
	y: number;
} | null> {
	if (!isTauriAvailable()) return null;
	if (isOverlayIpcAvailable()) {
		return getOverlayWindowOrigin();
	}
	try {
		const position = await getCurrentWindow().outerPosition();
		return { x: position.x, y: position.y };
	} catch (err) {
		console.warn("getCurrentWindowPosition failed:", err);
		return null;
	}
}

/**
 * フロントエンド側のログをRustターミナル（stdout/stderr）に転送する
 */
export function frontendLog(message: string, level = "info") {
	console.log(`[Frontend Log] ${message}`);
	if (isTauriAvailable()) {
		void invoke("log_from_frontend", { message, level }).catch(() => {});
	}
}

/**
 * ネイティブ確認ダイアログ（tauri-plugin-dialog）を表示する。
 * 非 Tauri 環境やプラグイン失敗時は globalThis.confirm へフォールバックする。
 */
export async function confirmAppDialog(
	message: string,
	title = "確認",
): Promise<boolean> {
	if (isTauriAvailable()) {
		try {
			const { confirm } = await import("@tauri-apps/plugin-dialog");
			return await confirm(message, { title, kind: "warning" });
		} catch (err) {
			console.warn("confirmAppDialog plugin fallback:", err);
		}
	}
	if (typeof globalThis.confirm === "function") {
		return globalThis.confirm(message);
	}
	return true;
}

/**
 * ネイティブメッセージダイアログ（tauri-plugin-dialog）を表示する。
 * 非 Tauri 環境やプラグイン失敗時は globalThis.alert へフォールバックする。
 */
export async function showAppMessageDialog(
	message: string,
	title = "通知",
	kind: "info" | "warning" | "error" = "info",
): Promise<void> {
	if (isTauriAvailable()) {
		try {
			const { message: showMsg } = await import("@tauri-apps/plugin-dialog");
			await showMsg(message, { title, kind });
			return;
		} catch (err) {
			console.warn("showAppMessageDialog plugin fallback:", err);
		}
	}
	if (typeof globalThis.alert === "function") {
		globalThis.alert(message);
	}
}

/**
 * 外部 URL（https/http/mailto 等）を OS 標準ブラウザ / アプリで開く（tauri-plugin-opener 優先）
 */
export async function openExternalUrl(url: string): Promise<boolean> {
	if (!url) return false;
	if (isTauriAvailable()) {
		try {
			const { openUrl } = await import("@tauri-apps/plugin-opener");
			await openUrl(url);
			return true;
		} catch (err) {
			console.warn("openExternalUrl plugin fallback:", err);
		}
	}
	if (
		typeof globalThis !== "undefined" &&
		typeof globalThis.open === "function"
	) {
		globalThis.open(url, "_blank", "noopener,noreferrer");
		return true;
	}
	return false;
}

/**
 * OS 通知（tauri-plugin-notification）を送信する。
 * 権限未付与時は確認・リクエストを行い、失敗時や Web 環境ではフォールバックする。
 */
export async function sendAppNotification(
	title: string,
	body?: string,
): Promise<boolean> {
	if (!isTauriAvailable()) return false;
	try {
		const { isPermissionGranted, requestPermission, sendNotification } =
			await import("@tauri-apps/plugin-notification");
		let granted = await isPermissionGranted();
		if (!granted) {
			const permission = await requestPermission();
			granted = permission === "granted";
		}
		if (!granted) return false;
		sendNotification(body ? { title, body } : { title });
		return true;
	} catch (err) {
		console.warn("sendAppNotification failed:", err);
		return false;
	}
}

/**
 * クリップボードへテキストをコピーする（tauri-plugin-clipboard-manager 優先、Web API フォールバック）
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
	if (isTauriAvailable()) {
		try {
			const { writeText } = await import(
				"@tauri-apps/plugin-clipboard-manager"
			);
			await writeText(text);
			return true;
		} catch (_err) {}
	}
	if (navigator?.clipboard?.writeText) {
		try {
			await navigator.clipboard.writeText(text);
			return true;
		} catch (_err) {}
	}
	return false;
}

/**
 * ローカルファイル/フォルダパスを OS 標準アプリで開く（tauri-plugin-opener 優先）
 */
export async function openLocalPath(path: string): Promise<boolean> {
	if (!path || !isTauriAvailable()) return false;
	const isAbsolute =
		/^[A-Za-z]:[\\/]/.test(path) ||
		path.startsWith("/") ||
		path.startsWith("\\\\");
	if (isAbsolute) {
		try {
			const { openPath } = await import("@tauri-apps/plugin-opener");
			await openPath(path);
			return true;
		} catch (err) {
			console.warn("openLocalPath plugin fallback:", err);
		}
	}
	try {
		await invoke("open_path", { path });
		return true;
	} catch (err) {
		console.warn("openLocalPath invoke fallback failed:", err);
		return false;
	}
}

/**
 * アプリ内部キャッシュ用ストア（tauri-plugin-store: ui-cache.json）から値を取得する。
 * 非 Tauri 環境や失敗時は localStorage へフォールバックする。
 */
export async function getAppCacheValue<T = unknown>(
	key: string,
): Promise<T | null> {
	if (!key) return null;
	if (isTauriAvailable()) {
		try {
			const { load } = await import("@tauri-apps/plugin-store");
			const store = await load("ui-cache.json", {
				autoSave: true,
				defaults: {},
			});
			const val = await store.get<T>(key);
			return val ?? null;
		} catch (_err) {}
	}
	try {
		if (typeof localStorage !== "undefined") {
			const raw = localStorage.getItem(`nanai_cache_${key}`);
			return raw ? (JSON.parse(raw) as T) : null;
		}
	} catch (_err) {}
	return null;
}

/**
 * アプリ内部キャッシュ用ストア（tauri-plugin-store: ui-cache.json）へ値を保存する。
 * 非 Tauri 環境や失敗時は localStorage へフォールバックする。
 */
export async function setAppCacheValue(
	key: string,
	value: unknown,
): Promise<void> {
	if (!key) return;
	if (isTauriAvailable()) {
		try {
			const { load } = await import("@tauri-apps/plugin-store");
			const store = await load("ui-cache.json", {
				autoSave: true,
				defaults: {},
			});
			await store.set(key, value);
			await store.save();
			return;
		} catch (_err) {}
	}
	try {
		if (typeof localStorage !== "undefined") {
			localStorage.setItem(`nanai_cache_${key}`, JSON.stringify(value));
		}
	} catch (_err) {}
}

/**
 * アプリを再起動する（tauri-plugin-process の relaunch を優先し、restart_app コマンドへフォールバック）
 */
export async function restartApplication(): Promise<void> {
	if (!isTauriAvailable()) return;
	try {
		const { relaunch } = await import("@tauri-apps/plugin-process");
		await relaunch();
		return;
	} catch (_err) {}
	await invoke("restart_app").catch((err) => {
		console.warn("restartApplication failed:", err);
	});
}

/**
 * ファイル保存ダイアログ（tauri-plugin-dialog）とファイル書き込み（tauri-plugin-fs）でテキストを保存する。
 * 非 Tauri 環境ではブラウザ Blob ダウンロードへフォールバックする。
 */
export async function saveTextFileWithDialog(
	defaultFileName: string,
	content: string,
): Promise<boolean> {
	if (isTauriAvailable()) {
		try {
			const { save } = await import("@tauri-apps/plugin-dialog");
			const targetPath = await save({
				defaultPath: defaultFileName,
				filters: [{ name: "Text", extensions: ["txt", "log", "json"] }],
			});
			if (!targetPath) return false;
			const { writeTextFile } = await import("@tauri-apps/plugin-fs");
			await writeTextFile(targetPath, content);
			return true;
		} catch (err) {
			console.warn("saveTextFileWithDialog plugin fallback:", err);
		}
	}
	if (
		typeof document !== "undefined" &&
		typeof Blob !== "undefined" &&
		typeof URL !== "undefined" &&
		typeof URL.createObjectURL === "function"
	) {
		const blob = new Blob([content], { type: "text/plain" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = defaultFileName;
		a.click();
		URL.revokeObjectURL(url);
		return true;
	}
	return false;
}

if (
	isTauriAvailable() &&
	!isOverlayIpcAvailable() &&
	(globalThis as { __TAURI__?: unknown }).__TAURI__
) {
	void import("@tauri-apps/plugin-log")
		.then(({ attachConsole }) => attachConsole())
		.catch(() => {});
}

export function extractShioriScriptText(res: unknown): string {
	if (typeof res === "string") {
		return res.trim();
	}
	if (!res || typeof res !== "object") {
		return "";
	}
	const obj = res as {
		status?: number;
		value?: unknown;
		script?: unknown;
		headers?: { value?: unknown };
	};
	if (obj.status === 204) {
		return "";
	}
	const raw =
		typeof obj.value === "string"
			? obj.value
			: typeof obj.headers?.value === "string"
				? obj.headers.value
				: typeof obj.script === "string"
					? obj.script
					: "";
	return raw.trim();
}

(globalThis as unknown as Record<string, unknown>).__NANAI_IPC_QUEUE_STATS__ =
	ipcQueueStats;
