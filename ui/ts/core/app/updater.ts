import {
	invoke,
	isTauriAvailable,
	listen,
	restartApplication,
	sendAppNotification,
} from "../tauri-helper.js";

export interface AppUpdateInfo {
	available: boolean;
	current_version: string;
	version?: string | null;
	body?: string | null;
	date?: string | null;
}

export interface AppUpdateProgressEvent {
	stage: "started" | "downloading" | "installing" | "finished" | string;
	downloaded: number;
	content_length?: number | null;
}

export interface UpdaterModalTarget {
	content: HTMLElement | null;
	overlay: HTMLElement | null;
	showWindowIfNeeded?: () => void;
	hide?: () => void;
	showNotification?: (
		title: string,
		message: string,
		isError?: boolean,
	) => void;
}

export interface CheckAppUpdateOptions {
	silent?: boolean;
	modalManager?: UpdaterModalTarget | null;
}

let isUpdateCheckRunning = false;

function escapeHtml(text: string): string {
	return text
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;");
}

function formatBytes(bytes: number): string {
	if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
	const units = ["B", "KB", "MB", "GB"];
	const idx = Math.min(
		units.length - 1,
		Math.floor(Math.log(bytes) / Math.log(1024)),
	);
	const val = bytes / 1024 ** idx;
	return `${val.toFixed(idx === 0 ? 0 : 2)} ${units[idx]}`;
}

function openModalHtml(
	modalManager: UpdaterModalTarget,
	html: string,
): boolean {
	if (!modalManager.content || !modalManager.overlay) return false;
	modalManager.content.innerHTML = html;
	modalManager.overlay.style.display = "flex";
	modalManager.showWindowIfNeeded?.();
	return true;
}

function showCheckingDialog(modalManager: UpdaterModalTarget) {
	openModalHtml(
		modalManager,
		`
		<h2>🔄 アップデート確認</h2>
		<div class="form-section">
			<p>最新バージョンの確認中です...</p>
		</div>
	`,
	);
}

function showUpdateAvailableDialog(
	modalManager: UpdaterModalTarget,
	info: AppUpdateInfo,
) {
	const nextVersion = escapeHtml(info.version || "最新バージョン");
	const currentVersion = escapeHtml(info.current_version);
	const releaseNotes = info.body
		? escapeHtml(info.body).replaceAll("\n", "<br>")
		: "リリースノートはありません。";
	const dateLine = info.date
		? `<div style="font-size: 11px; color: #666; margin-bottom: 6px;">公開日時: ${escapeHtml(info.date)}</div>`
		: "";

	const rendered = openModalHtml(
		modalManager,
		`
		<h2>⬆️ 新しいアップデートが利用可能です</h2>
		<div class="form-section">
			<div style="margin-bottom: 6px;">
				現在のバージョン: <strong>v${currentVersion}</strong> → 新バージョン: <strong>v${nextVersion}</strong>
			</div>
			${dateLine}
			<div style="font-size: 12px; font-weight: bold; margin-bottom: 4px;">変更内容:</div>
			<div id="app-updater-notes" style="max-height: 180px; overflow-y: auto; padding: 8px; border: 1px solid #ccc; border-radius: 4px; background: #f8f9fa; font-size: 12px; line-height: 1.5; color: #222;">
				${releaseNotes}
			</div>
		</div>
		<div id="app-updater-progress-area" style="display: none; margin: 10px 0;">
			<div id="app-updater-status-text" style="font-size: 12px; margin-bottom: 4px;">準備中...</div>
			<div style="width: 100%; height: 10px; background: #e0e0e0; border-radius: 5px; overflow: hidden;">
				<div id="app-updater-progress-bar" style="width: 0%; height: 100%; background: #0078d7; transition: width 0.15s ease;"></div>
			</div>
		</div>
		<div id="app-updater-actions" class="form-section" style="text-align: right; display: flex; justify-content: flex-end; gap: 8px;">
			<button type="button" id="app-updater-later-btn">後で</button>
			<button type="button" id="app-updater-install-btn" class="primary">ダウンロードして更新</button>
		</div>
	`,
	);
	if (!rendered) return;

	const installBtn = document.getElementById(
		"app-updater-install-btn",
	) as HTMLButtonElement | null;
	const laterBtn = document.getElementById(
		"app-updater-later-btn",
	) as HTMLButtonElement | null;
	const progressArea = document.getElementById("app-updater-progress-area");
	const statusText = document.getElementById("app-updater-status-text");
	const progressBar = document.getElementById("app-updater-progress-bar");
	const actionsArea = document.getElementById("app-updater-actions");

	laterBtn?.addEventListener("click", () => {
		modalManager.hide?.();
	});

	installBtn?.addEventListener("click", async () => {
		if (installBtn) installBtn.disabled = true;
		if (laterBtn) laterBtn.disabled = true;
		if (progressArea) progressArea.style.display = "block";
		if (statusText) {
			statusText.style.color = "";
			statusText.textContent = "ダウンロードを開始しています...";
		}

		let unlisten: (() => void) | null = null;
		try {
			unlisten = await listen("app-updater-progress", (event) => {
				const payload = (event as { payload?: AppUpdateProgressEvent })
					?.payload;
				if (!payload) return;
				if (payload.stage === "started") {
					if (statusText)
						statusText.textContent = "ダウンロードを開始しています...";
				} else if (payload.stage === "downloading") {
					const total = payload.content_length ?? 0;
					if (total > 0) {
						const pct = Math.min(
							100,
							Math.round((payload.downloaded / total) * 100),
						);
						if (progressBar) progressBar.style.width = `${pct}%`;
						if (statusText) {
							statusText.textContent = `ダウンロード中... ${formatBytes(payload.downloaded)} / ${formatBytes(total)} (${pct}%)`;
						}
					} else if (statusText) {
						statusText.textContent = `ダウンロード中... ${formatBytes(payload.downloaded)}`;
					}
				} else if (payload.stage === "installing") {
					if (progressBar) progressBar.style.width = "100%";
					if (statusText)
						statusText.textContent = "アップデートを適用しています...";
				}
			});

			const installed = await invoke<boolean>(
				"download_and_install_app_update",
			);
			unlisten?.();
			unlisten = null;

			if (!installed) {
				if (statusText)
					statusText.textContent = "更新パッケージが見つかりませんでした。";
				if (laterBtn) {
					laterBtn.disabled = false;
					laterBtn.textContent = "閉じる";
				}
				return;
			}

			if (progressBar) progressBar.style.width = "100%";
			if (statusText) {
				statusText.textContent =
					"アップデートの適用が完了しました。再起動して変更を反映しますか？";
			}
			if (actionsArea) {
				actionsArea.innerHTML = `
					<button type="button" id="app-updater-later-btn">後で再起動</button>
					<button type="button" id="app-updater-restart-btn" class="primary">今すぐ再起動</button>
				`;
				document
					.getElementById("app-updater-later-btn")
					?.addEventListener("click", () => modalManager.hide?.());
				document
					.getElementById("app-updater-restart-btn")
					?.addEventListener("click", () => {
						void restartApplication();
					});
			}
		} catch (error) {
			unlisten?.();
			const msg = error instanceof Error ? error.message : String(error);
			if (statusText) {
				statusText.textContent = `更新に失敗しました: ${msg}`;
				statusText.style.color = "#d32f2f";
			}
			if (installBtn) installBtn.disabled = false;
			if (laterBtn) {
				laterBtn.disabled = false;
				laterBtn.textContent = "閉じる";
			}
		}
	});
}

/**
 * アプリ本体の更新を確認し、必要であれば更新ダイアログを表示する
 */
export async function checkAppUpdate(
	options: CheckAppUpdateOptions = {},
): Promise<AppUpdateInfo | null> {
	const { silent = false, modalManager = null } = options;

	if (!isTauriAvailable()) {
		if (!silent) {
			modalManager?.showNotification?.(
				"アップデート確認",
				"デスクトップアプリ実行時のみ更新を確認できます。",
			);
		}
		return null;
	}

	if (isUpdateCheckRunning) return null;
	isUpdateCheckRunning = true;

	try {
		if (!silent && modalManager) {
			showCheckingDialog(modalManager);
		}

		const info = await invoke<AppUpdateInfo>("check_app_update");
		if (info.available) {
			if (modalManager && !silent) {
				showUpdateAvailableDialog(modalManager, info);
			} else {
				const nextVer = info.version ? `v${info.version}` : "最新版";
				void sendAppNotification(
					"NAM アップデート",
					`新しいバージョン ${nextVer} が利用可能です。`,
				);
				if (modalManager) {
					showUpdateAvailableDialog(modalManager, info);
				}
			}
		} else if (!silent) {
			modalManager?.showNotification?.(
				"アップデート確認",
				`お使いの NAM (v${escapeHtml(info.current_version)}) は最新です。`,
			);
		}
		return info;
	} catch (error) {
		const msg = error instanceof Error ? error.message : String(error);
		if (silent) {
			console.warn("起動時アップデート確認をスキップ/失敗:", msg);
		} else {
			modalManager?.showNotification?.(
				"アップデート確認エラー",
				escapeHtml(msg),
				true,
			);
		}
		return null;
	} finally {
		isUpdateCheckRunning = false;
	}
}
