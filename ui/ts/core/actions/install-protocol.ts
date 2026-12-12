import type {
	InstallFailureReason,
	InstallIdentifier,
} from "../wasm/pkg/nam_wasm.js";
import { wasmBridge } from "../wasm-bridge.js";

export type { InstallFailureReason, InstallIdentifier };

/**
 * @file install-protocol.ts
 * @brief UKADOC (SSP仕様) 準拠 インストールイベント・引数生成およびエラーハンドリングモジュール
 */

/**
 * UKADOC仕様: インストールの識別子 (Install Identifiers)
 * 定義一覧: ghost, shell, balloon, plugin, headline, package, supplement, calendar.skin, calendar.plugin, profile, taromime
 */
export const INSTALL_IDENTIFIERS = Object.freeze([
	"ghost",
	"shell",
	"balloon",
	"plugin",
	"headline",
	"rss",
	"supplement",
	"ghost with balloon",
	"shell with balloon",
	"package",
	"language",
	"calendar skin",
	"calendar plugin",
	"calendar.skin",
	"calendar.plugin",
	"profile",
	"taromime",
	"ghost_or_shell",
	"unknown",
]);

/**
 * UKADOC仕様: インストールの失敗理由 (Install Reasons of Failure)
 * 定義一覧: unsupported, extraction, unlha32, unlha32 error, invalid type, password, artificial, write error, invalid path, format error
 */
export const INSTALL_FAILURE_REASONS = Object.freeze([
	"unsupported",
	"extraction",
	"unlha32",
	"unlha32 error",
	"invalid type",
	"password",
	"artificial",
	"write error",
	"invalid path",
	"format error",
]);

/**
 * インストール対象種別の正規化 (UKADOC「インストールの識別子」準拠)
 * @param {string} type
 * @returns {string}
 */
export function normalizeInstallType(
	type: InstallIdentifier | string | null | undefined,
): string {
	if (!type || typeof type !== "string") return "unknown";
	const lower = type.trim().toLowerCase();
	if (INSTALL_IDENTIFIERS.includes(lower)) {
		return lower;
	}
	return lower || "unknown";
}

/**
 * インストール失敗理由の正規化 (UKADOC「インストールの失敗理由」準拠)
 * @param {string} reason
 * @returns {string}
 */
export function normalizeInstallFailureReason(
	reason: InstallFailureReason | string | null | undefined,
): string {
	if (!reason || typeof reason !== "string") return "unsupported";
	const lower = reason.trim().toLowerCase();
	if (INSTALL_FAILURE_REASONS.includes(lower)) {
		return lower;
	}
	return "unsupported";
}

/**
 * OnInstallBegin SHIORI 引数生成
 * [Ref0] -> ["install"] または 指定識別子
 * @param {string} [identifier="install"]
 * @returns {[string]}
 */
export function buildInstallBeginArgs(
	identifier: string = "install",
): [string] {
	return [String(identifier)];
}

/**
 * OnInstallComplete SHIORI 引数生成
 * [Ref0=種別, Ref1=名前, Ref2=追加情報(任意)]
 * @param {string} installType - "ghost", "shell", "balloon" など
 * @param {string} name - インストールされたリソース名
 * @param {string} [extra=""] - 追加引数 (例: shell/balloonインストール先のパスやバージョン)
 * @returns {[string, string, string]}
 */
export function buildInstallCompleteArgs(
	installType: string,
	name: string,
	extra: string = "",
): [string, string, string] {
	return [normalizeInstallType(installType), String(name ?? ""), String(extra)];
}

/**
 * OnInstallCompleteEx SHIORI 引数生成 (UKADOC拡張)
 * [Ref0=種別, Ref1=名前, Ref2=インストール先パス/情報, Ref3=実行スクリプト]
 * @param {string} installType
 * @param {string} name
 * @param {string} [pathOrExtra=""]
 * @param {string} [onInstallScript=""]
 * @returns {[string, string, string, string]}
 */
export function buildInstallCompleteExArgs(
	installType: string,
	name: string,
	pathOrExtra: string = "",
	onInstallScript: string = "",
): [string, string, string, string] {
	return [
		normalizeInstallType(installType),
		String(name ?? ""),
		String(pathOrExtra ?? ""),
		String(onInstallScript ?? ""),
	];
}

/**
 * OnInstallCompleteAll SHIORI 引数生成 (複数リソース一括展開完了時)
 * [Ref0=インストール件数, Ref1=インストール結果一覧 (種別\1名前)]
 * @param {Array<{ type: string, name: string }>} installedList
 * @returns {[string, string]}
 */
export function buildInstallCompleteAllArgs(
	installedList: Array<{ type: string; name: string }> = [],
): [string, string] {
	const validList = Array.isArray(installedList)
		? installedList.filter((item) => item && typeof item === "object")
		: [];
	const count = String(validList.length);
	const sep = String.fromCharCode(1); // Byte1
	const listStr = validList
		.map((item) => `${normalizeInstallType(item.type)}${sep}${item.name ?? ""}`)
		.join("\n");
	return [count, listStr];
}

/**
 * OnInstallRefuse SHIORI 引数生成 (accept不一致や拒否条件合致時)
 * [Ref0=理由, Ref1=対象リソース/名前]
 * @param {string} reason - "accept failed" | "invalid name" | "unsupported"
 * @param {string} [target=""]
 * @returns {[string, string]}
 */
export function buildInstallRefuseArgs(
	reason: string = "refused",
	target: string = "",
): [string, string] {
	const safeReason =
		typeof reason === "string" && reason.trim().length > 0
			? reason.trim()
			: "refused";
	return [safeReason, String(target ?? "")];
}

/**
 * OnInstallReroute SHIORI 引数生成 (別ゴーストへの転送指定時)
 * [Ref0=転送先ゴースト名, Ref1=種別, Ref2=名前]
 * @param {string} targetGhost
 * @param {string} installType
 * @param {string} name
 * @returns {[string, string, string]}
 */
export function buildInstallRerouteArgs(
	targetGhost: string,
	installType: string,
	name: string,
): [string, string, string] {
	return [
		String(targetGhost ?? ""),
		normalizeInstallType(installType),
		String(name ?? ""),
	];
}

/**
 * 例外オブジェクトやエラー文字列から UKADOC 準拠の「インストールの失敗理由」を抽出 (純TSフォールバック)
 */
export function parseInstallErrorReasonFallback(err: unknown): string {
	const msg = String((err as { message?: unknown })?.message ?? err ?? "");
	const lower = msg.toLowerCase();
	if (lower.includes("password") || lower.includes("パスワード")) {
		return "password";
	}
	if (lower.includes("invalid type") || lower.includes("install.txt")) {
		return "invalid type";
	}
	if (lower.includes("unsupported") || lower.includes("サポートされていない")) {
		return "unsupported";
	}
	if (
		lower.includes("artificial") ||
		lower.includes("cancel") ||
		lower.includes("abort") ||
		lower.includes("キャンセル")
	) {
		return "artificial";
	}
	if (
		lower.includes("zip-slip") ||
		lower.includes("illegal path") ||
		lower.includes("traversal") ||
		lower.includes("absolute path")
	) {
		return "invalid path";
	}
	if (lower.includes("corrupt") || lower.includes("crc")) {
		return "unlha32 error";
	}
	if (
		lower.includes("permission") ||
		lower.includes("access denied") ||
		lower.includes("write") ||
		lower.includes("書き込み")
	) {
		return "write error";
	}
	if (
		lower.includes("format") ||
		lower.includes("invalid") ||
		lower.includes("形式")
	) {
		return "format error";
	}
	if (lower.includes("unlha32") || lower.includes("lha")) {
		return "unlha32";
	}
	return "extraction";
}

/**
 * 例外オブジェクトやエラー文字列から UKADOC 準拠の「インストールの失敗理由」を抽出
 * @param {unknown} err
 * @returns {string} - "unsupported" | "extraction" | "unlha32 error" | "artificial" | "write error" | "invalid path" | "format error"
 */
export function parseErrorReason(err: unknown): string {
	const msg = String((err as { message?: unknown })?.message ?? err ?? "");

	if (wasmBridge.isReady()) {
		try {
			return wasmBridge.parseInstallErrorReason(msg);
		} catch {
			// fallback
		}
	}

	return parseInstallErrorReasonFallback(msg);
}

export const parseInstallErrorReason = parseErrorReason;

/**
 * OnInstallFailure SHIORI 引数生成
 * [Ref0=失敗理由]
 * @param {unknown} errorOrReason
 * @returns {[string]}
 */
export function buildInstallFailureArgs(errorOrReason: unknown): [string] {
	const reason = parseErrorReason(errorOrReason);
	return [reason];
}

/**
 * 複数リソース同時展開（同時インストール）の判定およびメタデータ抽出
 * @param {Array<{ type: string, name: string }>} resources
 * @returns {boolean}
 */
export function isMultiResourceInstall(
	resources: Array<{ type: string; name: string }> = [],
): boolean {
	if (!Array.isArray(resources)) return false;
	const validItems = resources.filter(
		(r) => r && typeof r === "object" && typeof r.type === "string",
	);
	return validItems.length > 1;
}

/**
 * 同時インストール時のSHIORI引数構築 (OnInstallCompleteAll 連携)
 * @param {Array<{ type: string, name: string }>} resources
 * @returns {{ count: string, listText: string, isMulti: boolean }}
 */
export function buildInstallMultiArgs(
	resources: Array<{ type: string; name: string }> = [],
): { count: string; listText: string; isMulti: boolean } {
	const safeList = Array.isArray(resources)
		? resources.filter((r) => r && typeof r === "object")
		: [];
	const [count, listText] = buildInstallCompleteAllArgs(safeList);
	return {
		count,
		listText,
		isMulti: isMultiResourceInstall(safeList),
	};
}
