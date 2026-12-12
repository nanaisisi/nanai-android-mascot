/**
 * @file main.ts
 * @brief Nanai Android Mascot メインアプリケーションエントリーポイント (UKADOC / SSP仕様準拠)
 */
import { NanaiAndroidMascotApp } from "./ts/core/app/lifecycle.js";
import { registerAppFactories } from "./ts/core/events/app-bridge.js";
import "./ts/ghost/balloon-choice-dispatch.js";
import "./ts/ghost/balloon-window/theme.js";
import { GhostController } from "./ts/ghost/ghost.js";
import { SakuraCommandHandler } from "./ts/ghost/sakura-command-handler.js";
import { SakuraScriptPlayer } from "./ts/ghost/sakura-script.js";
import "./ts/surface/ghost-surface/ghost-surface-dom.js";
import { InteractionManager } from "./ts/surface/interaction.js";
import { SurfaceManager } from "./ts/surface/surface-manager.js";
import { menuMethods } from "./ts/ui/app-menu.js";
import "./ts/ui/balloon-context-menu.js";
import "./ts/ui/command-palette.js";
import "./ts/ui/dev-palette.js";
import { ModalManager } from "./ts/ui/modal/modal.js";
import { ModalDialogController } from "./ts/ui/renderers/modal-dialog-controller.js";

registerAppFactories({
	createGhostController: (app) =>
		new GhostController(
			app as unknown as ConstructorParameters<typeof GhostController>[0],
		) as unknown as ReturnType<
			Parameters<typeof registerAppFactories>[0]["createGhostController"]
		>,
	createSakuraPlayer: (app) =>
		new SakuraScriptPlayer("", app) as unknown as ReturnType<
			Parameters<typeof registerAppFactories>[0]["createSakuraPlayer"]
		>,
	createSakuraCommandHandler: (player) =>
		new SakuraCommandHandler(
			player as ConstructorParameters<typeof SakuraCommandHandler>[0],
		),
	createInteractionManager: (app) =>
		new InteractionManager(
			app as unknown as ConstructorParameters<typeof InteractionManager>[0],
		) as unknown as ReturnType<
			Parameters<typeof registerAppFactories>[0]["createInteractionManager"]
		>,
	createSurfaceManager: () =>
		new SurfaceManager() as unknown as ReturnType<
			Parameters<typeof registerAppFactories>[0]["createSurfaceManager"]
		>,
	createModalManager: (app) =>
		new ModalManager(
			app as unknown as ConstructorParameters<typeof ModalManager>[0],
		) as unknown as ReturnType<
			Parameters<typeof registerAppFactories>[0]["createModalManager"]
		>,
	createModalDialogController: (app, player) =>
		new ModalDialogController({
			app: app as ConstructorParameters<
				typeof ModalDialogController
			>[0] extends {
				app?: infer A;
			}
				? A
				: never,
			player: player as ConstructorParameters<
				typeof ModalDialogController
			>[0] extends {
				player?: infer P;
			}
				? P
				: never,
		}),
});

Object.assign(NanaiAndroidMascotApp.prototype, menuMethods);

export * from "./ts/core/app/types.js";
export { NanaiAndroidMascotApp };

declare global {
	var mascotApp: NanaiAndroidMascotApp | undefined;
}

if (typeof window !== "undefined") {
	try {
		const appInstance = new NanaiAndroidMascotApp();
		(window as unknown as { app: NanaiAndroidMascotApp }).app = appInstance;
		(globalThis as unknown as { mascotApp: NanaiAndroidMascotApp }).mascotApp =
			appInstance;
		console.log("✨ [main.ts] NanaiAndroidMascotApp successfully instantiated");
	} catch (err) {
		console.error(
			"💥 [main.ts] Failed to instantiate NanaiAndroidMascotApp:",
			err,
		);
	}
}
