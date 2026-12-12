export const calendarTemplates = {
	"calendar-modal-content": `
    <div class="calendar-window" id="calendar-window" data-skin="default">
      <div class="calendar-titlebar" id="calendar-drag-handle">
        <div class="calendar-brand">
          <span class="calendar-brand-ssp">SSP</span>
          <span class="calendar-brand-sub">LightSpeed MATERIA-Compatib</span>
        </div>
        <div class="calendar-titlebar-meta">
          <button type="button" class="calendar-icon-btn" data-cal-action="prev-month" title="前月(P)">◀</button>
          <span class="calendar-month-label" id="calendar-month-label"></span>
          <button type="button" class="calendar-icon-btn" data-cal-action="next-month" title="次月(N)">▶</button>
          <button type="button" class="calendar-icon-btn" data-cal-action="this-month" title="今月(H)">今月</button>
          <button type="button" class="calendar-icon-btn" id="calendar-menu-open-btn" title="メニュー">☰</button>
          <button type="button" class="calendar-icon-btn" id="calendar-close-top" title="閉じる(X)" aria-label="閉じる">✕</button>
        </div>
      </div>

      <div class="calendar-body" id="calendar-body">
        <div class="calendar-weekdays">
          <span class="cal-sun">日</span><span>月</span><span>火</span><span>水</span><span>木</span><span>金</span><span class="cal-sat">土</span>
        </div>
        <div class="calendar-grid" id="calendar-grid"></div>

        <div class="calendar-schedule-section">
          <div class="calendar-schedule-header">
            <span id="calendar-selected-date-label"></span>
            <div class="calendar-schedule-header-actions">
              <span class="calendar-status-text" id="calendar-status-text"></span>
              <button type="button" class="calendar-mini-btn" data-cal-action="edit-schedule">+ 予定追加</button>
            </div>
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
      </div>

      <div class="calendar-context-menu" id="calendar-context-menu" hidden></div>
    </div>
  `,
};
