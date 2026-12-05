/**
 * @file wasm-types.ts
 * @brief WASM C-ABI 輸出関数および各種ドメインオブジェクトの型定義（自動生成された nam_wasm.d.ts から再エクスポート）
 */

export type {
	AnimationDefinition,
	AnimationPattern,
	AnimationState,
	BalloonLayoutResult,
	DescriptManifest,
	SakuraToken,
	SstpRequest,
	SurfaceCompositionPlan,
	SurfaceElement,
	TextLayoutLine,
	ValidRectLayoutResult,
} from "./pkg/nam_wasm.js";

export type NanaiCoreWasmExports = import("./pkg/nam_wasm.js").InitOutput;
