# Data Model: Open Issue Triage & Execution Roadmap

**Feature**: `001-issue-triage-roadmap` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

## 1. Issue Triage Domain Model

### IssueTriageItem

| Field | Type | Required | Description / Validation Rule |
| :---- | :--- | :------- | :---------------------------- |
| `issue_number` | Integer | Yes | 一意な GitHub Issue 番号（全 27 件で重複禁止） |
| `title` | String | Yes | GitHub Issue タイトル |
| `bucket` | Enum | Yes | `done_candidate` / `planned` / `long_term_wait` のいずれか 1 つ |
| `wave` | Enum / Null | Conditional | `bucket == planned` のとき必須（`wave_1` / `wave_2` / `wave_3`） |
| `deferral_kind` | Enum / Null | Conditional | `bucket == long_term_wait` のとき必須（`observation` / `best_effort` / `signing` / `distribution` / `compat_epic`） |
| `target_os` | Array[Enum] | Yes | `windows`, `android`, `common` のいずれか |
| `verification_state` | Enum | Yes | `desktop_verified` / `android_device_pending` / `manual_check_pending` / `unimplemented` |
| `parent_issue` | Integer / Null | No | `#300`（配布親）または `#305`（署名親）などの親 Issue 番号 |
| `resume_trigger` | String / Null | Conditional | `bucket == long_term_wait` のとき必須。再開条件を客観記述 |

### Issue State Transitions

```text
[long_term_wait] --(resume_trigger 充足 / 再現報告)--> [planned (または子 Issue 起票)]
[planned (wave_1..3)] --(仕様更新 → 実装 → 品質ゲート通過)--> [done_candidate]
[done_candidate] --(手動/実機確認 OK)--> [closed]
[done_candidate] --(残課題・差分検出)--> [planned (差分 Issue 化または再分類)]
```

---

## 2. Wave 1〜3 Feature Data Models

### 2.1 `MarkerChromaKeyAsset` (`#315`)

| Field | Type | Description / Validation Rule |
| :---- | :--- | :---------------------------- |
| `marker_kind` | Enum | `sstp_marker` / `online_marker` / `text_marker` |
| `image_path` | String / Null | バルーン定義から解決されたマーカー画像パス |
| `pna_path` | String / Null | 対応する `.pna` アルファマスクパス（存在時はクロマキーより優先） |
| `chroma_key_mode` | Enum | `none`（透過 PNG 既存アルファ維持） / `top_left_pixel`（左上ピクセル透過） / `explicit_rgb` |
| `chroma_key_rgb` | `[u8; 3]` / Null | 明示透過色または左上ピクセル抽出色 |
| `processed_asset_url` | String | 透過処理済みアセット参照（Rust/JS 間で生ビットマップを二重常駐させない） |

### 2.2 `MenuSidebarLayoutSpec` (`#327`)

| Field | Type | Description / Validation Rule |
| :---- | :--- | :---------------------------- |
| `image_natural_width` | Number | 元サイドバー画像の自然幅（`> 0`） |
| `image_natural_height` | Number | 元サイドバー画像の自然高（`> 0`） |
| `container_height` | Number | メニュー本体の実測高さ |
| `fit_mode` | Enum | `preserve_aspect_contain` / `preserve_aspect_crop_aligned`（仕様書準拠、引き伸ばし禁止） |
| `alignment` | Enum | `top` / `bottom` / `center`（`menu.sidebar.alignment` 等の設定に準拠） |

### 2.3 `ShellMenuContext` (`#328`)

| Field | Type | Description / Validation Rule |
| :---- | :--- | :---------------------------- |
| `scope_id` | Integer | メニュー起点キャラクターのスコープ（`0` = 本体、`1` = 相方、など） |
| `shell_id` | String | 現在のシェル識別子 |
| `available_shells` | Array[String] | 切替可能シェル一覧 |
| `background_asset_state` | Enum | `idle` / `preloading` / `ready` / `fallback`（`ready` または読込失敗・`1000ms` 上限超過時の `fallback` になるまで可視化しない） |
| `resolved_background_size` | `{ width: Number, height: Number }` / Null | 表示開始前に確定したメニュー背景画像の自然サイズ・目標ウィンドウサイズ |
| `sync_revision` | Integer | メニュー本体とサブメニュー間の状態同期バージョン（古いイベント・旧シェル背景の上書きを破棄） |

### 2.4 `GracefulQuitSession` (`#317`)

| Field | Type | Description / Validation Rule |
| :---- | :--- | :---------------------------- |
| `state` | Enum | `idle` → `dispatching_on_close` → `waiting_script_end` → `terminating` |
| `reason` | Enum | `user` / `system` / `menu`（`OnClose` Reference0 へ渡す終了理由） |
| `started_at_ms` | Integer | 終了要求開始時刻 |
| `timeout_ms` | Integer | ハング防止用の上限待機時間（既定値 `10000`ms、許容範囲 `5000`〜`30000`ms、タイムアウト時は安全終了） |
| `force_exit_requested` | Boolean | 待機中に再度の終了操作があった場合は即座に `terminating` へ遷移 |

State Transitions:

```text
idle
  └─(メニュー終了要求)→ dispatching_on_close
        ├─(応答空 / SHIORI未応答)→ terminating
        └─(終了スクリプト受信)→ waiting_script_end
              ├─(\- 到達 または 再生完了)→ terminating
              ├─(timeout_ms 超過)→ terminating
              └─(ユーザー強制終了)→ terminating
```

### 2.5 `UtilWindowDragState` (`#316`)

| Field | Type | Description / Validation Rule |
| :---- | :--- | :---------------------------- |
| `window_id` | String | ユーティリティウィンドウ識別子 |
| `is_dragging` | Boolean | ドラッグ中フラグ（`mouseup` / `blur` / `touchcancel` で必ず `false` かつ rAF 解放） |
| `pending_position` | `{ x: Number, y: Number }` / Null | 次フレームで送信する最新座標（`rAF` コアレス用） |
| `in_flight` | Boolean | IPC 移動要求のインフライト制御フラグ |
| `work_area_bounds` | `{ x, y, width, height }` | `monitor.work_area()` と `scaleFactor` に基づく初期配置・迷子防止基準領域 |

### 2.6 `MetainfoDocument` (`#311`)

| Field | Type | Description / Validation Rule |
| :---- | :--- | :---------------------------- |
| `schema_version` | String | `metainfo-standard` 規格バージョン |
| `name` | String / Null | コンテンツ名（`descript.txt` 未定義または優先補完対象） |
| `author` | String / Null | 作者名 |
| `version` | String / Null | バージョン文字列 |
| `license` | String / Null | ライセンス識別子または表記 |
| `homeurl` | String / Null | 配布・更新元 URL |
| `source_priority` | Enum | `metainfo_overlay_on_descript`（非空フィールドは `metainfo` を優先表示し、未定義・空フィールドは既存 `descript.txt` へフォールバック。`descript.txt` 解析自体は破壊しない） |

### 2.7 `AndroidDisplayContinuitySnapshot` (`#295`, `#319`) & `AndroidBackgroundAudioPolicy` (`#324`)

| Entity | Key Fields | Validation / Invariant |
| :----- | :--------- | :--------------------- |
| `AndroidDisplayContinuitySnapshot` | `mode` (`in_app` / `overlay`), `char_positions_ratio` (`[0..1]`), `surface_ids`, `dressup_state`, `active_balloon_text`, `balloon_visible`, `tray_icon_uri`, `in_app_menu_button_source` (`ghost_tray` / `app_default_tray`) | 画面サイズ・向き変化に耐えるため座標はワークエリア比率で引き継ぎ、トレイ画像資産を常駐通知と既存インアプリメニューボタン置き換えの双方で共有。Android ネイティブ側未実装時は `unimplemented_stub` として明示 |
| `AndroidBackgroundAudioPolicy` | `allow_background_audio` (Boolean), `audio_focus_state` (`gain` / `loss_transient` / `loss_duck` / `loss`), `foreground_service_active` (Boolean) | OS オーディオフォーカス喪失時は一時停止・ダッキングし、`onTrimMemory` 時にデコード済み音声バッファを解放 |
