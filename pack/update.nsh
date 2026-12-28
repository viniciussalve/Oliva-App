!macro customInstall
  Push $0
  FileOpen $0 "$INSTDIR\update-source.txt" w
  IfErrors +3
  FileWriteUTF16LE $0 "$EXEDIR"
  FileClose $0
  Pop $0
!macroend
