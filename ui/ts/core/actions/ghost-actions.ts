/**
 * @file ghost-actions.ts
 * @brief ゴースト管理・インストール・アンインストール・着せ替え・倍率設定モジュール (UKADOC準拠)
 */
import {
	applyCharacterScaleToDom,
	getProfileState,
	setProfileSetting,
	setProfileState,
} from "../app-settings.js";
import { AppConfig } from "../config.js";
import { bindMenuData } from "../events/bind-menu.js";
import {
	confirmAppDialog,
	frontendLog,
	invoke,
	isOverlayWindow,
	isTauriAvailable,
	showAppMessageDialog,
} from "../tauri-helper.js";
import {
	type GhostInstallContext,
	installGhostFromMenuImpl,
} from "./ghost-install-action.js";

export { installGhostFromMenuImpl };

export const ghostActions = {
	showGhostInformation() {
		const app =
			this as unknown as import("../../../main.js").NanaiAndroidMascotApp;
		const ghost = app.ghostController?.currentGhost;
		const modal = app.modalManager;
		if (!ghost || !modal?.content || !modal?.overlay) {
			return;
		}

		const escapeHtml = (value: unknown) =>
			String(value ?? "不明")
				.replaceAll("&", "&amp;")
				.replaceAll("<", "&lt;")
				.replaceAll(">", "&gt;")
				.replaceAll('"', "&quot;")
				.replaceAll("'", "&#39;");
		const row = (label: string, value: unknown) =>
			`<div class="info-item"><strong>${escapeHtml(label)}:</strong> <span>${escapeHtml(value)}</span></div>`;

		modal.content.innerHTML = `
      <h2>👻 ゴースト情報</h2>
      <div class="form-section">
        ${row("名前", ghost.name)}
        ${row("バージョン", ghost.version)}
        ${row("さくら", ghost.sakura_name)}
        ${row("うにゅう", ghost.kero_name)}
        ${row("SHIORI", ghost.shiori)}
        ${row("作者", ghost.craftman)}
        ${row("作者 URL", ghost.craftman_url)}
        ${(ghost as { license?: string }).license ? row("ライセンス", (ghost as { license?: string }).license) : ""}
        ${row("インストール先", ghost.path)}
      </div>
      <div class="form-section" style="text-align: right;">
        <button id="modal-ok-btn" class="primary">OK</button>
      </div>
    `;
		modal.overlay.style.display = "flex";
		modal.showWindowIfNeeded?.();
		modal.content
			.querySelector("#modal-ok-btn")
			?.addEventListener("click", () => modal.hide());
	},

	async uninstallCurrentGhost() {
		const gc = (
			this as unknown as import("../../../main.js").NanaiAndroidMascotApp
		).ghostController;
		const name = gc.currentGhost?.name;
		if (!name) return;
		const vanishedSakuraName =
			(gc.currentGhost?.sakura_name as string | undefined) ||
			(gc.currentGhost?.sakuraName as string | undefined) ||
			name;

		const emitVanishEvent = async (
			event: string,
			refs: Array<string | number> = [],
		) => {
			if (!gc.sendShioriEvent) return;
			try {
				await Promise.race([
					gc.sendShioriEvent(event, refs),
					new Promise((resolve) => setTimeout(resolve, 2000)),
				]);
			} catch (e) {
				console.warn(`${event} event failed:`, e);
			}
		};

		await emitVanishEvent("OnVanishSelecting");
		const message = `ゴースト「${name}」をアンインストールしますか？\nゴーストのファイルはすべて削除されます（復元できません）。`;
		const confirmed = await confirmAppDialog(message, "アンインストール確認");
		if (!confirmed) {
			await emitVanishEvent("OnVanishCancel");
			return;
		}

		await emitVanishEvent("OnVanishSelected");
		if (!isTauriAvailable()) {
			return;
		}

		try {
			const removed = await invoke("uninstall_ghost", {
				ghostName: name,
				skipConfirm: true,
			});
			if (!removed) return;
			frontendLog(`🗑️ ゴーストアンインストール: ${name} (removed=${removed})`);
			await gc.scanGhosts?.();
			const next = (gc.ghosts || []).find(
				(g: { name?: string }) => g.name !== name,
			);
			const nextName = next?.name || AppConfig.paths.fallbackGhostName;
			await gc.selectGhost?.(nextName);
			await emitVanishEvent("OnVanished", [vanishedSakuraName, name]);
		} catch (err) {
			frontendLog(`🗑️ アンインストール失敗: ${err}`, "error");
			await showAppMessageDialog(
				`ゴースト「${name}」のアンインストールに失敗しました:\n${err}`,
				"アンインストールエラー",
				"error",
			);
		}
	},

	async installGhostFromMenu(
		this: import("../../../main.js").NanaiAndroidMascotApp,
	) {
		return installGhostFromMenuImpl(this as unknown as GhostInstallContext);
	},

	recordRecentGhost(ghostName: string) {
		if (!ghostName) return;
		const MAX_RECENT = 8;
		try {
			const list = JSON.parse(getProfileState("nanai_recent_ghosts") || "[]");
			const next = [ghostName, ...list.filter((g: string) => g !== ghostName)];
			setProfileState(
				"nanai_recent_ghosts",
				JSON.stringify(next.slice(0, MAX_RECENT)),
			);
		} catch (_err) {
			// ストレージ利用不可環境では無視
		}
	},

	async handleDressupToggle(payload: {
		category: string;
		part: string;
		scope?: number;
	}) {
		const app =
			this as unknown as import("../../../main.js").NanaiAndroidMascotApp & {
				syncMenuState?: () => Promise<void> | void;
			};
		const sm = app.surfaceManager;
		if (!sm || !payload?.category) return;
		const scopeId = Number.isFinite(payload.scope)
			? (payload.scope as number)
			: 0;
		const { category, part } = payload;

		const willOn =
			sm.dressupState.get(`${scopeId}__${category}__${part}`) !== true;

		let options: string[] = [];
		let siblingParts: { part: string }[] = [];
		if (sm.shellManifest) {
			const cat = bindMenuData(sm.shellManifest, scopeId).categories.find(
				(c: {
					category: string;
					options?: string[];
					parts?: { part: string }[];
				}) => c.category === category,
			);
			options = cat?.options ?? [];
			siblingParts = (cat?.parts ?? []) as { part: string }[];
		}
		if (!willOn && options.includes("mustselect")) {
			return;
		}
		if (willOn && options.includes("mustselect")) {
			for (const p of siblingParts) {
				if (p.part === part) continue;
				if (
					sm.dressupState.get(`${scopeId}__${category}__${p.part}`) === true
				) {
					await sm.bindDressup(category, p.part, "0", scopeId);
				}
			}
		}

		const result = await sm.bindDressup(
			category,
			part,
			willOn ? "1" : "0",
			scopeId,
		);
		await app.syncMenuState?.();
		return result;
	},

	switchToNextGhost() {
		const ghosts =
			(this as unknown as import("../../../main.js").NanaiAndroidMascotApp)
				.ghostController?.ghosts || [];
		if (ghosts.length <= 1) return;
		const currentName = (
			this as unknown as import("../../../main.js").NanaiAndroidMascotApp
		).ghostController?.currentGhost?.name;
		const idx = ghosts.findIndex(
			(g: { name?: string }) => g.name === currentName,
		);
		const next = ghosts[(idx + 1) % ghosts.length];
		if (next)
			(
				this as unknown as import("../../../main.js").NanaiAndroidMascotApp
			).ghostController?.selectGhost?.(next.name);
	},

	applyShellScaleAction(action: string) {
		const app =
			this as unknown as import("../../../main.js").NanaiAndroidMascotApp;
		const scalePercent = parseInt(action.replace("scale-", ""), 10) || 100;
		if (app.settings) {
			(app.settings as Record<string, unknown>).shellScale =
				String(scalePercent);
			(app as { saveSettings?: () => void }).saveSettings?.();
		}
		setProfileSetting("shellScale", String(scalePercent));
		setProfileState("nanai_shell_scale", String(scalePercent));
		applyCharacterScaleToDom(app, scalePercent);
		if (isOverlayWindow() && app.elements?.ghostDisplay) {
			const fitW = Math.round(
				Number.parseFloat(app.elements.ghostDisplay.style.width) || 180,
			);
			const fitH = Math.round(
				Number.parseFloat(app.elements.ghostDisplay.style.height) || 320,
			);
			if (fitW > 0 && fitH > 0) {
				void invoke("resize_overlay_window", {
					width: fitW,
					height: fitH,
				}).catch(() => {});
			}
		}
		if (isTauriAvailable()) {
			invoke("set_character_scale", {
				scale_percent: scalePercent,
				scalePercent,
				scale: scalePercent / 100,
			}).catch(() => {});
		}
		(app as { syncMenuGhosts?: () => void }).syncMenuGhosts?.();
		frontendLog(`🔍 シェル倍率を変更: ${scalePercent}%`);
	},

	minimizeApp() {
		(
			this as unknown as import("../../../main.js").NanaiAndroidMascotApp
		).hideMenu();
		try {
			(
				this as unknown as import("../../../main.js").NanaiAndroidMascotApp
			).ghostController.sendShioriEvent("OnWindowStateMinimize");
		} catch (_e) {}
		if (isTauriAvailable()) {
			invoke("minimize_app").catch((err) =>
				console.error("minimize_app failed:", err),
			);
		}
	},
};
