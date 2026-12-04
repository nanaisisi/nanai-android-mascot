; Nanai Android Mascot NSIS installer hooks
; .nar file association with SSP-priority policy:
; - Always register ProgID and OpenWithProgids so Nanai appears in "Open With".
; - Only set the default .nar handler if neither HKCU nor HKLM already has a default association.

!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr HKCU "Software\Classes\NanaiAndroidMascot.nar" "" "Ukagaka NAR Archive"
  WriteRegStr HKCU "Software\Classes\NanaiAndroidMascot.nar\DefaultIcon" "" "$INSTDIR\nanai-android-mascot.exe,0"
  WriteRegStr HKCU "Software\Classes\NanaiAndroidMascot.nar\shell\open\command" "" '"$INSTDIR\nanai-android-mascot.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\.nar\OpenWithProgids" "NanaiAndroidMascot.nar" ""

  ReadRegStr $0 HKCU "Software\Classes\.nar" ""
  ReadRegStr $1 HKLM "Software\Classes\.nar" ""
  ${If} $0 == ""
  ${AndIf} $1 == ""
    WriteRegStr HKCU "Software\Classes\.nar" "" "NanaiAndroidMascot.nar"
  ${EndIf}

  ; Register App Paths for CLI / Run dialog launch (`nanai-android-mascot`, `nam`, `nanai`)
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\nanai-android-mascot.exe" "" "$INSTDIR\nanai-android-mascot.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\nanai-android-mascot.exe" "Path" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\nam.exe" "" "$INSTDIR\nanai-android-mascot.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\nam.exe" "Path" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\nanai.exe" "" "$INSTDIR\nanai-android-mascot.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\nanai.exe" "Path" "$INSTDIR"
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ReadRegStr $0 HKCU "Software\Classes\.nar" ""
  ${If} $0 == "NanaiAndroidMascot.nar"
    DeleteRegValue HKCU "Software\Classes\.nar" ""
  ${EndIf}
  DeleteRegValue HKCU "Software\Classes\.nar\OpenWithProgids" "NanaiAndroidMascot.nar"
  DeleteRegKey HKCU "Software\Classes\NanaiAndroidMascot.nar"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\nanai-android-mascot.exe"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\nam.exe"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\nanai.exe"
!macroend
