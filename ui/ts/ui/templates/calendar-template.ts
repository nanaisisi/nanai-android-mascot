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

      <div class="calendar-menubar" role="menubar" aria-label="カレンダーメニュー">
        <div class="calendar-menu-dropdown">
          <button type="button" class="calendar-menu-btn" data-cal-submenu="schedule">スケジュール(E)</button>
          <div class="calendar-submenu" id="cal-submenu-schedule" role="menu" hidden>
            <button type="button" class="calendar-submenu-item" data-cal-action="edit-schedule">スケジュール編集(E)</button>
            <button type="button" class="calendar-submenu-item" data-cal-action="read-schedule">予定を読む(B)</button>
            <button type="button" class="calendar-submenu-item" data-cal-action="today-schedule">今日の予定(I)</button>
            <hr class="calendar-submenu-sep" />
            <div class="calendar-submenu-group-label">すべて削除(D)</div>
            <button type="button" class="calendar-submenu-item" data-cal-dmyag="D">D: この日の予定を削除</button>
            <button type="button" class="calendar-submenu-item" data-cal-dmyag="M">M: この月の予定を削除</button>
            <button type="button" class="calendar-submenu-item" data-cal-dmyag="Y">Y: この年の予定を削除</button>
            <button type="button" class="calendar-submenu-item" data-cal-dmyag="A">A: すべての予定を削除</button>
            <button type="button" class="calendar-submenu-item" data-cal-dmyag="G">G: このゴーストの予定を削除</button>
          </div>
        </div>

        <div class="calendar-menu-dropdown">
          <button type="button" class="calendar-menu-btn" data-cal-submenu="move">移動(M)</button>
          <div class="calendar-submenu" id="cal-submenu-move" role="menu" hidden>
            <button type="button" class="calendar-submenu-item" data-cal-action="prev-month">前月(P)</button>
            <button type="button" class="calendar-submenu-item" data-cal-action="next-month">次月(N)</button>
            <button type="button" class="calendar-submenu-item" data-cal-action="this-month">今月(H)</button>
          </div>
        </div>

        <div class="calendar-menu-dropdown">
          <button type="button" class="calendar-menu-btn" data-cal-submenu="view">表示(V)</button>
          <div class="calendar-submenu" id="cal-submenu-view" role="menu" hidden>
            <button type="button" class="calendar-submenu-item" id="cal-opt-always-top" data-cal-action="toggle-always-top">常に手前</button>
            <button type="button" class="calendar-submenu-item" id="cal-opt-always-center" data-cal-action="toggle-always-center">常に中央</button>
          </div>
        </div>

        <div class="calendar-menu-dropdown">
          <button type="button" class="calendar-menu-btn" data-cal-submenu="scale">表示倍率(S)</button>
          <div class="calendar-submenu" id="cal-submenu-scale" role="menu" hidden>
            <button type="button" class="calendar-submenu-item" data-cal-scale="0.75">75%</button>
            <button type="button" class="calendar-submenu-item" data-cal-scale="1">100%</button>
            <button type="button" class="calendar-submenu-item" data-cal-scale="1.25">125%</button>
            <button type="button" class="calendar-submenu-item" data-cal-scale="1.5">150%</button>
            <button type="button" class="calendar-submenu-item" data-cal-scale="2">200%</button>
          </div>
        </div>

        <div class="calendar-menu-dropdown">
          <button type="button" class="calendar-menu-btn" data-cal-submenu="skin">スキン(K)</button>
          <div class="calendar-submenu" id="cal-submenu-skin" role="menu" hidden>
            <button type="button" class="calendar-submenu-item" data-cal-skin="default">default</button>
            <button type="button" class="calendar-submenu-item" data-cal-skin="lightspeed">LightSpeed</button>
            <button type="button" class="calendar-submenu-item" data-cal-skin="materia">MATERIA-Compatib</button>
          </div>
        </div>

        <div class="calendar-menu-dropdown">
          <button type="button" class="calendar-menu-btn" data-cal-submenu="sensor">センサ(P)</button>
          <div class="calendar-submenu" id="cal-submenu-sensor" role="menu" hidden></div>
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
