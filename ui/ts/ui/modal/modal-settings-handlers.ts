import { checkAppUpdate } from "../../core/app/updater.js";
import { removeProfileState } from "../../core/app-settings.js";
import {
	clearScriptLogs,
	getScriptLogCategory,
	getScriptLogs,
	type ScriptLogCategory,
	type ScriptLogKind,
	subscribeScriptLogs,
} from "../../core/diagnostics/script-log.js";
import {
	countModifiedExperiments,
	EXPERIMENT_CATEGORY_LABELS,
	EXPERIMENT_FLAGS,
	type ExperimentFlagState,
	filterExperimentFlags,
	normalizeExperimentalFlags,
} from "../../core/experiments.js";
import {
	confirmAppDialog,
	copyTextToClipboard,
	getAppVersionInfo,
	getOsInfo,
	invoke,
	isAndroidMobile,
	isTauriAvailable,
	restartApplication,
	saveTextFileWithDialog,
} from "../../core/tauri-helper.js";
import {
	getSurfaceDisplayName,
	getVisibleSurfaceTableGroups,
	isPartsSurfaceName,
	isSurfaceAllowedByTable,
	type RawShellManifest,
} from "../../surface/shell-manifest.js";
import type {
	AppModalTarget,
	ModalManagerHost,
} from "../templates/modal-types.js";
import { setupPluginExplorerListeners } from "./modal-plugin-explorer.js";
import { setupSspFolderHandlers } from "./modal-settings-folder.js";
import {
	escapeHtml,
	renderComplianceReportHtml,
	runAllUiComplianceProbes,
	wireManualCheckProgress,
} from "./spec-compliance-runner.js";

/**
 * 設定・プラグイン・デバッグ用のモーダルハンドラ
 */
export class ModalSettingsHandlers {
	manager: ModalManagerHost;
	app: AppModalTarget | null;

	constructor(manager: ModalManagerHost) {
		this.manager = manager;
		this.app = manager.app;
	}

	setupSettingsListeners() {
		// タブ切り替えリスナー
		const tabBtns = document.querySelectorAll(".ssp-tab-btn, .nam-tab-btn");
		const tabContents = document.querySelectorAll(
			".ssp-tab-content, .nam-tab-content",
		);
		tabBtns.forEach((btn) => {
			btn.addEventListener("click", (e) => {
				tabBtns.forEach((b) => {
					b.classList.remove("active");
				});
				tabContents.forEach((c) => {
					(c as HTMLElement).style.display = "none";
				});
				const targetBtn = e.currentTarget as HTMLElement;
				targetBtn.classList.add("active");
				const tabId = targetBtn.getAttribute("data-tab");
				const activeContent =
					document.getElementById(`ssp-tab-${tabId}`) ||
					document.getElementById(`nam-tab-${tabId}`);
				if (activeContent) {
					activeContent.style.display = "block";
				} else {
					const defaultContent =
						document.getElementById("ssp-tab-general") ||
						document.getElementById("nam-tab-general");
					if (defaultContent) defaultContent.style.display = "block";
				}
			});
		});

		// デバッグモード判定: 基本非表示、debug時はデフォルトオン (inline-block)
		const devTabBtn =
			document.getElementById("ssp-tab-btn-dev") ||
			document.getElementById("nam-tab-btn-dev");
		const s = (this.app?.settings as Record<string, unknown>) || {};
		const isDevMode =
			Boolean(s.developerModeEnabled) ||
			Boolean(s.devModeEnabled) ||
			s.debugLevel === "debug" ||
			isTauriAvailable();

		if (devTabBtn?.style) {
			devTabBtn.style.display = isDevMode ? "inline-block" : "none";
		}

		const settingsVersionEl = document.getElementById("settings-app-version");
		if (settingsVersionEl) {
			void getAppVersionInfo().then((info) => {
				settingsVersionEl.textContent = `v${info.appVersion}`;
			});
		}

		// フォームエレメント取得ヘルパー
		const getCheck = (id: string) =>
			document.getElementById(id) as HTMLInputElement | null;
		const getRadio = (name: string) =>
			typeof document.querySelector === "function"
				? (document.querySelector(
						`input[name="${name}"]:checked`,
					) as HTMLInputElement | null)
				: null;
		const setRadio = (name: string, val: string) => {
			if (typeof document.querySelector === "function") {
				const radio = document.querySelector(
					`input[name="${name}"][value="${val}"]`,
				) as HTMLInputElement | null;
				if (radio) radio.checked = true;
			}
		};
		const getText = (id: string) =>
			document.getElementById(id) as HTMLInputElement | null;

		const autoUpdateCheck = getCheck("auto-update-check");
		const fileAssociation = getCheck("file-association");
		const alwaysShowUninstall = getCheck("always-show-uninstall");
		const alwaysShowTrayIcon = getCheck("always-show-tray-icon");
		const showReadmeOnInstall = getCheck("show-readme-on-install");
		const registerHotkeys = getCheck("register-hotkeys");
		const showStatusWindow = getCheck("show-transparent-status-window");
		const virusCheckEnabled = getCheck("virus-check-enabled");
		const autostartEnabled = getCheck("autostart-enabled");
		const autostartRow = document.getElementById("autostart-enabled-row");
		let initialAutostartEnabled: boolean | null = null;
		if (
			autostartEnabled &&
			autostartRow &&
			isTauriAvailable() &&
			!isAndroidMobile()
		) {
			autostartRow.style.display = "inline-flex";
			autostartRow.style.alignItems = "center";
			autostartRow.style.gap = "4px";
			void (async () => {
				try {
					const { isEnabled } = await import("@tauri-apps/plugin-autostart");
					const enabled = await isEnabled();
					initialAutostartEnabled = enabled;
					autostartEnabled.checked = enabled;
				} catch (err) {
					console.warn("自動起動設定の取得に失敗:", err);
				}
			})();
		}
		// 統合オーバーレイ設定・バックグラウンド音声チェックボックス (テンプレートに無ければ動的挿入)
		if (
			!document.getElementById("android-overlay-unified") &&
			typeof document.createElement === "function"
		) {
			const devLabel = document
				.getElementById("developer-mode-enabled")
				?.closest("label");
			if (devLabel?.parentElement) {
				const label = document.createElement("label");
				label.innerHTML =
					'<input type="checkbox" id="android-overlay-unified" /> Androidオーバーレイで全キャラを単一ウインドウに統合表示する';
				devLabel.parentElement.insertBefore(label, devLabel);
			}
		}
		if (
			!document.getElementById("android-allow-background-audio") &&
			typeof document.createElement === "function"
		) {
			const devLabel = document
				.getElementById("developer-mode-enabled")
				?.closest("label");
			if (devLabel?.parentElement) {
				const bgAudioLabel = document.createElement("label");
				bgAudioLabel.innerHTML =
					'<input type="checkbox" id="android-allow-background-audio" checked /> Androidバックグラウンド/オーバーレイ中の音声再生を許可';
				devLabel.parentElement.insertBefore(bgAudioLabel, devLabel);
			}
		}
		const androidOverlayUnified = getCheck("android-overlay-unified");
		const allowBackgroundAudio = getCheck("android-allow-background-audio");
		const developerModeEnabled = getCheck("developer-mode-enabled");
		const userName = getText("user-name");
		const userNickname = getText("user-nickname");
		const userBirthday = getText("user-birthday");

		// 喋り/バルーンタブエレメント参照 (SSP準拠)
		const balloonTypeSpeedInput = getText("balloon-type-speed");
		const balloonTypeSpeedLabel = document.getElementById(
			"balloon-type-speed-label",
		);
		const balloonTimeoutSecInput = getText("balloon-timeout-sec");
		const choiceTimeoutSecInput = getText("choice-timeout-sec");
		const fastForwardEnabled = getCheck("fast-forward-enabled");
		const fastForwardKeySelect = document.getElementById(
			"fast-forward-key",
		) as HTMLSelectElement | null;
		const updateBalloonSpeedLabel = (val: string | number) => {
			if (!balloonTypeSpeedLabel) return;
			const ms = Number.parseInt(String(val), 10);
			balloonTypeSpeedLabel.textContent =
				Number.isFinite(ms) && ms <= 0
					? "0 ms (最速)"
					: `${Number.isFinite(ms) ? ms : 40} ms/文字`;
		};
		balloonTypeSpeedInput?.addEventListener("input", () => {
			updateBalloonSpeedLabel(balloonTypeSpeedInput.value);
		});
		if (fastForwardEnabled && fastForwardKeySelect) {
			fastForwardEnabled.addEventListener("change", () => {
				fastForwardKeySelect.disabled = !fastForwardEnabled.checked;
			});
		}

		// 開発/その他タブエレメント参照 (SSP本物互換)
		const changeFmoName = getCheck("change-fmo-name");
		const fmoNameInput = getText("fmo-name-input");
		const dropMakeNar = getCheck("drop-make-nar");
		const keepOldUpdateFiles = getCheck("keep-old-update-files");
		const ignoreReadonlyFiles = getCheck("ignore-readonly-files");
		const hideMissingSurface = getCheck("hide-missing-surface");
		const fakeMateriaMutex = getCheck("fake-materia-mutex");
		const suppressVanish = getCheck("suppress-vanish");
		const unlockMultipleInstance = getCheck("unlock-multiple-instance");
		const useVcsForUpdate = getCheck("use-vcs-for-update");
		const notifyWarningError = getCheck("notify-warning-error");
		const useExceptionHandler = getCheck("use-exception-handler");
		const includeBetaOnAutoupdate = getCheck("include-beta-on-autoupdate");
		const makeUpdates2Dau = getCheck("make-updates2-dau");
		const makeUpdatesTxt = getCheck("make-updates-txt");
		const alwaysUtf8Charset = getCheck("always-utf8-charset");
		const cacheHashCalculation = getCheck("cache-hash-calculation");
		const narCustomDirPath = getText("nar-custom-dir-path");

		// Experiments / Flags タブ状態・描画
		let draftExperimentalFlags: Record<string, ExperimentFlagState> =
			normalizeExperimentalFlags(s.experimentalFlags);
		const expSearchInput = document.getElementById(
			"experiments-search-input",
		) as HTMLInputElement | null;
		const expCategorySelect = document.getElementById(
			"experiments-category-filter",
		) as HTMLSelectElement | null;
		const expResetAllBtn = document.getElementById(
			"experiments-reset-all-btn",
		) as HTMLButtonElement | null;
		const expCountBadge = document.getElementById("experiments-count-badge");
		const expFlagsList = document.getElementById("experiments-flags-list");

		const updateExperimentsCountBadge = (shownCount: number) => {
			if (!expCountBadge) return;
			const modifiedCount = countModifiedExperiments(draftExperimentalFlags);
			expCountBadge.textContent = `${shownCount} / ${EXPERIMENT_FLAGS.length} 件表示（変更: ${modifiedCount} 件）`;
		};

		const renderExperimentsList = () => {
			if (!expFlagsList || typeof document.createElement !== "function") {
				return;
			}
			const query = expSearchInput?.value ?? "";
			const category = expCategorySelect?.value || "all";
			const filtered = filterExperimentFlags(query, category);
			updateExperimentsCountBadge(filtered.length);
			expFlagsList.replaceChildren();

			if (filtered.length === 0) {
				const emptyEl = document.createElement("div");
				emptyEl.className = "experiments-empty";
				emptyEl.textContent = "条件に一致する実験的フラグはありません";
				expFlagsList.appendChild(emptyEl);
				return;
			}

			for (const flag of filtered) {
				const currentState: ExperimentFlagState =
					draftExperimentalFlags[flag.id] ?? "default";
				const isModified = currentState !== "default";

				const row = document.createElement("div");
				row.className = `experiment-flag-item${isModified ? " is-modified" : ""}`;

				const info = document.createElement("div");
				info.className = "experiment-flag-info";

				const header = document.createElement("div");
				header.className = "experiment-flag-header";

				const titleEl = document.createElement("span");
				titleEl.className = "experiment-flag-title";
				titleEl.textContent = flag.title;
				header.appendChild(titleEl);

				const idEl = document.createElement("code");
				idEl.className = "experiment-flag-id";
				idEl.textContent = `#${flag.id}`;
				header.appendChild(idEl);

				const catBadge = document.createElement("span");
				catBadge.className = "experiment-flag-badge";
				catBadge.textContent = EXPERIMENT_CATEGORY_LABELS[flag.category];
				header.appendChild(catBadge);

				if (flag.requiresRestart) {
					const restartBadge = document.createElement("span");
					restartBadge.className = "experiment-flag-badge is-warn";
					restartBadge.textContent = "要再起動";
					header.appendChild(restartBadge);
				}

				const modBadge = document.createElement("span");
				modBadge.className = "experiment-flag-badge is-modified";
				modBadge.textContent = "変更済";
				modBadge.hidden = !isModified;
				header.appendChild(modBadge);

				const descEl = document.createElement("p");
				descEl.className = "experiment-flag-desc";
				descEl.textContent = flag.description;

				info.appendChild(header);
				info.appendChild(descEl);

				const select = document.createElement("select");
				select.className = "experiment-flag-select";
				select.dataset.experimentFlag = flag.id;

				const optDefault = document.createElement("option");
				optDefault.value = "default";
				optDefault.textContent = `既定 (${flag.defaultEnabled ? "有効" : "無効"})`;
				const optEnabled = document.createElement("option");
				optEnabled.value = "enabled";
				optEnabled.textContent = "有効 (Enabled)";
				const optDisabled = document.createElement("option");
				optDisabled.value = "disabled";
				optDisabled.textContent = "無効 (Disabled)";

				select.appendChild(optDefault);
				select.appendChild(optEnabled);
				select.appendChild(optDisabled);
				select.value = currentState;

				select.addEventListener("change", () => {
					const nextVal = select.value as ExperimentFlagState;
					if (nextVal === "enabled" || nextVal === "disabled") {
						draftExperimentalFlags[flag.id] = nextVal;
					} else {
						delete draftExperimentalFlags[flag.id];
					}
					const nextModified = nextVal === "enabled" || nextVal === "disabled";
					row.classList.toggle("is-modified", nextModified);
					modBadge.hidden = !nextModified;

					if (
						flag.settingKey === "androidOverlayUnified" &&
						androidOverlayUnified
					) {
						androidOverlayUnified.checked =
							nextVal === "default"
								? flag.defaultEnabled
								: nextVal === "enabled";
					} else if (
						flag.settingKey === "includeBetaOnAutoupdate" &&
						includeBetaOnAutoupdate
					) {
						includeBetaOnAutoupdate.checked =
							nextVal === "default"
								? flag.defaultEnabled
								: nextVal === "enabled";
					}
					updateExperimentsCountBadge(filtered.length);
				});

				row.appendChild(info);
				row.appendChild(select);
				expFlagsList.appendChild(row);
			}
		};

		expSearchInput?.addEventListener("input", renderExperimentsList);
		expCategorySelect?.addEventListener("change", renderExperimentsList);
		expResetAllBtn?.addEventListener("click", () => {
			draftExperimentalFlags = {};
			if (androidOverlayUnified) androidOverlayUnified.checked = false;
			if (includeBetaOnAutoupdate) includeBetaOnAutoupdate.checked = false;
			renderExperimentsList();
		});
		renderExperimentsList();

		// 初期設定値のフォームへのセット
		if (this.app?.settings) {
			const s = this.app.settings as Record<string, unknown>;
			if (autoUpdateCheck)
				autoUpdateCheck.checked = (s.autoUpdateCheck as boolean) ?? true;
			if (fileAssociation)
				fileAssociation.checked = (s.fileAssociation as boolean) ?? true;
			if (alwaysShowUninstall)
				alwaysShowUninstall.checked =
					(s.alwaysShowUninstall as boolean) ?? false;
			if (alwaysShowTrayIcon)
				alwaysShowTrayIcon.checked = (s.alwaysShowTrayIcon as boolean) ?? true;
			if (showReadmeOnInstall)
				showReadmeOnInstall.checked =
					(s.showReadmeOnInstall as boolean) ?? true;
			if (registerHotkeys)
				registerHotkeys.checked = (s.registerHotkeys as boolean) ?? false;
			if (showStatusWindow)
				showStatusWindow.checked = (s.showStatusWindow as boolean) ?? false;
			if (androidOverlayUnified)
				androidOverlayUnified.checked =
					(s.androidOverlayUnified as boolean) ?? false;
			if (allowBackgroundAudio)
				allowBackgroundAudio.checked =
					(s.allowBackgroundAudio as boolean) ?? true;
			if (virusCheckEnabled)
				virusCheckEnabled.checked = (s.virusCheckEnabled as boolean) ?? true;
			if (developerModeEnabled) {
				const isDevEnv =
					isTauriAvailable() ||
					(typeof location !== "undefined" &&
						(location.hostname === "localhost" ||
							location.hostname === "127.0.0.1"));
				developerModeEnabled.checked =
					(s.developerModeEnabled as boolean) ?? Boolean(isDevEnv);

				developerModeEnabled.addEventListener("change", () => {
					if (devTabBtn?.style) {
						devTabBtn.style.display = developerModeEnabled.checked
							? "inline-block"
							: "none";
					}
				});
			}
			if (s.darkModeOpt) setRadio("dark-mode-opt", String(s.darkModeOpt));
			if (s.locationOpt) setRadio("location-opt", String(s.locationOpt));
			if (s.tabletModeOpt) setRadio("tablet-mode-opt", String(s.tabletModeOpt));
			if (userName && s.userName) userName.value = String(s.userName);
			if (userNickname && s.userNickname)
				userNickname.value = String(s.userNickname);
			if (userBirthday && s.userBirthday)
				userBirthday.value = String(s.userBirthday);
			if (s.userGender) setRadio("user-gender", String(s.userGender));

			// 喋り/バルーンタブ初期セット
			const initialTypeSpeed =
				typeof s.balloonTypeSpeed === "number" &&
				Number.isFinite(s.balloonTypeSpeed)
					? s.balloonTypeSpeed
					: 40;
			if (balloonTypeSpeedInput) {
				balloonTypeSpeedInput.value = String(initialTypeSpeed);
				updateBalloonSpeedLabel(initialTypeSpeed);
			}
			if (balloonTimeoutSecInput) {
				const sec =
					typeof s.balloonTimeoutSec === "number" &&
					Number.isFinite(s.balloonTimeoutSec)
						? s.balloonTimeoutSec
						: 15;
				balloonTimeoutSecInput.value = String(sec);
			}
			if (choiceTimeoutSecInput) {
				const sec =
					typeof s.choiceTimeoutSec === "number" &&
					Number.isFinite(s.choiceTimeoutSec)
						? s.choiceTimeoutSec
						: 30;
				choiceTimeoutSecInput.value = String(sec);
			}
			const ffEnabled = (s.fastForwardEnabled as boolean) ?? true;
			if (fastForwardEnabled) fastForwardEnabled.checked = ffEnabled;
			if (fastForwardKeySelect) {
				fastForwardKeySelect.value = String(s.fastForwardKey || "Control");
				fastForwardKeySelect.disabled = !ffEnabled;
			}

			// 開発/その他タブ初期セット
			if (changeFmoName)
				changeFmoName.checked = (s.changeFmoName as boolean) ?? false;
			if (fmoNameInput && s.fmoNameInput)
				fmoNameInput.value = String(s.fmoNameInput);
			if (dropMakeNar)
				dropMakeNar.checked = (s.dropMakeNar as boolean) ?? false;
			if (keepOldUpdateFiles)
				keepOldUpdateFiles.checked = (s.keepOldUpdateFiles as boolean) ?? false;
			if (ignoreReadonlyFiles)
				ignoreReadonlyFiles.checked =
					(s.ignoreReadonlyFiles as boolean) ?? true;
			if (hideMissingSurface)
				hideMissingSurface.checked = (s.hideMissingSurface as boolean) ?? false;
			if (fakeMateriaMutex)
				fakeMateriaMutex.checked = (s.fakeMateriaMutex as boolean) ?? false;
			if (suppressVanish)
				suppressVanish.checked = (s.suppressVanish as boolean) ?? false;
			if (unlockMultipleInstance)
				unlockMultipleInstance.checked =
					(s.unlockMultipleInstance as boolean) ?? false;
			if (useVcsForUpdate)
				useVcsForUpdate.checked = (s.useVcsForUpdate as boolean) ?? false;
			if (notifyWarningError)
				notifyWarningError.checked = (s.notifyWarningError as boolean) ?? true;
			if (useExceptionHandler)
				useExceptionHandler.checked =
					(s.useExceptionHandler as boolean) ?? true;
			if (includeBetaOnAutoupdate)
				includeBetaOnAutoupdate.checked =
					(s.includeBetaOnAutoupdate as boolean) ?? false;
			if (makeUpdates2Dau)
				makeUpdates2Dau.checked = (s.makeUpdates2Dau as boolean) ?? true;
			if (makeUpdatesTxt)
				makeUpdatesTxt.checked = (s.makeUpdatesTxt as boolean) ?? true;
			const alwaysUtf8I18n = getCheck("always-utf8-charset-i18n");
			const defaultReadmeCharsetSel = document.getElementById(
				"default-readme-charset-select",
			) as HTMLSelectElement | null;
			const uiLanguageSel = document.getElementById(
				"ui-language-select",
			) as HTMLSelectElement | null;
			if (uiLanguageSel) {
				uiLanguageSel.value = String(s.uiLanguage || "auto");
				uiLanguageSel.addEventListener("change", () => {
					if (this.app?.settings) {
						this.app.settings.uiLanguage = uiLanguageSel.value;
						this.app.applySettings?.();
					}
				});
			}

			const isAlwaysUtf8 = (s.alwaysUtf8Charset as boolean) ?? false;
			if (alwaysUtf8Charset) alwaysUtf8Charset.checked = isAlwaysUtf8;
			if (alwaysUtf8I18n) alwaysUtf8I18n.checked = isAlwaysUtf8;

			if (alwaysUtf8Charset && alwaysUtf8I18n) {
				alwaysUtf8Charset.addEventListener("change", () => {
					if (alwaysUtf8I18n)
						alwaysUtf8I18n.checked = alwaysUtf8Charset.checked;
				});
				alwaysUtf8I18n.addEventListener("change", () => {
					if (alwaysUtf8Charset)
						alwaysUtf8Charset.checked = alwaysUtf8I18n.checked;
				});
			}

			if (defaultReadmeCharsetSel && s.defaultReadmeCharset) {
				defaultReadmeCharsetSel.value = String(s.defaultReadmeCharset);
			}

			if (cacheHashCalculation)
				cacheHashCalculation.checked =
					(s.cacheHashCalculation as boolean) ?? true;
			if (s.narLocationOpt)
				setRadio("nar-location-opt", String(s.narLocationOpt));
			if (narCustomDirPath && s.narCustomDirPath)
				narCustomDirPath.value = String(s.narCustomDirPath);
		}

		const checkUpdateBtn = document.getElementById("check-app-update-btn");
		checkUpdateBtn?.addEventListener("click", () => {
			void checkAppUpdate({ silent: false, modalManager: this.manager });
		});

		this.setupDataRootFolderHandlers();

		const overlayBtn = document.getElementById("open-overlay-settings-btn");
		overlayBtn?.addEventListener("click", async () => {
			if (isTauriAvailable()) {
				try {
					await invoke("request_overlay_permission");
				} catch (_e) {
					this.manager.showNotification(
						"Android 設定案内",
						"Androidの『設定』→『アプリ』→『特別なアプリアクセス』→『他のアプリの上に重ねて表示』から Nanai Mascot を許可してください。",
					);
				}
			} else {
				this.manager.showNotification(
					"Android 設定案内",
					"Android環境で実行時に『他のアプリの上に重ねて表示（SYSTEM_ALERT_WINDOW）』設定画面へ案内されます。",
				);
			}
		});

		// 保存処理 (OK / 保存ボタン)
		const saveBtn = document.getElementById("save-settings-btn");
		const closeBtn = document.getElementById("close-settings-btn");

		const saveAction = () => {
			if (this.app) {
				const darkModeOpt = getRadio("dark-mode-opt")?.value || "auto";
				const isDark =
					darkModeOpt === "dark" ||
					(darkModeOpt === "auto" &&
						typeof window !== "undefined" &&
						typeof window.matchMedia === "function" &&
						Boolean(window.matchMedia("(prefers-color-scheme: dark)").matches));

				const normalizedExperimentalFlags = normalizeExperimentalFlags(
					draftExperimentalFlags,
				);
				const resolvedAndroidOverlay =
					normalizedExperimentalFlags["android-overlay-unified"] === "enabled"
						? true
						: normalizedExperimentalFlags["android-overlay-unified"] ===
								"disabled"
							? false
							: (androidOverlayUnified?.checked ?? false);
				const resolvedIncludeBeta =
					normalizedExperimentalFlags["beta-update-channel"] === "enabled"
						? true
						: normalizedExperimentalFlags["beta-update-channel"] === "disabled"
							? false
							: (includeBetaOnAutoupdate?.checked ?? false);

				this.app.settings = {
					...this.app.settings,
					autoUpdateCheck: autoUpdateCheck?.checked ?? true,
					fileAssociation: fileAssociation?.checked ?? true,
					alwaysShowUninstall: alwaysShowUninstall?.checked ?? false,
					alwaysShowTrayIcon: alwaysShowTrayIcon?.checked ?? true,
					showReadmeOnInstall: showReadmeOnInstall?.checked ?? true,
					registerHotkeys: registerHotkeys?.checked ?? false,
					showStatusWindow: showStatusWindow?.checked ?? false,
					virusCheckEnabled: virusCheckEnabled?.checked ?? true,
					androidOverlayUnified: resolvedAndroidOverlay,
					allowBackgroundAudio: allowBackgroundAudio?.checked ?? true,
					developerModeEnabled: developerModeEnabled?.checked ?? false,
					// 喋り/バルーンタブ設定 (SSP準拠)
					balloonTypeSpeed: (() => {
						const parsed = Number.parseInt(
							balloonTypeSpeedInput?.value ?? "40",
							10,
						);
						return Number.isFinite(parsed)
							? Math.max(0, Math.min(500, parsed))
							: 40;
					})(),
					balloonTimeoutSec: (() => {
						const parsed = Number.parseInt(
							balloonTimeoutSecInput?.value ?? "15",
							10,
						);
						return Number.isFinite(parsed) ? Math.max(0, parsed) : 15;
					})(),
					choiceTimeoutSec: (() => {
						const parsed = Number.parseInt(
							choiceTimeoutSecInput?.value ?? "30",
							10,
						);
						return Number.isFinite(parsed) ? Math.max(0, parsed) : 30;
					})(),
					fastForwardEnabled: fastForwardEnabled?.checked ?? true,
					fastForwardKey: fastForwardKeySelect?.value || "Control",
					// 開発/その他タブ本物互換項目
					changeFmoName: changeFmoName?.checked ?? false,
					fmoNameInput: fmoNameInput?.value || "Sakura",
					dropMakeNar: dropMakeNar?.checked ?? false,
					keepOldUpdateFiles: keepOldUpdateFiles?.checked ?? false,
					ignoreReadonlyFiles: ignoreReadonlyFiles?.checked ?? true,
					hideMissingSurface: hideMissingSurface?.checked ?? false,
					fakeMateriaMutex: fakeMateriaMutex?.checked ?? false,
					suppressVanish: suppressVanish?.checked ?? false,
					unlockMultipleInstance: unlockMultipleInstance?.checked ?? false,
					useVcsForUpdate: useVcsForUpdate?.checked ?? false,
					notifyWarningError: notifyWarningError?.checked ?? true,
					useExceptionHandler: useExceptionHandler?.checked ?? true,
					includeBetaOnAutoupdate: resolvedIncludeBeta,
					experimentalFlags: normalizedExperimentalFlags,
					makeUpdates2Dau: makeUpdates2Dau?.checked ?? true,
					makeUpdatesTxt: makeUpdatesTxt?.checked ?? true,
					alwaysUtf8Charset:
						alwaysUtf8Charset?.checked ||
						(
							document.getElementById(
								"always-utf8-charset-i18n",
							) as HTMLInputElement | null
						)?.checked ||
						false,
					defaultReadmeCharset:
						(
							document.getElementById(
								"default-readme-charset-select",
							) as HTMLSelectElement | null
						)?.value || "auto",
					uiLanguage:
						(
							document.getElementById(
								"ui-language-select",
							) as HTMLSelectElement | null
						)?.value || "auto",
					cacheHashCalculation: cacheHashCalculation?.checked ?? true,
					narLocationOpt: getRadio("nar-location-opt")?.value || "ask",
					narCustomDirPath: narCustomDirPath?.value || "",
					darkModeOpt,
					darkMode: isDark,
					locationOpt: getRadio("location-opt")?.value || "auto",
					tabletModeOpt: getRadio("tablet-mode-opt")?.value || "auto",
					userName: userName?.value || "ユーザ",
					userNickname: userNickname?.value || "マスター",
					userBirthday: userBirthday?.value || "",
					userGender: getRadio("user-gender")?.value || "none",
				};

				if (
					autostartEnabled &&
					isTauriAvailable() &&
					!isAndroidMobile() &&
					initialAutostartEnabled !== null &&
					autostartEnabled.checked !== initialAutostartEnabled
				) {
					const nextEnabled = autostartEnabled.checked;
					void (async () => {
						try {
							const { enable, disable } = await import(
								"@tauri-apps/plugin-autostart"
							);
							if (nextEnabled) {
								await enable();
							} else {
								await disable();
							}
						} catch (err) {
							console.error("自動起動設定の更新に失敗:", err);
						}
					})();
				}

				this.app.saveSettings?.();
				this.app.applySettings?.();
				if (typeof window !== "undefined" && window.dispatchEvent) {
					window.dispatchEvent(
						new CustomEvent("nam:android:overlay-unified-request", {
							detail: { enabled: resolvedAndroidOverlay },
						}),
					);
					window.dispatchEvent(
						new CustomEvent("nam:experiments-changed", {
							detail: { flags: normalizedExperimentalFlags },
						}),
					);
				}
			}
			this.manager.hide();
		};

		saveBtn?.addEventListener("click", saveAction);
		closeBtn?.addEventListener("click", () => this.manager.hide());

		const resetBtn = document.getElementById("reset-settings-btn");
		resetBtn?.addEventListener("click", () => {
			const applyReset = () => {
				removeProfileState("nanai-android-mascot-settings");
				if (this.app) {
					this.app.settings = {
						autoLoadGhost: true,
						enableNotifications: true,
						darkMode: false,
						alwaysOnTop: true,
						shellScale: "100",
						balloonScale: "100",
						debugLevel: "info",
						experimentalFlags: {},
					};
					this.app.applySettings?.();
				}
				this.manager.showNotification(
					"設定の初期化",
					"設定を初期値に戻しました。",
				);
			};
			if (isTauriAvailable()) {
				void confirmAppDialog(
					"設定を初期値に戻しますか？",
					"設定の初期化",
				).then((ok) => {
					if (ok) applyReset();
				});
				return;
			}
			if (confirm("設定を初期値に戻しますか？")) {
				applyReset();
			}
		});

		const helpBtn = document.getElementById("config-help-btn");
		helpBtn?.addEventListener("click", () => {
			this.app?.ghostController?.sendShioriEvent?.(
				"OnConfigurationDialogHelp",
				["settings"],
			);
		});
	}

	setupDataRootFolderHandlers() {
		const modeEl = document.getElementById("data-root-mode");
		const currentEl = document.getElementById("data-root-current");
		const inputEl = document.getElementById(
			"data-root-custom-input",
		) as HTMLInputElement | null;
		const migrateCheck = document.getElementById(
			"migrate-data-root-check",
		) as HTMLInputElement | null;
		const browseBtn = document.getElementById("browse-data-root-btn");
		const applyBtn = document.getElementById(
			"apply-data-root-btn",
		) as HTMLButtonElement | null;
		const resetBtn = document.getElementById(
			"reset-data-root-btn",
		) as HTMLButtonElement | null;
		const openBtn = document.getElementById(
			"open-data-root-btn",
		) as HTMLButtonElement | null;
		const migrateFromBtn = document.getElementById(
			"migrate-from-folder-btn",
		) as HTMLButtonElement | null;
		const statusEl = document.getElementById("data-root-status");

		interface DataRootInfo {
			current_root: string;
			default_root: string;
			custom_root?: string | null;
			is_portable: boolean;
		}

		const renderInfo = (info: DataRootInfo) => {
			if (currentEl) currentEl.textContent = info.current_root;
			if (modeEl) {
				modeEl.textContent = info.custom_root
					? info.is_portable
						? "カスタムフォルダ (ポータブル環境)"
						: "カスタムフォルダ"
					: info.is_portable
						? "ポータブルモード"
						: "標準";
			}
			if (inputEl) {
				inputEl.value = info.custom_root ?? "";
			}
			if (statusEl && info.is_portable && !info.custom_root) {
				statusEl.textContent =
					"ポータブル/Scoopモードでは実行ファイルと同階層の userData が標準使用されます（任意のフォルダへ変更も可能です）。";
			}
		};

		if (isTauriAvailable()) {
			void invoke<DataRootInfo>("get_user_data_root")
				.then(renderInfo)
				.catch((e) => {
					if (statusEl) statusEl.textContent = `取得失敗: ${String(e)}`;
				});
		} else {
			if (modeEl) modeEl.textContent = "ブラウザプレビュー";
			if (currentEl) currentEl.textContent = "(Tauri実行時のみ参照可能)";
		}

		browseBtn?.addEventListener("click", async () => {
			if (!isTauriAvailable()) return;
			try {
				const { open } = await import("@tauri-apps/plugin-dialog");
				const selected = await open({ directory: true, multiple: false });
				if (typeof selected === "string" && inputEl) {
					inputEl.value = selected;
				}
			} catch (e) {
				if (statusEl) statusEl.textContent = `フォルダ選択エラー: ${String(e)}`;
			}
		});

		const updateDataRoot = async (customPath: string | null) => {
			if (!isTauriAvailable()) return;
			if (statusEl) statusEl.textContent = "データフォルダを更新しています...";
			try {
				const info = await invoke<DataRootInfo>("set_user_data_root", {
					customPath,
					migrateExisting: migrateCheck?.checked ?? true,
				});
				renderInfo(info);
				if (!customPath && inputEl) inputEl.value = "";
				if (statusEl) {
					statusEl.textContent =
						"データフォルダを更新しました。変更を完全に反映するにはアプリを再起動してください。";
				}
				const shouldRestart = await confirmAppDialog(
					"データフォルダを更新しました。変更を反映するため今すぐアプリを再起動しますか？",
					"再起動の確認",
				);
				if (shouldRestart) {
					await restartApplication();
				}
			} catch (e) {
				if (statusEl) statusEl.textContent = `更新失敗: ${String(e)}`;
			}
		};

		applyBtn?.addEventListener("click", () => {
			const val = inputEl?.value?.trim();
			if (!val) {
				if (statusEl)
					statusEl.textContent = "変更先のフォルダを指定してください。";
				return;
			}
			void updateDataRoot(val);
		});

		resetBtn?.addEventListener("click", () => {
			void updateDataRoot(null);
		});

		openBtn?.addEventListener("click", async () => {
			if (!isTauriAvailable()) return;
			try {
				await invoke<string>("open_user_data_root");
			} catch (e) {
				if (statusEl) statusEl.textContent = `フォルダ起動失敗: ${String(e)}`;
			}
		});

		migrateFromBtn?.addEventListener("click", async () => {
			if (!isTauriAvailable()) return;
			try {
				const { open } = await import("@tauri-apps/plugin-dialog");
				const selected = await open({ directory: true, multiple: false });
				if (typeof selected !== "string" || !selected.trim()) return;
				const confirmed = await confirmAppDialog(
					`「${selected}」から現在の保存フォルダへゴースト・バルーン・設定データを移行しますか？`,
					"データ移行の確認",
				);
				if (!confirmed) return;
				if (statusEl) statusEl.textContent = "データを移行しています...";
				const moved = await invoke<string[]>("migrate_user_data_from", {
					sourcePath: selected,
				});
				if (moved.length === 0) {
					if (statusEl) {
						statusEl.textContent =
							"選択されたフォルダに移行対象のデータが見つかりませんでした。";
					}
					return;
				}
				if (statusEl) {
					statusEl.textContent = `移行完了 (${moved.join(", ")})。反映のためアプリを再起動してください。`;
				}
				const shouldRestart = await confirmAppDialog(
					"データの移行が完了しました。変更を反映するため今すぐアプリを再起動しますか？",
					"再起動の確認",
				);
				if (shouldRestart) {
					await restartApplication();
				}
			} catch (e) {
				if (statusEl) statusEl.textContent = `移行失敗: ${String(e)}`;
			}
		});

		const extraListEl = document.getElementById("extra-data-roots-list");
		const extraInputEl = document.getElementById(
			"extra-data-root-input",
		) as HTMLInputElement | null;
		const extraBrowseBtn = document.getElementById(
			"browse-extra-data-root-btn",
		);
		const extraAddBtn = document.getElementById("add-extra-data-root-btn");
		const extraStatusEl = document.getElementById("extra-data-roots-status");
		let currentExtraRoots: string[] = [];

		const renderExtraRoots = (roots: string[]) => {
			currentExtraRoots = [...roots];
			if (!extraListEl) return;
			extraListEl.innerHTML = "";
			if (roots.length === 0) {
				const empty = document.createElement("div");
				empty.style.color = "#888";
				empty.textContent = "（追加フォルダはありません）";
				extraListEl.appendChild(empty);
				return;
			}
			for (const rootPath of roots) {
				const row = document.createElement("div");
				row.style.display = "flex";
				row.style.alignItems = "center";
				row.style.gap = "6px";

				const label = document.createElement("span");
				label.style.flex = "1";
				label.style.padding = "3px 6px";
				label.style.background = "#f5f5f5";
				label.style.border = "1px solid #ddd";
				label.style.wordBreak = "break-all";
				label.textContent = rootPath;

				const removeBtn = document.createElement("button");
				removeBtn.type = "button";
				removeBtn.textContent = "削除";
				removeBtn.style.padding = "3px 8px";
				removeBtn.style.cursor = "pointer";
				removeBtn.addEventListener("click", async () => {
					if (!isTauriAvailable()) return;
					try {
						const next = currentExtraRoots.filter((p) => p !== rootPath);
						const saved = await invoke<string[]>("set_extra_data_roots", {
							paths: next,
						});
						renderExtraRoots(saved);
						if (extraStatusEl) {
							extraStatusEl.textContent =
								"追加フォルダを削除しました。一覧へ反映するにはゴースト／バルーンを再読み込みしてください。";
						}
					} catch (e) {
						if (extraStatusEl)
							extraStatusEl.textContent = `削除失敗: ${String(e)}`;
					}
				});

				row.appendChild(label);
				row.appendChild(removeBtn);
				extraListEl.appendChild(row);
			}
		};

		if (isTauriAvailable()) {
			void invoke<string[]>("get_extra_data_roots")
				.then(renderExtraRoots)
				.catch((e) => {
					if (extraStatusEl)
						extraStatusEl.textContent = `取得失敗: ${String(e)}`;
				});
		}

		extraBrowseBtn?.addEventListener("click", async () => {
			if (!isTauriAvailable()) return;
			try {
				const { open } = await import("@tauri-apps/plugin-dialog");
				const selected = await open({ directory: true, multiple: false });
				if (typeof selected === "string" && extraInputEl) {
					extraInputEl.value = selected;
				}
			} catch (e) {
				if (extraStatusEl)
					extraStatusEl.textContent = `フォルダ選択エラー: ${String(e)}`;
			}
		});

		extraAddBtn?.addEventListener("click", async () => {
			if (!isTauriAvailable()) return;
			const val = extraInputEl?.value?.trim();
			if (!val) {
				if (extraStatusEl)
					extraStatusEl.textContent = "追加するフォルダを指定してください。";
				return;
			}
			try {
				const saved = await invoke<string[]>("set_extra_data_roots", {
					paths: [...currentExtraRoots, val],
				});
				renderExtraRoots(saved);
				if (extraInputEl) extraInputEl.value = "";
				if (extraStatusEl) {
					extraStatusEl.textContent =
						"追加フォルダを登録しました。ゴースト／バルーン一覧を更新すると反映されます。";
				}
			} catch (e) {
				if (extraStatusEl) extraStatusEl.textContent = `追加失敗: ${String(e)}`;
			}
		});

		this.setupProfileSlotHandlers();
		setupSspFolderHandlers(this.app);
	}

	setupProfileSlotHandlers() {
		const selectEl = document.getElementById(
			"profile-slot-select",
		) as HTMLSelectElement | null;
		const switchBtn = document.getElementById("switch-profile-slot-btn");
		const restoreBtn = document.getElementById(
			"restore-profile-backup-btn",
		) as HTMLButtonElement | null;
		const deleteBtn = document.getElementById(
			"delete-profile-slot-btn",
		) as HTMLButtonElement | null;
		const newInput = document.getElementById(
			"new-profile-slot-input",
		) as HTMLInputElement | null;
		const createBtn = document.getElementById("create-profile-slot-btn");
		const exportZipBtn = document.getElementById("export-profile-zip-btn");
		const importZipBtn = document.getElementById("import-profile-zip-btn");
		const importSspBtn = document.getElementById("import-ssp-settings-btn");
		const exportSspBtn = document.getElementById("export-ssp-settings-btn");
		const exportSsgBtn = document.getElementById("export-ghost-ssg-btn");
		const importSsgBtn = document.getElementById("import-ghost-ssg-btn");
		const syncSsgBtn = document.getElementById("sync-ghost-ssg-btn");
		const statusEl = document.getElementById("profile-slot-status");

		if (!selectEl) return;

		type ProfileList = {
			active_slot: string;
			slots: Array<{
				name: string;
				schema_version: number;
				has_backup: boolean;
			}>;
		};

		const setStatus = (msg: string) => {
			if (statusEl) statusEl.textContent = msg;
		};

		const refreshSlots = async () => {
			if (!isTauriAvailable()) {
				setStatus("(Tauri実行時のみ利用可能)");
				return;
			}
			try {
				const list = await invoke<ProfileList>("list_config_profiles");
				selectEl.innerHTML = "";
				for (const slot of list.slots) {
					const opt = document.createElement("option");
					opt.value = slot.name;
					opt.textContent = `${slot.name}${slot.name === list.active_slot ? " (使用中)" : ""}${slot.has_backup ? " [.bak有]" : ""}`;
					if (slot.name === list.active_slot) {
						opt.selected = true;
					}
					selectEl.appendChild(opt);
				}
				const activeMeta = list.slots.find((s) => s.name === list.active_slot);
				if (restoreBtn) restoreBtn.disabled = !activeMeta?.has_backup;
				if (deleteBtn) deleteBtn.disabled = selectEl.value === "default";
			} catch (e) {
				setStatus(`スロット取得失敗: ${String(e)}`);
			}
		};

		void refreshSlots();

		switchBtn?.addEventListener("click", async () => {
			const target = selectEl.value;
			if (!target || !isTauriAvailable()) return;
			try {
				await invoke("switch_config_profile", { slotName: target });
				await (
					this.app as unknown as {
						syncSettingsFromProfileBackend?: () => Promise<void>;
					}
				)?.syncSettingsFromProfileBackend?.();
				await refreshSlots();
				setStatus(`スロット '${target}' へ切り替えました。`);
			} catch (e) {
				setStatus(`切り替え失敗: ${String(e)}`);
			}
		});

		createBtn?.addEventListener("click", async () => {
			const name = newInput?.value?.trim();
			if (!name || !isTauriAvailable()) {
				setStatus("新規スロット名を入力してください。");
				return;
			}
			try {
				await invoke("create_config_profile", {
					slotName: name,
					copyFromActive: true,
				});
				if (newInput) newInput.value = "";
				await refreshSlots();
				setStatus(`スロット '${name}' を作成しました。`);
			} catch (e) {
				setStatus(`作成失敗: ${String(e)}`);
			}
		});

		deleteBtn?.addEventListener("click", async () => {
			const target = selectEl.value;
			if (!target || !isTauriAvailable()) return;
			try {
				await invoke("delete_config_profile", { slotName: target });
				await refreshSlots();
				setStatus(`スロット '${target}' を削除しました。`);
			} catch (e) {
				setStatus(`削除失敗: ${String(e)}`);
			}
		});

		restoreBtn?.addEventListener("click", async () => {
			const target = selectEl.value;
			if (!target || !isTauriAvailable()) return;
			try {
				await invoke("restore_config_profile_backup", { slotName: target });
				await (
					this.app as unknown as {
						syncSettingsFromProfileBackend?: () => Promise<void>;
					}
				)?.syncSettingsFromProfileBackend?.();
				await refreshSlots();
				setStatus(`スロット '${target}' を .bak から復元しました。`);
			} catch (e) {
				setStatus(`復元失敗: ${String(e)}`);
			}
		});

		exportZipBtn?.addEventListener("click", async () => {
			if (!isTauriAvailable()) return;
			try {
				const { save } = await import("@tauri-apps/plugin-dialog");
				const outPath = await save({
					defaultPath: `nanai-profile-${selectEl.value || "default"}.zip`,
					filters: [{ name: "ZIP Archive", extensions: ["zip"] }],
				});
				if (!outPath) return;
				const saved = await invoke<string>("export_config_profile_zip", {
					slotName: selectEl.value || null,
					outputPath: outPath,
				});
				setStatus(`ZIP を書き出しました: ${saved}`);
			} catch (e) {
				setStatus(`ZIP 書き出し失敗: ${String(e)}`);
			}
		});

		importZipBtn?.addEventListener("click", async () => {
			if (!isTauriAvailable()) return;
			try {
				const { open } = await import("@tauri-apps/plugin-dialog");
				const zipPath = await open({
					multiple: false,
					filters: [{ name: "ZIP Archive", extensions: ["zip"] }],
				});
				if (typeof zipPath !== "string") return;
				const targetSlot = newInput?.value?.trim() || "zip-imported";
				const res = await invoke<{ slot_name: string; warnings: string[] }>(
					"import_config_profile_zip",
					{ zipPath, targetSlotName: targetSlot },
				);
				await refreshSlots();
				setStatus(
					`スロット '${res.slot_name}' へ取り込みました。${res.warnings.join(" ")}`,
				);
			} catch (e) {
				setStatus(`ZIP 取り込み失敗: ${String(e)}`);
			}
		});

		importSspBtn?.addEventListener("click", async () => {
			if (!isTauriAvailable()) return;
			try {
				const { open } = await import("@tauri-apps/plugin-dialog");
				const sspDir = await open({ directory: true, multiple: false });
				if (typeof sspDir !== "string") return;
				const targetSlot = newInput?.value?.trim() || "ssp-imported";
				const res = await invoke<{
					slot_name: string;
					migrated_from: string;
					source_files: string[];
					warnings: string[];
				}>("import_ssp_settings", {
					sspDirPath: sspDir,
					targetSlotName: targetSlot,
				});
				await refreshSlots();
				setStatus(
					`SSP (${res.migrated_from}, ${res.source_files.length} ファイル) をスロット '${res.slot_name}' へ取り込みました。${res.warnings.join(" ")}`,
				);
			} catch (e) {
				setStatus(`SSP 取り込み失敗: ${String(e)}`);
			}
		});

		exportSspBtn?.addEventListener("click", async () => {
			if (!isTauriAvailable()) return;
			try {
				const { open } = await import("@tauri-apps/plugin-dialog");
				const outDir = await open({ directory: true, multiple: false });
				if (typeof outDir !== "string") return;
				const res = await invoke<{
					output_dir: string;
					exported_files: string[];
					exported_keys: number;
				}>("export_ssp_settings", {
					slotName: selectEl.value || null,
					outputDirPath: outDir,
				});
				setStatus(
					`SSP 形式で ${res.exported_keys} 項目 (${res.exported_files.length} ファイル) を書き出しました: ${res.output_dir}`,
				);
			} catch (e) {
				setStatus(`SSP 書き出し失敗: ${String(e)}`);
			}
		});

		const resolveTargetGhostDir = async (): Promise<string | null> => {
			const appAny = this.app as {
				currentGhostPath?: string;
				ghostController?: { currentGhostPath?: string };
			} | null;
			const active =
				appAny?.currentGhostPath?.trim() ||
				appAny?.ghostController?.currentGhostPath?.trim();
			if (active) return active;
			const { open } = await import("@tauri-apps/plugin-dialog");
			const picked = await open({
				directory: true,
				multiple: false,
				title: "対象ゴーストのフォルダを選択",
			});
			return typeof picked === "string" ? picked : null;
		};

		exportSsgBtn?.addEventListener("click", async () => {
			if (!isTauriAvailable()) return;
			try {
				const ghostDir = await resolveTargetGhostDir();
				if (!ghostDir) return;
				const { save } = await import("@tauri-apps/plugin-dialog");
				const ghostName =
					ghostDir.split(/[\\/]/).filter(Boolean).pop() || "ghost";
				const outputPath = await save({
					defaultPath: `${ghostName}.ssg`,
					filters: [{ name: "SSP Save Share", extensions: ["ssg"] }],
				});
				if (!outputPath) return;
				const res = await invoke<{
					output_path: string;
					exported_files: string[];
					total_bytes: number;
				}>("export_ghost_ssg", { ghostDir, outputPath });
				setStatus(
					`.ssg 書き出し完了 (${res.exported_files.length} ファイル, ${res.total_bytes} bytes): ${res.output_path}`,
				);
			} catch (e) {
				setStatus(`.ssg 書き出し失敗: ${String(e)}`);
			}
		});

		importSsgBtn?.addEventListener("click", async () => {
			if (!isTauriAvailable()) return;
			try {
				const ghostDir = await resolveTargetGhostDir();
				if (!ghostDir) return;
				const { open } = await import("@tauri-apps/plugin-dialog");
				const ssgPath = await open({
					multiple: false,
					filters: [{ name: "SSP Save Share", extensions: ["ssg"] }],
				});
				if (typeof ssgPath !== "string") return;
				let res = await invoke<{
					ssg_path: string;
					imported_files: string[];
					skipped: boolean;
					reason?: string;
				}>("import_ghost_ssg", { ghostDir, ssgPath, force: false });
				if (res.skipped) {
					const force = await confirmAppDialog(
						`${res.reason ?? "ローカルが新しいためスキップされました。"}\n強制的に上書き取り込みしますか？（*.bak を作成します）`,
					);
					if (!force) {
						setStatus(".ssg 取り込みをスキップしました。");
						return;
					}
					res = await invoke("import_ghost_ssg", {
						ghostDir,
						ssgPath,
						force: true,
					});
				}
				setStatus(
					`.ssg 取り込み完了 (${res.imported_files.length} ファイル): ${res.ssg_path}`,
				);
			} catch (e) {
				setStatus(`.ssg 取り込み失敗: ${String(e)}`);
			}
		});

		syncSsgBtn?.addEventListener("click", async () => {
			if (!isTauriAvailable()) return;
			try {
				const ghostDir = await resolveTargetGhostDir();
				if (!ghostDir) return;
				const { open } = await import("@tauri-apps/plugin-dialog");
				const shareDir = await open({
					directory: true,
					multiple: false,
					title: "セーブ共有 (.ssg) フォルダを選択",
				});
				if (typeof shareDir !== "string") return;
				const ghostId =
					ghostDir.split(/[\\/]/).filter(Boolean).pop() || "ghost";
				const res = await invoke<{
					ssg_path: string;
					action: string;
					files: string[];
					reason?: string;
				}>("sync_ghost_ssg", { ghostDir, shareDir, ghostId });
				setStatus(
					`.ssg 同期 (${res.action}, ${res.files.length} ファイル): ${res.reason ?? res.ssg_path}`,
				);
			} catch (e) {
				setStatus(`.ssg 同期失敗: ${String(e)}`);
			}
		});
	}

	setupPluginListeners() {
		setupPluginExplorerListeners(this.manager, this.app);
	}

	setupScriptInputListeners() {
		const textarea = document.getElementById(
			"script-input-textarea",
		) as HTMLTextAreaElement | null;
		const execBtn = document.getElementById("execute-script-input-btn");
		const clearBtn = document.getElementById("clear-script-input-btn");
		const sampleBtn = document.getElementById("sample-script-input-btn");
		const statusEl = document.getElementById("script-input-status");

		execBtn?.addEventListener("click", () => {
			const script = textarea?.value ?? "";
			if (!script.trim()) {
				if (statusEl) {
					statusEl.textContent = "SakuraScript を入力してください。";
				}
				return;
			}
			if (typeof this.app?.playSakuraScript === "function") {
				this.app.playSakuraScript(script);
			} else {
				this.app?.showBalloon?.(script);
			}
			if (statusEl) {
				statusEl.textContent = "スクリプトを実行しました。";
			}
		});

		clearBtn?.addEventListener("click", () => {
			if (textarea) textarea.value = "";
			if (statusEl) statusEl.textContent = "";
		});

		sampleBtn?.addEventListener("click", () => {
			if (textarea) {
				textarea.value = "\\0\\s[0]スクリプト入力テストです。\\e";
			}
		});
	}

	setupDebugListeners() {
		const osInfoEl = document.getElementById("os-info");
		const appVersionEl = document.getElementById("app-version");
		const tauriVersionEl = document.getElementById("tauri-version");

		if (osInfoEl) {
			void getOsInfo().then((osInfo) => {
				const parts = [
					osInfo.osType || osInfo.platform,
					osInfo.version,
					osInfo.arch,
				].filter(Boolean);
				osInfoEl.textContent = parts.join(" ") || "unknown";
			});
		}

		if (appVersionEl || tauriVersionEl) {
			void getAppVersionInfo().then((verInfo) => {
				if (appVersionEl) {
					appVersionEl.textContent = `v${verInfo.appVersion}`;
				}
				if (tauriVersionEl) {
					tauriVersionEl.textContent = verInfo.tauriVersion
						? `v${verInfo.tauriVersion}`
						: "WebView / Browser";
				}
			});
		}

		document.getElementById("clear-logs")?.addEventListener("click", () => {
			const output = document.getElementById("log-output");
			if (output)
				output.innerHTML =
					'<div class="log-entry info">ログをクリアしました</div>';
		});

		document.getElementById("export-logs")?.addEventListener("click", () => {
			const output = document.getElementById("log-output");
			const text = output?.textContent || "";
			void saveTextFileWithDialog(
				`nanai-android-mascot-debug-${Date.now()}.txt`,
				text,
			);
		});
	}

	setupScanListeners() {
		const scanBtn = document.getElementById("start-scan-btn");
		const pathInput = document.getElementById(
			"scan-path",
		) as HTMLInputElement | null;
		const resultsEl = document.getElementById("scan-results");
		const debugEl = document.getElementById("scan-debug-info");

		scanBtn?.addEventListener("click", async () => {
			const scanPath = pathInput?.value?.trim() || "assets/";
			if (resultsEl) {
				resultsEl.innerHTML = `<div class="info">⏳ スキャン実行中: ${escapeHtml(scanPath)}</div>`;
			}
			try {
				const ghosts = await this.app?.ghostController?.scanGhosts?.();
				const count = Array.isArray(ghosts) ? ghosts.length : 0;
				if (resultsEl) {
					resultsEl.innerHTML = `<div class="info">✅ スキャン完了 (${escapeHtml(scanPath)}): ${count} 件検出</div>`;
				}
				if (debugEl) {
					debugEl.innerHTML = `<div class="info">scanGhosts(${escapeHtml(scanPath)}) -> ${count} items</div>`;
				}
			} catch (err) {
				const msg = err instanceof Error ? err.message : String(err);
				if (resultsEl) {
					resultsEl.innerHTML = `<div class="error">❌ スキャンエラー: ${escapeHtml(msg)}</div>`;
				}
			}
		});
	}

	setupTestListeners() {
		const resultsEl = document.getElementById("test-results");
		const complianceBtn = document.getElementById("run-spec-compliance-btn");

		complianceBtn?.addEventListener("click", async () => {
			if (resultsEl) {
				resultsEl.innerHTML =
					'<div class="info">⏳ 全使用部〜UI一括検証を実行中...</div>';
			}
			try {
				const report = await runAllUiComplianceProbes();
				if (resultsEl) {
					resultsEl.innerHTML = renderComplianceReportHtml(report);
					wireManualCheckProgress(resultsEl, report.total);
				}
			} catch (err) {
				const msg = err instanceof Error ? err.message : String(err);
				if (resultsEl) {
					resultsEl.innerHTML = `<div class="error">❌ 仕様適合検証エラー: ${escapeHtml(msg)}</div>`;
				}
			}
		});

		const bindShioriTestButton = (
			buttonId: string,
			eventName: string,
			label: string,
		) => {
			document.getElementById(buttonId)?.addEventListener("click", async () => {
				const sendShiori = this.app?.ghostController?.sendShioriEvent;
				if (!sendShiori) {
					if (resultsEl) {
						resultsEl.innerHTML = `<div class="info">ℹ️ ${escapeHtml(label)} (${escapeHtml(eventName)}): SHIORIコントローラ未接続（プレビューモード）</div>`;
					}
					return;
				}
				try {
					const res = await sendShiori(eventName, []);
					if (resultsEl) {
						resultsEl.innerHTML = `<div class="info">✅ ${escapeHtml(label)} (${escapeHtml(eventName)}) 応答: <code>${escapeHtml(JSON.stringify(res ?? null))}</code></div>`;
					}
				} catch (err) {
					const msg = err instanceof Error ? err.message : String(err);
					if (resultsEl) {
						resultsEl.innerHTML = `<div class="error">❌ ${escapeHtml(label)} エラー: ${escapeHtml(msg)}</div>`;
					}
				}
			});
		};

		bindShioriTestButton("test-shiori-init", "OnBoot", "SHIORI初期化");
		bindShioriTestButton(
			"test-shiori-request",
			"OnSecondChange",
			"SHIORIリクエスト送信",
		);
		bindShioriTestButton("test-shiori-finalize", "OnClose", "SHIORI終了");

		document
			.getElementById("send-test-message")
			?.addEventListener("click", async () => {
				const input = document.getElementById(
					"test-message",
				) as HTMLInputElement | null;
				const msg = input?.value?.trim() || "hello";
				this.app?.showBalloon?.(msg);
				await this.app?.ghostController?.sendShioriEvent?.("OnCommunicate", [
					"user",
					msg,
				]);
				if (resultsEl) {
					resultsEl.innerHTML = `<div class="info">✅ テストメッセージ送信: <code>${escapeHtml(msg)}</code></div>`;
				}
			});

		document
			.getElementById("test-path-resolve")
			?.addEventListener("click", () => {
				const input = document.getElementById(
					"path-test-input",
				) as HTMLInputElement | null;
				const rawPath = input?.value?.trim() || "../assets/ghost";
				const segments = rawPath.replace(/\\/g, "/").split("/");
				const normalized: string[] = [];
				for (const seg of segments) {
					if (!seg || seg === ".") continue;
					if (
						seg === ".." &&
						normalized.length > 0 &&
						normalized.at(-1) !== ".."
					) {
						normalized.pop();
					} else {
						normalized.push(seg);
					}
				}
				const resolved = normalized.join("/") || ".";
				if (resultsEl) {
					resultsEl.innerHTML = `<div class="info">✅ パス解決結果: <code>${escapeHtml(rawPath)}</code> ➔ <code>${escapeHtml(resolved)}</code></div>`;
				}
			});
	}

	setupSurfaceTestListeners() {
		document
			.getElementById("close-surface-test-btn")
			?.addEventListener("click", () => {
				this.manager.hide();
			});

		const scopeSelect = document.getElementById(
			"surface-test-scope",
		) as HTMLSelectElement | null;
		const idInput = document.getElementById(
			"surface-test-id-input",
		) as HTMLInputElement | null;
		const applyBtn = document.getElementById("surface-test-apply-btn");
		const statusEl = document.getElementById("surface-test-status");
		const groupsEl = document.getElementById("surface-test-groups");

		const surfaceManager = (
			this.app as
				| {
						surfaceManager?: {
							shellManifest?: RawShellManifest | null;
							setSurfaceId?: (id: number, scope?: number) => void;
						};
				  }
				| null
				| undefined
		)?.surfaceManager;
		const manifest = surfaceManager?.shellManifest;

		const applySurface = (surfaceId: number, overrideScopeId?: number) => {
			if (!isSurfaceAllowedByTable(manifest, surfaceId)) {
				if (statusEl) {
					statusEl.textContent = `未定義のため無視: ${surfaceId}`;
				}
				return;
			}
			const scopeId =
				overrideScopeId ??
				(Number.parseInt(scopeSelect?.value ?? "0", 10) || 0);
			if (overrideScopeId !== undefined && scopeSelect) {
				scopeSelect.value = String(overrideScopeId);
			}
			surfaceManager?.setSurfaceId?.(surfaceId, scopeId);
			if (idInput) {
				idInput.value = String(surfaceId);
			}
			if (statusEl) {
				const name = getSurfaceDisplayName(manifest, surfaceId);
				statusEl.textContent = name
					? `表示中: ${surfaceId} (${name})`
					: `表示中: ${surfaceId}`;
			}
		};

		applyBtn?.addEventListener("click", () => {
			const parsed = Number.parseInt(idInput?.value ?? "0", 10);
			if (!Number.isNaN(parsed) && parsed >= 0) {
				applySurface(parsed);
			}
		});

		if (!groupsEl) return;

		const groups = getVisibleSurfaceTableGroups(manifest?.surface_table);
		if (groups.length === 0) {
			groupsEl.innerHTML =
				'<div style="color: #666;">surfacetable.txt のグループ定義がありません。上のID直接指定からテストできます。</div>';
			return;
		}

		groupsEl.innerHTML = "";
		for (const group of groups) {
			const section = document.createElement("div");
			section.style.marginBottom = "10px";

			const title = document.createElement("div");
			title.style.cssText =
				"font-weight: bold; margin-bottom: 4px; color: #333; border-bottom: 1px solid #e0e0e0; padding-bottom: 2px;";
			title.textContent =
				group.scope != null
					? `${group.name ?? ""} (scope:${group.scope})`
					: (group.name ?? "");
			section.appendChild(title);

			const list = document.createElement("div");
			list.style.cssText = "display: flex; flex-wrap: wrap; gap: 4px;";
			for (const entry of group.entries ?? []) {
				if (entry.surface_id === undefined) continue;
				const surfaceId = entry.surface_id;
				const btn = document.createElement("button");
				btn.type = "button";
				btn.style.cssText =
					"padding: 3px 8px; font-size: 11px; border: 1px solid #ccc; border-radius: 3px; background: #fff; cursor: pointer;";
				const displayName = isPartsSurfaceName(entry.name)
					? null
					: (getSurfaceDisplayName(manifest, surfaceId) ??
						(entry.name || null));
				btn.textContent = displayName
					? `${surfaceId}: ${displayName}`
					: String(surfaceId);
				btn.addEventListener("click", () => {
					applySurface(surfaceId, group.scope ?? undefined);
				});
				list.appendChild(btn);
			}
			section.appendChild(list);
			groupsEl.appendChild(section);
		}
	}

	setupScriptLogListeners() {
		const filterEl = document.getElementById(
			"script-log-filter",
		) as HTMLSelectElement | null;
		const listEl = document.getElementById("script-log-list");
		const detailEl = document.getElementById(
			"script-log-detail",
		) as HTMLTextAreaElement | null;
		const maxLinesEl = document.getElementById(
			"script-log-max-lines",
		) as HTMLInputElement | null;
		const countEl = document.getElementById("script-log-count");
		const clearBtn = document.getElementById("script-log-clear-btn");
		const copyBtn = document.getElementById("script-log-copy-btn");
		const saveBtn = document.getElementById("script-log-save-btn");
		const execBtn = document.getElementById("script-log-exec-btn");
		const closeBtn = document.getElementById("close-script-log-btn");
		const catCheckboxes = Array.from(
			document.querySelectorAll?.(".script-log-cat-cb") ?? [],
		) as HTMLInputElement[];

		let selectedLogId: number | null = null;

		const getFilter = (): ScriptLogKind | "all" => {
			const val = filterEl?.value;
			if (
				val === "shiori" ||
				val === "sakura" ||
				val === "error" ||
				val === "network" ||
				val === "update"
			) {
				return val;
			}
			return "all";
		};

		const getEnabledCategories = (): Set<ScriptLogCategory> => {
			if (catCheckboxes.length === 0) {
				return new Set(["Script", "Error", "Network", "Update"]);
			}
			const enabled = new Set<ScriptLogCategory>();
			for (const cb of catCheckboxes) {
				if (cb.checked) {
					enabled.add(cb.value as ScriptLogCategory);
				}
			}
			return enabled;
		};

		const getMaxLines = (): number => {
			const raw = Number.parseInt(maxLinesEl?.value || "50", 10);
			if (!Number.isFinite(raw) || raw < 1) return 50;
			return Math.min(raw, 300);
		};

		const getVisibleLogs = () => {
			const enabledCats = getEnabledCategories();
			const filtered = getScriptLogs(getFilter()).filter((entry) =>
				enabledCats.has(getScriptLogCategory(entry.kind)),
			);
			const maxLines = getMaxLines();
			return filtered.slice(-maxLines);
		};

		const render = () => {
			const logs = getVisibleLogs();
			if (countEl) {
				countEl.textContent = `${logs.length} 件`;
			}
			if (!listEl) return;
			if (logs.length === 0) {
				listEl.innerHTML =
					'<div style="color: #888; padding: 8px;">ログはまだありません。</div>';
				return;
			}
			const rowsHtml = logs
				.slice()
				.reverse()
				.map((entry) => {
					const cat = getScriptLogCategory(entry.kind);
					const isSelected = entry.id === selectedLogId;
					const preview = entry.detail
						? entry.detail.replace(/\r?\n/g, " ")
						: "-";
					return `<tr class="script-log-row${isSelected ? " is-selected" : ""}" data-log-id="${entry.id}">
              <td class="col-time">${escapeHtml(entry.timestamp)}</td>
              <td class="col-ghost">${escapeHtml(entry.ghostName || "-")}</td>
              <td class="col-title">${escapeHtml(entry.title)}</td>
              <td class="col-detail">${escapeHtml(preview)}</td>
              <td class="col-kind">${escapeHtml(cat)}</td>
            </tr>`;
				})
				.join("");
			listEl.innerHTML = `<table class="script-log-table">
          <thead>
            <tr>
              <th class="col-time">時刻</th>
              <th class="col-ghost">ゴースト</th>
              <th class="col-title">イベント</th>
              <th class="col-detail">スクリプト</th>
              <th class="col-kind">種類</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>`;
		};

		listEl?.addEventListener("click", (e) => {
			const target = e.target as HTMLElement | null;
			const row = target?.closest?.("tr[data-log-id]") as HTMLElement | null;
			if (!row) return;
			const id = Number.parseInt(row.dataset.logId || "", 10);
			if (!Number.isFinite(id)) return;
			selectedLogId = id;
			const entry = getVisibleLogs().find((item) => item.id === id);
			if (entry && detailEl) {
				detailEl.value = entry.detail || entry.title;
			}
			render();
		});

		const unsubscribe = subscribeScriptLogs(() => {
			if (!document.getElementById("script-log-list")) {
				unsubscribe();
				return;
			}
			render();
		});

		closeBtn?.addEventListener("click", () => {
			unsubscribe();
			this.manager.hide();
		});
		filterEl?.addEventListener("change", render);
		maxLinesEl?.addEventListener("change", render);
		for (const cb of catCheckboxes) {
			cb.addEventListener("change", render);
		}
		clearBtn?.addEventListener("click", () => {
			selectedLogId = null;
			if (detailEl) detailEl.value = "";
			clearScriptLogs();
		});
		const formatLogsText = () =>
			getVisibleLogs()
				.map(
					(e) =>
						`[${e.timestamp}] [${e.ghostName || "-"}] [${getScriptLogCategory(e.kind)}] ${e.title}${e.detail ? `\n${e.detail}` : ""}`,
				)
				.join("\n");

		copyBtn?.addEventListener("click", () => {
			void copyTextToClipboard(formatLogsText());
		});
		saveBtn?.addEventListener("click", () => {
			const text = formatLogsText();
			const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
			const url = URL.createObjectURL(blob);
			const a = document.createElement("a");
			a.href = url;
			a.download = `nanai-script-log-${Date.now()}.txt`;
			a.click();
			URL.revokeObjectURL(url);
		});
		execBtn?.addEventListener("click", () => {
			const script = detailEl?.value?.trim();
			if (!script) return;
			const player = (
				this.app as { sakuraPlayer?: { play?: (s: string) => unknown } } | null
			)?.sakuraPlayer;
			player?.play?.(script);
		});

		render();
	}
}
