import { getProfileSetting } from "./app-settings.js";

export type ExperimentFlagState = "default" | "enabled" | "disabled";

export type ExperimentCategory =
	| "rendering"
	| "shiori"
	| "window"
	| "android"
	| "diagnostics";

export interface ExperimentFlagDefinition {
	id: string;
	title: string;
	description: string;
	category: ExperimentCategory;
	defaultEnabled: boolean;
	requiresRestart?: boolean;
	settingKey?: string;
}

export const EXPERIMENT_CATEGORY_LABELS: Record<ExperimentCategory, string> = {
	rendering: "描画・バルーン",
	shiori: "SHIORI・スクリプト",
	window: "ウィンドウ・UI",
	android: "Android",
	diagnostics: "診断・デバッグ",
};

export const EXPERIMENT_FLAGS: readonly ExperimentFlagDefinition[] = [
	{
		id: "balloon-hrule-rendering",
		title: "バルーン内罫線の連続実線描画",
		description:
			"─ / ━ / ═ の連続罫線を隙間なく実線として描画し、折り返しを防止します。",
		category: "rendering",
		defaultEnabled: true,
	},
	{
		id: "balloon-marker-native-size",
		title: "バルーン・SSTP マーカーの実寸サイズ反映",
		description:
			"marker.png / sstp_new.png などのマーカー画像を自然解像度で表示します。",
		category: "rendering",
		defaultEnabled: true,
	},
	{
		id: "wasm-layout-acceleration",
		title: "WASM レイアウト・サーフェス演算アクセラレーション",
		description:
			"nam-wasm による高速なレイアウトおよびサーフェス演算を有効にします。",
		category: "rendering",
		defaultEnabled: true,
	},
	{
		id: "alpha-hit-mask-strict",
		title: "透過クリックスルー厳密アルファ判定",
		description:
			"サーフェス・バルーン透過部のヒットテスト精度を優先して判定します。",
		category: "window",
		defaultEnabled: true,
	},
	{
		id: "drag-raf-coalescing",
		title: "ドラッグ追従 requestAnimationFrame コアレス",
		description:
			"キャラ移動時のバルーン同期と座標ポップアップ更新をフレーム単位で最適化します。",
		category: "window",
		defaultEnabled: true,
	},
	{
		id: "calendar-modifiable-window",
		title: "カレンダー Modifiable ウィンドウ拡張UI",
		description:
			"専用メニューバー・右クリックメニュー・DMYAG 削除を有効にします。",
		category: "window",
		defaultEnabled: true,
	},
	{
		id: "android-overlay-unified",
		title: "Android 統合オーバーレイウィンドウ",
		description: "複数キャラを単一オーバーレイウィンドウへ統合描画します。",
		category: "android",
		defaultEnabled: false,
		requiresRestart: true,
		settingKey: "androidOverlayUnified",
	},
	{
		id: "shiori-verbose-trace",
		title: "SHIORI 送受信詳細トレース",
		description:
			"スクリプトログおよびコンソールへ詳細な SHIORI やり取りを記録します。",
		category: "shiori",
		defaultEnabled: false,
	},
	{
		id: "beta-update-channel",
		title: "テスト版（Beta）更新チャネル",
		description: "自動更新チェック時にプレリリース版（Beta）も対象に含めます。",
		category: "diagnostics",
		defaultEnabled: false,
		settingKey: "includeBetaOnAutoupdate",
	},
];

const EXPERIMENT_FLAG_MAP = new Map<string, ExperimentFlagDefinition>(
	EXPERIMENT_FLAGS.map((flag) => [flag.id, flag]),
);

/** 実験的フラグマップを正規化する（既定値および未知キーを除外） */
export function normalizeExperimentalFlags(
	raw: unknown,
): Record<string, ExperimentFlagState> {
	const result: Record<string, ExperimentFlagState> = {};
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
		return result;
	}
	for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
		if (!EXPERIMENT_FLAG_MAP.has(key)) continue;
		if (val === "enabled" || val === "disabled") {
			result[key] = val;
		}
	}
	return result;
}

/** 指定フラグの現在状態 ("default" | "enabled" | "disabled") を取得する */
export function getExperimentFlagState(
	id: string,
	settings?: Record<string, unknown> | null,
): ExperimentFlagState {
	if (!EXPERIMENT_FLAG_MAP.has(id)) return "default";
	const fromSettings = settings?.experimentalFlags;
	const rawMap =
		fromSettings &&
		typeof fromSettings === "object" &&
		!Array.isArray(fromSettings)
			? (fromSettings as Record<string, unknown>)
			: getProfileSetting<Record<string, unknown>>("experimentalFlags");
	const val = rawMap?.[id];
	if (val === "enabled" || val === "disabled") {
		return val;
	}
	return "default";
}

/** 指定フラグが現在有効かどうかを返す */
export function isExperimentEnabled(
	id: string,
	settings?: Record<string, unknown> | null,
): boolean {
	const def = EXPERIMENT_FLAG_MAP.get(id);
	if (!def) return false;
	const state = getExperimentFlagState(id, settings);
	if (state === "enabled") return true;
	if (state === "disabled") return false;
	return def.defaultEnabled;
}

/** 検索クエリとカテゴリで実験的フラグ一覧をフィルタする */
export function filterExperimentFlags(
	query: string,
	category = "all",
): ExperimentFlagDefinition[] {
	const q = query.trim().toLowerCase();
	return EXPERIMENT_FLAGS.filter((flag) => {
		if (category !== "all" && flag.category !== category) {
			return false;
		}
		if (!q) return true;
		const catLabel = EXPERIMENT_CATEGORY_LABELS[flag.category].toLowerCase();
		return (
			flag.id.toLowerCase().includes(q) ||
			flag.title.toLowerCase().includes(q) ||
			flag.description.toLowerCase().includes(q) ||
			catLabel.includes(q)
		);
	});
}

/** 既定値から変更されているフラグ数を数える */
export function countModifiedExperiments(
	flags: Record<string, ExperimentFlagState>,
): number {
	let count = 0;
	for (const val of Object.values(flags)) {
		if (val === "enabled" || val === "disabled") {
			count++;
		}
	}
	return count;
}
