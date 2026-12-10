; Tambahan untuk installer NSIS: tanya apakah app dijalankan otomatis saat Windows mulai.
; Memakai kunci Run milik pengguna (HKCU), jadi tidak butuh hak administrator.
!macro customInstall
  MessageBox MB_YESNO|MB_ICONQUESTION "Start GetYourAssUp automatically when Windows starts?$\n$\nYou can change this later from the tray icon (Launch at login)." /SD IDNO IDNO gyau_skip_autostart
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "GetYourAssUp" '"$INSTDIR\${PRODUCT_FILENAME}.exe"'
  gyau_skip_autostart:
!macroend

!macro customUnInstall
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "GetYourAssUp"
!macroend
