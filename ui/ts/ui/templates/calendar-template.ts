export const calendarTemplates = {
	"calendar-modal-content": `
    <div class="calendar-window" id="calendar-window" data-skin="default">
      <div class="calendar-stage" id="calendar-stage" title="右クリックでメニュー / ドラッグで移動">
        <canvas id="calendar-canvas" class="calendar-canvas" width="300" height="240"></canvas>
      </div>

      <div class="calendar-schedule-section" id="calendar-schedule-section" hidden>
        <div class="calendar-schedule-header">
          <span id="calendar-selected-date-label"></span>
          <span class="calendar-status-text" id="calendar-status-text"></span>
          <button type="button" class="calendar-icon-btn" id="calendar-schedule-close" title="閉じる" aria-label="閉じる">✕</button>
        </div>
        <div class="calendar-schedule-list" id="calendar-schedule-list"></div>

        <form class="calendar-editor-form" id="calendar-editor-form" hidden>
          <input type="time" id="calendar-edit-time" class="calendar-input" value="12:00" />
          <input type="text" id="calendar-edit-title" class="calendar-input" placeholder="予定のタイトル" required />
          <input type="text" id="calendar-edit-memo" class="calendar-input" placeholder="メモ（任意）" />
          <div class="calendar-editor-actions">
            <button type="submit" class="btn-primary">保存</button>
            <button type="button" class="btn-secondary" id="calendar-edit-cancel">キャンセル</button>
          </div>
        </form>
      </div>

      <div class="calendar-context-menu" id="calendar-context-menu" hidden></div>
    </div>
  `,
};
