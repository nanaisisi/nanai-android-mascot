/**
 * スキャン・テスト・デバッグ用 HTML テンプレート
 */
export const systemTemplates = {
	"scan-modal-content": `
    <h2>🔍 スキャンと検出</h2>
    <div class="form-section">
      <span class="form-label">スキャン対象:</span>
      <input type="text" id="scan-path" value="assets/" />
      <button type="button" id="start-scan-btn">スキャン開始</button>
    </div>
    <div class="form-section">
      <span class="form-label">スキャン結果:</span>
      <div class="scan-results" id="scan-results">
        <div class="info">
          スキャンボタンを押してファイルを検出してください。
        </div>
      </div>
    </div>
    <div class="form-section">
      <span class="form-label">デバッグ情報:</span>
      <div class="debug-info" id="scan-debug-info">
        <div class="info">スキャン時のデバッグ情報がここに表示されます。</div>
      </div>
    </div>
  `,

	"test-modal-content": `
    <h2>🧪 テスト機能</h2>
    <div class="form-section">
      <span class="form-label">SHIORI テスト:</span>
      <div class="test-controls">
        <button type="button" id="test-shiori-init">SHIORI初期化</button>
        <button type="button" id="test-shiori-request">リクエスト送信</button>
        <button type="button" id="test-shiori-finalize">SHIORI終了</button>
      </div>
    </div>
    <div class="form-section">
      <span class="form-label">テストメッセージ:</span>
      <input
        type="text"
        id="test-message"
        value="hello"
        placeholder="テストメッセージ"
      />
      <button type="button" id="send-test-message">メッセージ送信</button>
    </div>
    <div class="form-section">
      <span class="form-label">パステスト:</span>
      <div class="path-test-controls">
        <input
          type="text"
          id="path-test-input"
          value="../assets/ghost"
          placeholder="テストパス"
        />
        <button type="button" id="test-path-resolve">パス解決テスト</button>
      </div>
    </div>
    <div class="form-section">
      <span class="form-label">📋 仕様適合・全使用部〜UI半自動検証:</span>
      <div class="test-controls">
        <button type="button" id="run-spec-compliance-btn" class="primary">
          全使用部〜UI一括検証を実行
        </button>
      </div>
    </div>
    <div class="form-section">
      <span class="form-label">テスト結果:</span>
      <div class="test-results" id="test-results">
        <div class="info">テストボタンを押して結果を確認してください。</div>
      </div>
    </div>
  `,

	"debug-modal-content": `
    <h2>🐛 デバッグ情報</h2>
    <div class="form-section">
      <span class="form-label">システム情報:</span>
      <div class="debug-info" id="system-info">
        <div class="info-item">OS: <span id="os-info">取得中...</span></div>
        <div class="info-item">
          アプリバージョン: <span id="app-version">取得中...</span>
        </div>
        <div class="info-item">
          Tauri バージョン: <span id="tauri-version">取得中...</span>
        </div>
      </div>
    </div>
    <div class="form-section">
      <span class="form-label">ログレベル:</span>
      <select id="log-level">
        <option value="trace">詳細</option>
        <option value="debug" selected>デバッグ</option>
        <option value="info">情報</option>
        <option value="warn">警告</option>
        <option value="error">エラー</option>
      </select>
      <button type="button" id="apply-log-level">適用</button>
    </div>
    <div class="form-section">
      <span class="form-label">ログ出力:</span>
      <div class="log-output" id="log-output">
        <div class="log-entry info">デバッグログがここに表示されます。</div>
      </div>
      <div class="log-controls">
        <button type="button" id="clear-logs">ログクリア</button>
        <button type="button" id="export-logs">ログエクスポート</button>
      </div>
    </div>
  `,
	"surface-test-modal-content": `
    <div class="ssp-settings-dialog">
      <div class="ssp-settings-header" style="display: flex; justify-content: space-between; align-items: center; background: #0078d7; color: white; padding: 4px 8px;">
        <h2 style="font-size: 14px; margin: 0; font-weight: bold;">サーフィステスト</h2>
        <button type="button" id="close-surface-test-btn" style="background: transparent; border: none; color: white; cursor: pointer; font-size: 13px;">✖</button>
      </div>
      <div class="form-section" style="padding: 10px; font-size: 12px;">
        <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap;">
          <label for="surface-test-scope">スコープ:</label>
          <select id="surface-test-scope">
            <option value="0">0 (本体)</option>
            <option value="1">1 (うにゅう)</option>
          </select>
          <label for="surface-test-id-input">ID直接指定:</label>
          <input type="number" id="surface-test-id-input" min="0" value="0" style="width: 72px;" />
          <button type="button" id="surface-test-apply-btn" class="primary">表示</button>
          <span id="surface-test-status" style="color: #555; font-size: 11px;"></span>
        </div>
        <div id="surface-test-groups" style="max-height: 340px; overflow-y: auto; border: 1px solid #ddd; padding: 8px; background: #fafafa;"></div>
      </div>
    </div>
  `,
	"script-log-modal-content": `
    <div class="ssp-settings-dialog script-log-dialog">
      <div class="ssp-settings-header" style="display: flex; justify-content: space-between; align-items: center; background: #0078d7; color: white; padding: 4px 8px;">
        <h2 style="font-size: 14px; margin: 0; font-weight: bold;">ログ表示</h2>
        <button type="button" id="close-script-log-btn" style="background: transparent; border: none; color: white; cursor: pointer; font-size: 13px;">✖</button>
      </div>
      <div class="form-section" style="padding: 10px; font-size: 12px;">
        <div id="script-log-list" class="script-log-list"></div>
        <textarea id="script-log-detail" class="script-log-detail" rows="3" placeholder="選択したログの全文、または実行したいさくらスクリプトを入力..."></textarea>
        <div class="script-log-controls">
          <label for="script-log-max-lines">ログ行数:</label>
          <input type="number" id="script-log-max-lines" min="10" max="300" value="50" style="width: 60px; padding: 2px 4px;" />
          <button type="button" id="script-log-clear-btn">消去</button>
          <button type="button" id="script-log-copy-btn">コピー</button>
          <button type="button" id="script-log-save-btn">保存...</button>
          <button type="button" id="script-log-exec-btn" class="primary">実行</button>
          <span id="script-log-count" style="font-size: 11px; margin-left: auto;">0 件</span>
        </div>
        <div class="script-log-categories">
          <label><input type="checkbox" class="script-log-cat-cb" value="Script" checked /> Script</label>
          <label><input type="checkbox" class="script-log-cat-cb" value="Error" checked /> Error</label>
          <label><input type="checkbox" class="script-log-cat-cb" value="Network" checked /> Network</label>
          <label><input type="checkbox" class="script-log-cat-cb" value="Update" checked /> Update</label>
          <label for="script-log-filter" style="margin-left: auto;">種別:</label>
          <select id="script-log-filter">
            <option value="all">すべて</option>
            <option value="shiori">SHIORI</option>
            <option value="sakura">さくらスクリプト</option>
            <option value="error">エラー</option>
            <option value="network">Network</option>
            <option value="update">Update</option>
          </select>
        </div>
      </div>
    </div>
  `,
};
