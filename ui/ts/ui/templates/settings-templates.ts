/**
 * 設定・プラグイン用 HTML テンプレート (NAM: 設定 準拠ダイナミックタブ対応)
 */
export const settingsTemplates = {
	"settings-modal-content": `
    <div class="ssp-settings-dialog">
      <div class="ssp-settings-header" style="display: flex; align-items: center; gap: 8px; background: #0078d7; color: white; padding: 4px 36px 4px 8px;">
        <h2 style="font-size: 14px; margin: 0; font-weight: bold;">NAM: 設定</h2>
        <span id="settings-app-version" class="settings-version-tag"></span>
      </div>

      <!-- 設定タブナビゲーション -->
      <div class="ssp-tab-bar" style="display: flex; flex-wrap: wrap; padding: 2px 2px 0 2px; font-size: 11px;">
        <button type="button" class="ssp-tab-btn active" data-tab="general" data-i18n="settings.tab.general" style="padding: 3px 8px; margin-right: 2px; cursor: pointer;">一般</button>
        <button type="button" class="ssp-tab-btn" data-tab="ghost1" style="padding: 3px 8px; margin-right: 2px; cursor: pointer;">ゴースト (1)</button>
        <button type="button" class="ssp-tab-btn" data-tab="ghost2" style="padding: 3px 8px; margin-right: 2px; cursor: pointer;">ゴースト (2)</button>
        <button type="button" class="ssp-tab-btn" data-tab="folder" data-i18n="settings.tab.folder" style="padding: 3px 8px; margin-right: 2px; cursor: pointer;">フォルダ</button>
        <button type="button" class="ssp-tab-btn" data-tab="display" style="padding: 3px 8px; margin-right: 2px; cursor: pointer;">表示</button>
        <button type="button" class="ssp-tab-btn" data-tab="talk-balloon" style="padding: 3px 8px; margin-right: 2px; cursor: pointer;">喋り/バルーン</button>
        <button type="button" class="ssp-tab-btn" data-tab="savedata" style="padding: 3px 8px; margin-right: 2px; cursor: pointer;">セーブデータ</button>
        <button type="button" class="ssp-tab-btn" data-tab="speech" style="padding: 3px 8px; margin-right: 2px; cursor: pointer;">音声認識/合成</button>
        <button type="button" class="ssp-tab-btn" data-tab="network1" style="padding: 3px 8px; margin-right: 2px; cursor: pointer;">接続(1)</button>
        <button type="button" class="ssp-tab-btn" data-tab="network2" style="padding: 3px 8px; margin-right: 2px; cursor: pointer;">接続(2)</button>
        <button type="button" class="ssp-tab-btn" data-tab="mail" style="padding: 3px 8px; margin-right: 2px; cursor: pointer;">メール</button>
        <button type="button" class="ssp-tab-btn" data-tab="ext-app" style="padding: 3px 8px; margin-right: 2px; cursor: pointer;">外部アプリ</button>
        <button type="button" class="ssp-tab-btn" data-tab="im" style="padding: 3px 8px; margin-right: 2px; cursor: pointer;">IM</button>
        <button type="button" class="ssp-tab-btn" data-tab="i18n" data-i18n="settings.tab.i18n" style="padding: 3px 8px; margin-right: 2px; cursor: pointer;">国際化</button>
        <button type="button" class="ssp-tab-btn" data-tab="stream" style="padding: 3px 8px; margin-right: 2px; cursor: pointer;">配信</button>
        <button type="button" class="ssp-tab-btn" id="ssp-tab-btn-experiments" data-tab="experiments" data-i18n="settings.tab.experiments" style="padding: 3px 8px; margin-right: 2px; cursor: pointer;">実験的機能</button>
        <button type="button" class="ssp-tab-btn" id="ssp-tab-btn-dev" data-tab="dev" data-i18n="settings.tab.dev" style="display: none; padding: 3px 8px; cursor: pointer;">開発/その他</button>
      </div>

      <!-- 一般タブコンテンツ -->
      <div class="ssp-tab-content" id="ssp-tab-general" style="padding: 12px; font-size: 12px;">
        <fieldset style="border: 1px solid #ccc; padding: 8px; margin-bottom: 8px;">
          <legend style="font-weight: bold;">一般: NAM全体の設定</legend>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 4px; font-size: 11px;">
            <label><input type="checkbox" id="auto-update-check" checked /> NAMが更新されているか自動でチェックする</label>
            <label><input type="checkbox" id="file-association" checked /> ファイルをNAMに関連づける</label>
            <label><input type="checkbox" id="always-show-uninstall" /> 常にアンインストールメニューを表示</label>
            <label><input type="checkbox" id="always-show-tray-icon" checked /> 常にタスクトレイアイコンを表示</label>
            <label><input type="checkbox" id="show-readme-on-install" checked /> インストール時にREADMEを表示する</label>
            <label><input type="checkbox" id="register-hotkeys" /> ホットキーを登録する</label>
            <label><input type="checkbox" id="show-transparent-status-window" /> 透明ステータス表示ウィンドウを表示する</label>
            <label><input type="checkbox" id="virus-check-enabled" checked /> ウイルスチェックを行う [Win10以降]</label>
            <label><input type="checkbox" id="developer-mode-enabled" /> 開発者用機能を有効にする [使用注意!]</label>
            <label id="autostart-enabled-row" style="display: none;"><input type="checkbox" id="autostart-enabled" /> OS起動時に自動起動する</label>
          </div>
          <div style="margin-top: 8px; display: flex; justify-content: flex-end;">
            <button type="button" id="check-app-update-btn" style="padding: 3px 10px; font-size: 11px; cursor: pointer;">今すぐNAMの更新を確認...</button>
          </div>
        </fieldset>

        <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin-bottom: 8px;">
          <fieldset style="border: 1px solid #ccc; padding: 6px; font-size: 11px;">
            <legend style="font-weight: bold;">ダークモード [NAMの再起動が必要]</legend>
            <label><input type="radio" name="dark-mode-opt" value="auto" checked /> 自動(OS設定)</label><br>
            <label><input type="radio" name="dark-mode-opt" value="dark" /> 常にダーク</label><br>
            <label><input type="radio" name="dark-mode-opt" value="light" /> 常にライト</label>
          </fieldset>

          <fieldset style="border: 1px solid #ccc; padding: 6px; font-size: 11px;">
            <legend style="font-weight: bold;">センサー/位置情報利用</legend>
            <label><input type="radio" name="location-opt" value="auto" checked /> 有効(OS設定)</label><br>
            <label><input type="radio" name="location-opt" value="except-location" /> 位置情報以外</label><br>
            <label><input type="radio" name="location-opt" value="disabled" /> すべて無効</label>
          </fieldset>

          <fieldset style="border: 1px solid #ccc; padding: 6px; font-size: 11px;">
            <legend style="font-weight: bold;">タブレットモード切替</legend>
            <label><input type="radio" name="tablet-mode-opt" value="auto" checked /> 自動(OS設定)</label><br>
            <label><input type="radio" name="tablet-mode-opt" value="enabled" /> 常に有効</label><br>
            <label><input type="radio" name="tablet-mode-opt" value="disabled" /> 常に無効</label>
          </fieldset>
        </div>

        <fieldset style="border: 1px solid #ccc; padding: 8px; font-size: 11px;">
          <legend style="font-weight: bold;">ユーザ情報</legend>
          <div style="display: flex; gap: 12px; align-items: center; margin-bottom: 4px;">
            <span>名前: <input type="text" id="user-name" value="ユーザ" style="width: 100px; padding: 2px;" /></span>
            <span>呼ばれ方: <input type="text" id="user-nickname" value="マスター" style="width: 100px; padding: 2px;" /></span>
            <span>誕生日: <input type="date" id="user-birthday" style="padding: 2px;" /></span>
          </div>
          <div style="display: flex; gap: 12px; align-items: center;">
            <span>性別:</span>
            <label><input type="radio" name="user-gender" value="male" /> 男</label>
            <label><input type="radio" name="user-gender" value="female" /> 女</label>
            <label><input type="radio" name="user-gender" value="none" checked /> 未設定</label>
          </div>
        </fieldset>
      </div>

      <!-- フォルダタブコンテンツ (SSP本物準拠配置) -->
      <div class="ssp-tab-content" id="ssp-tab-folder" style="display: none; padding: 12px; font-size: 11px;">
        <fieldset style="border: 1px solid #ccc; padding: 8px; margin-bottom: 8px;">
          <legend style="font-weight: bold;">読み込みフォルダ設定 (SSP準拠)</legend>
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <span style="min-width: 82px; font-weight: bold;">ゴースト:</span>
              <span id="ssp-folder-summary-ghost" style="flex: 1; color: #555;">1 件</span>
              <button type="button" class="ssp-folder-edit-btn" data-kind="ghost" style="padding: 2px 10px; cursor: pointer;">編集...</button>
              <button type="button" class="ssp-folder-reload-btn" data-kind="ghost" style="padding: 2px 10px; cursor: pointer;">再読込</button>
              <label style="width: 100%; margin-left: 88px; display: flex; align-items: center; gap: 4px;">
                <input type="checkbox" id="ssp-select-ghost-folder-boot" /> 起動時に使用するフォルダを選択する
              </label>
            </div>
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <span style="min-width: 82px; font-weight: bold;">バルーン:</span>
              <span id="ssp-folder-summary-balloon" style="flex: 1; color: #555;">1 件</span>
              <button type="button" class="ssp-folder-edit-btn" data-kind="balloon" style="padding: 2px 10px; cursor: pointer;">編集...</button>
              <button type="button" class="ssp-folder-reload-btn" data-kind="balloon" style="padding: 2px 10px; cursor: pointer;">再読込</button>
              <label style="width: 100%; margin-left: 88px; display: flex; align-items: center; gap: 4px;">
                <input type="checkbox" id="ssp-select-balloon-folder-boot" /> 起動時に使用するフォルダを選択する
              </label>
            </div>
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="min-width: 82px; font-weight: bold;">ヘッドライン:</span>
              <span id="ssp-folder-summary-headline" style="flex: 1; color: #555;">1 件</span>
              <button type="button" class="ssp-folder-edit-btn" data-kind="headline" style="padding: 2px 10px; cursor: pointer;">編集...</button>
              <button type="button" class="ssp-folder-reload-btn" data-kind="headline" style="padding: 2px 10px; cursor: pointer;">再読込</button>
            </div>
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="min-width: 82px; font-weight: bold;">プラグイン:</span>
              <span id="ssp-folder-summary-plugin" style="flex: 1; color: #555;">1 件</span>
              <button type="button" class="ssp-folder-edit-btn" data-kind="plugin" style="padding: 2px 10px; cursor: pointer;">編集...</button>
              <button type="button" class="ssp-folder-reload-btn" data-kind="plugin" style="padding: 2px 10px; cursor: pointer;">再読込</button>
            </div>
          </div>
          <div id="ssp-folder-main-status" style="margin-top: 6px; min-height: 14px; color: #555;"></div>
        </fieldset>

        <!-- フォルダ設定ダイアログ (編集ボタンで展開) -->
        <fieldset id="ssp-folder-editor-dialog" style="display: none; border: 2px solid #3b82f6; padding: 8px; margin-bottom: 8px; background: #f8fafc;">
          <legend id="ssp-folder-editor-title" style="font-weight: bold; color: #1d4ed8;">フォルダ設定</legend>
          <div id="ssp-folder-editor-list" style="max-height: 140px; overflow-y: auto; border: 1px solid #cbd5e1; background: #fff; margin-bottom: 6px; padding: 4px; display: flex; flex-direction: column; gap: 3px;"></div>
          <div style="display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 8px;">
            <button type="button" id="ssp-folder-add-btn" style="padding: 2px 8px; cursor: pointer;">追加</button>
            <button type="button" id="ssp-folder-change-btn" style="padding: 2px 8px; cursor: pointer;">変更</button>
            <button type="button" id="ssp-folder-edit-path-btn" style="padding: 2px 8px; cursor: pointer;">編集</button>
            <button type="button" id="ssp-folder-rename-btn" style="padding: 2px 8px; cursor: pointer;">表示名変更</button>
            <button type="button" id="ssp-folder-delete-btn" style="padding: 2px 8px; cursor: pointer;">削除</button>
            <button type="button" id="ssp-folder-up-btn" style="padding: 2px 8px; cursor: pointer;">▲</button>
            <button type="button" id="ssp-folder-down-btn" style="padding: 2px 8px; cursor: pointer;">▼</button>
          </div>
          <div id="ssp-folder-per-item-options" style="border-top: 1px solid #e2e8f0; padding-top: 6px; margin-bottom: 8px; display: flex; flex-direction: column; gap: 3px;">
            <label><input type="checkbox" id="ssp-folder-opt-exclude-random" /> ランダム切替の対象にしない</label>
            <label class="ssp-folder-ghost-only-opt"><input type="checkbox" id="ssp-folder-opt-no-auto-check" /> ヘッドライン・メール等を自動チェックしない</label>
            <label class="ssp-folder-ghost-only-opt"><input type="checkbox" id="ssp-folder-opt-no-auto-switch" /> 自動切替しない</label>
            <label class="ssp-folder-ghost-only-opt"><input type="checkbox" id="ssp-folder-opt-no-auto-update" /> 起動時に自動更新しない</label>
          </div>
          <div style="display: flex; justify-content: flex-end; gap: 6px;">
            <button type="button" id="ssp-folder-editor-ok-btn" class="primary" style="padding: 2px 12px; cursor: pointer;">OK</button>
            <button type="button" id="ssp-folder-editor-cancel-btn" style="padding: 2px 10px; cursor: pointer;">キャンセル</button>
          </div>
        </fieldset>

        <fieldset style="border: 1px solid #ccc; padding: 8px; margin-bottom: 8px;">
          <legend style="font-weight: bold;">そのほかの設定</legend>
          <label style="display: block; margin-bottom: 6px;">
            <input type="checkbox" id="ssp-select-install-folder" /> インストール時に格納するフォルダを選択する
          </label>
          <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 6px;">
            <span style="min-width: 138px;">一時ファイル保存場所:</span>
            <input type="text" id="ssp-temp-dir-input" style="flex: 1; padding: 3px 6px;" />
            <button type="button" id="ssp-temp-dir-default-btn" style="padding: 2px 8px; cursor: pointer;">標準</button>
            <button type="button" id="ssp-temp-dir-browse-btn" style="padding: 2px 8px; cursor: pointer;">参照...</button>
          </div>
          <div style="display: flex; align-items: center; gap: 6px;">
            <span style="min-width: 138px;">NARファイルダウンロード場所:</span>
            <input type="text" id="ssp-nar-dir-input" style="flex: 1; padding: 3px 6px;" />
            <button type="button" id="ssp-nar-dir-default-btn" style="padding: 2px 8px; cursor: pointer;">標準</button>
            <button type="button" id="ssp-nar-dir-browse-btn" style="padding: 2px 8px; cursor: pointer;">参照...</button>
          </div>
        </fieldset>

        <fieldset style="border: 1px solid #ccc; padding: 8px; margin-bottom: 8px;">
          <legend style="font-weight: bold;">データフォルダ (UserDataRoot) 設定</legend>
          <div style="margin-bottom: 6px; line-height: 1.5;">
            <div>現在のデータフォルダ (<span id="data-root-mode">取得中...</span>):</div>
            <div id="data-root-current" style="padding: 4px 6px; background: #f5f5f5; border: 1px solid #ddd; word-break: break-all; margin-top: 2px;">取得中...</div>
          </div>
          <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 6px;">
            <input type="text" id="data-root-custom-input" placeholder="任意の保存先フォルダ (例: D:NanaiData, %USERPROFILE%NanaiData)" style="flex: 1; padding: 3px 6px;" />
            <button type="button" id="browse-data-root-btn" style="padding: 3px 10px; cursor: pointer;">参照...</button>
          </div>
          <label style="display: block; margin-bottom: 8px;">
            <input type="checkbox" id="migrate-data-root-check" checked /> 切り替え時に既存のゴースト・バルーン・設定を新しいフォルダへ移動する
          </label>
          <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
            <button type="button" id="apply-data-root-btn" class="primary" style="padding: 3px 12px; cursor: pointer;">データフォルダを変更</button>
            <button type="button" id="reset-data-root-btn" style="padding: 3px 10px; cursor: pointer;">標準に戻す</button>
            <button type="button" id="migrate-from-folder-btn" style="padding: 3px 10px; cursor: pointer;">別フォルダから移行...</button>
            <button type="button" id="open-data-root-btn" style="padding: 3px 10px; cursor: pointer;">エクスプローラーで開く</button>
          </div>
          <div id="data-root-status" style="margin-top: 6px; min-height: 16px;"></div>
        </fieldset>

        <fieldset style="border: 1px solid #ccc; padding: 8px; margin-bottom: 8px;">
          <legend style="font-weight: bold;">追加読み込みフォルダ (複数フォルダ同時スキャン)</legend>
          <div style="margin-bottom: 6px; color: #555;">
            別ドライブや SSP のフォルダ等を追加すると、ゴースト・バルーン・プラグイン・ヘッドラインを同時に読み込みます。
          </div>
          <div id="extra-data-roots-list" style="display: flex; flex-direction: column; gap: 4px; margin-bottom: 6px;"></div>
          <div style="display: flex; align-items: center; gap: 6px;">
            <input type="text" id="extra-data-root-input" placeholder="追加フォルダ (例: D:SSP または E:MyGhosts)" style="flex: 1; padding: 3px 6px;" />
            <button type="button" id="browse-extra-data-root-btn" style="padding: 3px 10px; cursor: pointer;">参照...</button>
            <button type="button" id="add-extra-data-root-btn" class="primary" style="padding: 3px 12px; cursor: pointer;">追加</button>
          </div>
          <div id="extra-data-roots-status" style="margin-top: 6px; min-height: 16px;"></div>
        </fieldset>

        <fieldset style="border: 1px solid #ccc; padding: 8px; margin-bottom: 8px;">
          <legend style="font-weight: bold;">設定スロット（プロファイル）切り替え・バックアップ</legend>
          <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 6px;">
            <select id="profile-slot-select" style="flex: 1; padding: 3px 6px;"></select>
            <button type="button" id="switch-profile-slot-btn" class="primary" style="padding: 3px 10px; cursor: pointer;">切り替え</button>
            <button type="button" id="restore-profile-backup-btn" style="padding: 3px 10px; cursor: pointer;">.bak 復元</button>
            <button type="button" id="delete-profile-slot-btn" style="padding: 3px 10px; cursor: pointer;">削除</button>
          </div>
          <div style="display: flex; align-items: center; gap: 6px;">
            <input type="text" id="new-profile-slot-input" placeholder="新規スロット名 (例: android-sync / ssp-imported)" style="flex: 1; padding: 3px 6px;" />
            <button type="button" id="create-profile-slot-btn" style="padding: 3px 10px; cursor: pointer;">複製して作成</button>
          </div>
        </fieldset>

        <fieldset style="border: 1px solid #ccc; padding: 8px;">
          <legend style="font-weight: bold;">設定の移植（ZIP / SSP 相互変換）</legend>
          <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 6px;">
            <button type="button" id="export-profile-zip-btn" style="padding: 3px 10px; cursor: pointer;">NAM 設定 ZIP エクスポート</button>
            <button type="button" id="import-profile-zip-btn" style="padding: 3px 10px; cursor: pointer;">NAM 設定 ZIP インポート</button>
            <button type="button" id="import-ssp-settings-btn" style="padding: 3px 10px; cursor: pointer;">SSP フォルダから取り込み</button>
            <button type="button" id="export-ssp-settings-btn" style="padding: 3px 10px; cursor: pointer;">SSP 形式で書き出し</button>
            <button type="button" id="export-ghost-ssg-btn" style="padding: 3px 10px; cursor: pointer;">セーブ共有 (.ssg) 書き出し</button>
            <button type="button" id="import-ghost-ssg-btn" style="padding: 3px 10px; cursor: pointer;">セーブ共有 (.ssg) 取り込み</button>
            <button type="button" id="sync-ghost-ssg-btn" style="padding: 3px 10px; cursor: pointer;">セーブ共有 (.ssg) フォルダ同期</button>
          </div>
          <div id="profile-slot-status" style="min-height: 16px;"></div>
        </fieldset>
      </div>

      <!-- 喋り/バルーンタブコンテンツ (SSP準拠) -->
      <div class="ssp-tab-content" id="ssp-tab-talk-balloon" style="display: none; padding: 12px; font-size: 11px; max-height: 420px; overflow-y: auto;">
        <fieldset style="border: 1px solid #ccc; padding: 8px; margin-bottom: 8px;">
          <legend style="font-weight: bold;">メッセージスピード・文字送り</legend>
          <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
            <label for="balloon-type-speed" style="min-width: 120px;">メッセージスピード:</label>
            <span>速い</span>
            <input type="range" id="balloon-type-speed" min="0" max="200" step="5" value="40" style="flex: 1;" />
            <span>遅い</span>
            <span id="balloon-type-speed-label" style="min-width: 78px; text-align: right;">40 ms/文字</span>
          </div>
          <div style="color: #555; font-size: 10px;">
            1文字ごとの表示間隔を設定します（0 ms で即時一括表示）。ゴースト側の <code>_q</code> / <code>![set,balloonwait,...]</code> 指定にも連動します。
          </div>
        </fieldset>

        <fieldset style="border: 1px solid #ccc; padding: 8px; margin-bottom: 8px;">
          <legend style="font-weight: bold;">タイムアウト設定</legend>
          <div style="display: flex; gap: 16px; flex-wrap: wrap; align-items: center;">
            <label>喋りタイムアウト (秒): <input type="number" id="balloon-timeout-sec" min="0" max="600" value="15" style="width: 64px; padding: 2px;" /></label>
            <label>選択肢タイムアウト (秒): <input type="number" id="choice-timeout-sec" min="0" max="600" value="30" style="width: 64px; padding: 2px;" /></label>
          </div>
        </fieldset>

        <fieldset style="border: 1px solid #ccc; padding: 8px;">
          <legend style="font-weight: bold;">早送りキー</legend>
          <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
            <label><input type="checkbox" id="fast-forward-enabled" checked /> 早送りキーを有効にする</label>
            <label>キー:
              <select id="fast-forward-key" style="padding: 2px 4px; font-size: 11px;">
                <option value="Control" selected>Ctrl</option>
                <option value="Shift">Shift</option>
                <option value="Alt">Alt</option>
              </select>
            </label>
          </div>
        </fieldset>
      </div>

      <!-- 開発/その他タブコンテンツ (SSP本物互換) -->
      <div class="ssp-tab-content" id="ssp-tab-dev" style="display: none; padding: 12px; font-size: 11px; max-height: 420px; overflow-y: auto;">
        <div style="font-weight: bold; margin-bottom: 6px;">開発/その他: 開発用やその他細かい設定</div>

        <!-- FMO / ドロップ / 更新属性 -->
        <fieldset style="border: 1px solid #ccc; padding: 6px; margin-bottom: 6px;">
          <legend style="font-weight: bold;">FMO・ファイル更新操作</legend>
          <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 4px;">
            <label><input type="checkbox" id="change-fmo-name" /> FMO名を変更する</label>
            <span>名前: <input type="text" id="fmo-name-input" value="Sakura" style="width: 90px; padding: 2px;" /></span>
          </div>
          <div style="display: flex; flex-direction: column; gap: 3px;">
            <label><input type="checkbox" id="drop-make-nar" /> フォルダをドロップした際に更新ファイルやNARを作成</label>
            <label><input type="checkbox" id="keep-old-update-files" /> ネットワーク更新時に旧ファイルを残す</label>
            <label><input type="checkbox" id="ignore-readonly-files" checked /> 読み取り専用属性ファイルは更新対象にしない</label>
            <label><input type="checkbox" id="hide-missing-surface" /> サーフィスが存在しない時に非表示とする</label>
          </div>
        </fieldset>

        <!-- 互換性・システム制御 -->
        <fieldset style="border: 1px solid #ccc; padding: 6px; margin-bottom: 6px;">
          <legend style="font-weight: bold;">互換性・起動ロック</legend>
          <div style="display: flex; flex-direction: column; gap: 3px;">
            <label><input type="checkbox" id="fake-materia-mutex" /> Materiaが起動しているように見せかける ("sakura" Mutex)</label>
            <label><input type="checkbox" id="suppress-vanish" /> Vanish (アンインストール)実行を抑制</label>
            <label><input type="checkbox" id="unlock-multiple-instance" style="accent-color: #d32f2f;" /> 複数起動ロックを解除(危険)</label>
            <label><input type="checkbox" id="use-vcs-for-update" /> 利用可能な場合は更新にバージョン管理ツールを使う</label>
          </div>
        </fieldset>

        <!-- エラー・デバッグ通知 -->
        <fieldset style="border: 1px solid #ccc; padding: 6px; margin-bottom: 6px;">
          <legend style="font-weight: bold;">エラー・例外処理</legend>
          <div style="display: flex; flex-direction: column; gap: 3px;">
            <label><input type="checkbox" id="notify-warning-error" checked /> Warning レベル以上のエラー発生を通知</label>
            <label><input type="checkbox" id="use-exception-handler" checked /> 例外ハンドラを使う</label>
            <label><input type="checkbox" id="include-beta-on-autoupdate" /> 自動更新の際にテスト版も対象にする</label>
          </div>
        </fieldset>

        <!-- 更新定義ファイル -->
        <fieldset style="border: 1px solid #ccc; padding: 6px; margin-bottom: 6px;">
          <legend style="font-weight: bold;">更新定義ファイル</legend>
          <div style="display: flex; flex-direction: column; gap: 3px;">
            <label><input type="checkbox" id="make-updates2-dau" checked /> updates2.dauを作成</label>
            <label><input type="checkbox" id="make-updates-txt" checked /> updates.txtを作成</label>
            <label><input type="checkbox" id="always-utf8-charset" /> 常にUTF-8文字コードを使用する(互換性に問題あり)</label>
            <label><input type="checkbox" id="cache-hash-calculation" checked /> ファイルのハッシュ値計算処理キャッシュ</label>
          </div>
        </fieldset>

        <!-- NAR作成位置 -->
        <fieldset style="border: 1px solid #ccc; padding: 6px;">
          <legend style="font-weight: bold;">NAR作成位置</legend>
          <div style="display: flex; flex-direction: column; gap: 3px;">
            <label><input type="radio" name="nar-location-opt" value="ask" checked /> 毎回指定</label>
            <label><input type="radio" name="nar-location-opt" value="same" /> フォルダと同じ</label>
            <div style="display: flex; align-items: center; gap: 4px;">
              <label><input type="radio" name="nar-location-opt" value="custom" /> 指定したフォルダ</label>
              <input type="text" id="nar-custom-dir-path" placeholder="C:\\path\\to\\dir" style="flex: 1; padding: 2px;" />
              <button type="button" id="browse-nar-dir-btn" style="padding: 2px 8px;">参照...</button>
            </div>
          </div>
        </fieldset>
      </div>

      <!-- 国際化タブコンテンツ (SSP本物互換) -->
      <div class="ssp-tab-content" id="ssp-tab-i18n" style="display: none; padding: 12px; font-size: 11px; max-height: 420px; overflow-y: auto;">
        <div style="font-weight: bold; margin-bottom: 6px;" data-i18n="settings.i18n.heading">国際化: 言語・省略時の文字コード設定 (SSP 準拠)</div>

        <fieldset style="border: 1px solid #ccc; padding: 6px; margin-bottom: 6px;">
          <legend style="font-weight: bold;" data-i18n="settings.i18n.uiLanguageLegend">表示言語 (UI Language)</legend>
          <div style="display: flex; align-items: center; gap: 8px;">
            <span data-i18n="settings.i18n.uiLanguageLabel">アプリの表示言語:</span>
            <select id="ui-language-select" style="padding: 2px 4px; font-size: 11px;">
              <option value="auto" data-i18n="settings.i18n.langAuto" selected>自動 (OS言語に追従)</option>
              <option value="ja" data-i18n="settings.i18n.langJa">日本語 (Japanese)</option>
              <option value="en" data-i18n="settings.i18n.langEn">English (英語)</option>
            </select>
          </div>
        </fieldset>

        <fieldset style="border: 1px solid #ccc; padding: 6px; margin-bottom: 6px;">
          <legend style="font-weight: bold;" data-i18n="settings.i18n.charsetLegend">省略時の文字コード (readme / descript.txt 未指定時)</legend>
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <label><input type="checkbox" id="always-utf8-charset-i18n" /> <span data-i18n="settings.i18n.alwaysUtf8">常にUTF-8文字コードを使用する (OSの標準設定を上書き)</span></label>
            <div style="display: flex; align-items: center; gap: 8px;">
              <span data-i18n="settings.i18n.defaultCharset">省略時の文字コード (readme/descript):</span>
              <select id="default-readme-charset-select" style="padding: 2px 4px; font-size: 11px;">
                <option value="auto" selected>OSの標準設定 (システムロケール)</option>
                <option value="Shift_JIS">Shift_JIS (CP932)</option>
                <option value="UTF-8">UTF-8</option>
                <option value="EUC-JP">EUC-JP</option>
                <option value="GBK">GBK / GB2312 (簡体字中国語)</option>
                <option value="Big5">Big5 (繁体字中国語)</option>
                <option value="EUC-KR">EUC-KR (韓国語)</option>
              </select>
            </div>
          </div>
        </fieldset>
      </div>

      <!-- 実験的機能 (Experiments / Flags) タブコンテンツ -->
      <div class="ssp-tab-content" id="ssp-tab-experiments" style="display: none; padding: 12px; font-size: 11px; max-height: 420px; overflow-y: auto;">
        <div class="experiments-banner">
          <strong>⚠️ Experiments / Flags（実験的機能の詳細設定）</strong>
          <p>開発中・検証用の機能フラグを個別に切り替えられます。動作が不安定になった場合は「すべて初期値に戻す」でリセットしてください。</p>
        </div>
        <div class="experiments-toolbar">
          <input type="search" id="experiments-search-input" class="experiments-search-input" placeholder="フラグ名・ID・説明で検索 (例: balloon, shiori, overlay)" />
          <select id="experiments-category-filter" class="experiments-category-filter">
            <option value="all" selected>すべてのカテゴリ</option>
            <option value="rendering">描画・バルーン</option>
            <option value="shiori">SHIORI・スクリプト</option>
            <option value="window">ウィンドウ・UI</option>
            <option value="android">Android</option>
            <option value="diagnostics">診断・デバッグ</option>
          </select>
          <button type="button" id="experiments-reset-all-btn" class="experiments-reset-btn">すべて初期値に戻す</button>
        </div>
        <div class="experiments-status-row">
          <span id="experiments-count-badge"></span>
        </div>
        <div id="experiments-flags-list" class="experiments-list"></div>
      </div>

      <div class="ssp-settings-footer" style="padding: 8px 12px; display: flex; justify-content: space-between; align-items: center; font-size: 11px;">
        <span class="ssp-settings-footer-note" data-i18n="settings.footer.note">一部の設定を除き、変更はすぐに反映されます。</span>
        <div>
          <button type="button" id="config-help-btn" data-i18n="settings.footer.help" style="padding: 4px 12px; margin-right: 4px;">ヘルプ(<u>H</u>)</button>
          <button type="button" id="save-settings-btn" data-i18n="settings.footer.ok" class="primary" style="padding: 4px 16px; margin-right: 4px;">OK</button>
          <button type="button" id="close-settings-btn" data-i18n="settings.footer.close" style="padding: 4px 12px;">閉じる(<u>C</u>)</button>
        </div>
      </div>
    </div>
  `,

	"plugins-modal-content": `
    <h2 data-i18n="modal.plugins.title">🧩 プラグイン エクスプローラ</h2>
    <div class="explorer-toolbar">
      <button type="button" id="plugin-explorer-refresh-btn" data-i18n="modal.explorer.refresh">再読み込み</button>
      <input type="search" id="plugin-explorer-search" placeholder="プラグイン名・作者・説明を検索" />
    </div>
    <div class="explorer-table-wrap">
      <table class="explorer-table" id="plugin-explorer-table">
        <thead><tr>
          <th data-sort="name">名前</th><th data-sort="kind">種別</th>
          <th data-sort="version">バージョン</th><th data-sort="craftman">作者</th>
          <th data-sort="enabled">状態</th><th data-sort="summary">説明 / パス</th>
        </tr></thead>
        <tbody id="plugin-explorer-rows"></tbody>
      </table>
    </div>
    <div class="explorer-footer">
      <span id="plugin-explorer-status"></span>
      <button type="button" id="open-plugins-explorer-btn" data-i18n="modal.plugins.openFolder">📂 フォルダを開く</button>
      <button type="button" class="primary" id="toggle-plugin-explorer-btn" data-i18n="modal.plugins.toggle">有効 / 無効切替</button>
    </div>
  `,

	"script-input-modal-content": `
    <h2 data-i18n="modal.scriptInput.title">⌨️ スクリプト入力 (SakuraScript)</h2>
    <div class="form-section">
      <label for="script-input-textarea" class="form-label" data-i18n="modal.scriptInput.label">実行する SakuraScript:</label>
      <textarea id="script-input-textarea" rows="5" style="width: 100%; box-sizing: border-box; font-family: monospace; padding: 6px;" placeholder="\\0\\s[0]こんにちは！\\e"></textarea>
    </div>
    <div class="form-section" style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
      <button type="button" id="execute-script-input-btn" class="primary" data-i18n="modal.scriptInput.exec">実行</button>
      <button type="button" id="clear-script-input-btn" data-i18n="modal.scriptInput.clear">クリア</button>
      <button type="button" id="sample-script-input-btn" data-i18n="modal.scriptInput.sample">サンプル挿入</button>
    </div>
    <div id="script-input-status" style="margin-top: 6px; font-size: 11px;"></div>
  `,

	"scale-other-modal-content": `
    <h2 id="scale-other-title">倍率設定</h2>
    <div class="form-section">
      <span class="form-label" id="scale-other-label">倍率:</span>
      <p style="font-size: 12px; margin: 4px 0;">Default = 100%</p>
    </div>
    <div class="form-section">
      <label for="scale-x-input">X =</label>
      <input type="number" id="scale-x-input" value="100" min="10" max="1000" style="width: 80px; padding: 4px;" /> %
    </div>
    <div class="form-section">
      <label for="scale-y-input">Y =</label>
      <input type="number" id="scale-y-input" value="100" min="10" max="1000" style="width: 80px; padding: 4px;" /> %
    </div>
    <div class="form-section">
      <label>
        <input type="checkbox" id="scale-xy-lock" checked /> X=Y
      </label>
    </div>
    <div class="form-section" style="text-align: right; margin-top: 16px;">
      <button type="button" id="scale-other-ok-btn" class="primary" style="margin-right: 8px;">OK</button>
      <button type="button" id="scale-other-cancel-btn">キャンセル</button>
    </div>
  `,
};
