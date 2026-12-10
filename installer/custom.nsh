!include "LogicLib.nsh"

!macro customInstall
  DetailPrint "Installing bundled Microsoft Visual C++ runtime..."
  ExecWait '"$INSTDIR\resources\runtime\redistributables\vc_redist.x64.exe" /install /quiet /norestart' $0
  ${If} $0 != 0
  ${AndIf} $0 != 1638
  ${AndIf} $0 != 3010
    Abort "Microsoft Visual C++ runtime installation failed (exit code $0)."
  ${EndIf}
!macroend
