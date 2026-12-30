Unicode true
ManifestDPIAware true
RequestExecutionLevel user
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!include "Sections.nsh"
!include "x64.nsh"
!define PRODUCT "黑海岸终端"
!define EXE "黑海岸终端.exe"
!define APPID "Hyna.BlackShoresTerminal"
!define ARP "Software\Microsoft\Windows\CurrentVersion\Uninstall\BlackShoresTerminal"
!define RUNKEY "Software\Microsoft\Windows\CurrentVersion\Run"
!define ROOT "$LOCALAPPDATA\Programs\BlackShoresTerminal"
!define PROFILE "$LOCALAPPDATA\BlackShoresTerminal\Desktop-Accounts-v1"
!define TARGET "$INSTDIR\app\${EXE}"
Name "${PRODUCT} ${VERSION}"
OutFile "${OUTPUT}"
InstallDir "${ROOT}"
SetCompressor /SOLID zlib
SetDatablockOptimize on
CRCCheck force
ShowInstDetails nevershow
ShowUninstDetails nevershow
BrandingText "Black Shores Terminal · Windows x64"
VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=2052 "ProductName" "${PRODUCT}"
VIAddVersionKey /LANG=2052 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=2052 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=2052 "LegalCopyright" "Black Shores Terminal contributors"
VIAddVersionKey /LANG=2052 "FileDescription" "${PRODUCT} Windows x64 安装程序"
!define MUI_ICON "${SOURCE}\resources\app\vendor\app-icon.ico"
!define MUI_UNICON "${SOURCE}\resources\app\vendor\app-icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "欢迎安装黑海岸终端"
!define MUI_WELCOMEPAGE_TEXT "将在当前 Windows 账户下安装 ${VERSION}，无需管理员权限。$\r$\n$\r$\n安装前请从系统托盘退出正在运行的终端。升级会保留存档和登录状态。$\r$\n$\r$\n安装位置$\r$\n${ROOT}"
!insertmacro MUI_PAGE_WELCOME
!define MUI_COMPONENTSPAGE_SMALLDESC
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "${TARGET}"
!define MUI_FINISHPAGE_RUN_TEXT "启动黑海岸终端"
!insertmacro MUI_PAGE_FINISH
!define MUI_UNCONFIRMPAGE_TEXT_TOP "卸载将移除程序、快捷方式和此版本的开机启动项。默认保留存档与登录状态。请先从托盘退出终端。"
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_COMPONENTS
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_UNPAGE_FINISH
!insertmacro MUI_LANGUAGE "SimpChinese"

Var isUpdate
Var relaunch
Var mutex
!macro setupCommon
  SetShellVarContext current
  ; Ignore arbitrary /D and _?= overrides. Only own the fixed per-user location.
  StrCpy $INSTDIR "${ROOT}"
  System::Call 'kernel32::CreateMutexW(p 0, i 0, w "Local\Hyna.BlackShoresTerminal.Setup") p.r0 ?e'
  Pop $1
  StrCpy $mutex $0
  ${If} $1 == 183
    MessageBox MB_ICONEXCLAMATION "另一个安装程序正在运行。" /SD IDOK
    SetErrorLevel 2
    Abort
  ${EndIf}
!macroend

!macro waitForExit
  StrCpy $2 0
  wait_loop:
    IfFileExists "${TARGET}" 0 wait_done
    System::Call 'kernel32::CreateFileW(w "${TARGET}", i 0x40000000, i 0, p 0, i 3, i 0, p 0) p.r0'
    ${If} $0 != -1
      System::Call 'kernel32::CloseHandle(p r0)'
      Goto wait_done
    ${EndIf}
    IntOp $2 $2 + 1
    IntCmp $2 40 wait_user 0 wait_user
    Sleep 250
    Goto wait_loop
  wait_user:
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "请从系统托盘退出黑海岸终端，再点重试。" /SD IDCANCEL IDRETRY wait_loop
    SetErrorLevel 3
    Abort
  wait_done:
!macroend

Section "黑海岸终端（必选）" SecCore
  SectionIn RO
  !insertmacro waitForExit
  SetOutPath "$INSTDIR"
  ; Complete or roll back an interrupted swap before unpacking the next version.
  IfFileExists "$INSTDIR\app\*.*" check_marker
  IfFileExists "$INSTDIR\previous\black-shores.install" 0 clean_stage
  Rename "$INSTDIR\previous" "$INSTDIR\app"
  check_marker:
    IfFileExists "$INSTDIR\app\black-shores.install" clean_stage unsafe
  clean_stage:
    IfFileExists "$INSTDIR\previous\black-shores.install" 0 +2
    RMDir /r "$INSTDIR\previous"
    IfFileExists "$INSTDIR\previous\*.*" unsafe
    IfFileExists "$INSTDIR\staging\black-shores.install" 0 +2
    RMDir /r "$INSTDIR\staging"
    IfFileExists "$INSTDIR\staging\*.*" unsafe
    SetOutPath "$INSTDIR\staging"
    ClearErrors
    FileOpen $0 "$INSTDIR\staging\black-shores.install" w
    FileWrite $0 "${VERSION}"
    FileClose $0
    IfErrors unsafe
    File /r "${SOURCE}\*.*"
    SetOutPath "$INSTDIR"
    IfFileExists "$INSTDIR\staging\${EXE}" 0 unsafe
    IfFileExists "$INSTDIR\staging\resources\app\src\main.cjs" 0 unsafe
    ClearErrors
    IfFileExists "$INSTDIR\app\black-shores.install" 0 activate
    Rename "$INSTDIR\app" "$INSTDIR\previous"
    IfErrors unsafe
  activate:
    ClearErrors
    Rename "$INSTDIR\staging" "$INSTDIR\app"
    IfErrors 0 registered
    Rename "$INSTDIR\previous" "$INSTDIR\app"
  unsafe:
    MessageBox MB_ICONSTOP "无法替换程序目录。请退出终端，检查目录与可用空间后重试。保留了原有数据。" /SD IDOK
    SetErrorLevel 4
    Abort
  registered:
    WriteUninstaller "$INSTDIR\Uninstall.exe"
    WriteRegStr HKCU "${ARP}" "DisplayName" "${PRODUCT}"
    WriteRegStr HKCU "${ARP}" "Publisher" "Black Shores Terminal"
    WriteRegStr HKCU "${ARP}" "DisplayVersion" "${VERSION}"
    WriteRegStr HKCU "${ARP}" "InstallLocation" "$INSTDIR"
    WriteRegStr HKCU "${ARP}" "DisplayIcon" "${TARGET}"
    WriteRegStr HKCU "${ARP}" "UninstallString" '$\"$INSTDIR\Uninstall.exe$\"'
    WriteRegStr HKCU "${ARP}" "QuietUninstallString" '$\"$INSTDIR\Uninstall.exe$\" /S'
    WriteRegDWORD HKCU "${ARP}" "NoModify" 1
    WriteRegDWORD HKCU "${ARP}" "NoRepair" 1
    WriteRegDWORD HKCU "${ARP}" "EstimatedSize" ${SIZE}
    SetOutPath "$INSTDIR\app"
    CreateShortcut "$SMPROGRAMS\${PRODUCT}.lnk" "${TARGET}"
    IfFileExists "$INSTDIR\previous\black-shores.install" 0 +2
    RMDir /r "$INSTDIR\previous"
    StrCmp $isUpdate 1 keep_choices
    Delete "$DESKTOP\${PRODUCT}.lnk"
    DeleteRegValue HKCU "${RUNKEY}" "${APPID}"
  keep_choices:
SectionEnd

Section "桌面快捷方式" SecDesktop
  CreateShortCut "$DESKTOP\${PRODUCT}.lnk" "${TARGET}"
SectionEnd

Section /o "开机自动启动" SecLogin
  WriteRegStr HKCU "${RUNKEY}" "${APPID}" '$\"${TARGET}$\" --autostart'
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecCore} "安装桌面伙伴、控制中心、游乐场和离线资源。"
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} "在当前用户的桌面放置快捷方式。"
  !insertmacro MUI_DESCRIPTION_TEXT ${SecLogin} "登录 Windows 后自动启动伙伴。可在外观与互动中关闭。"
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Function .onInit
  !insertmacro setupCommon
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "需要 64 位 Windows。" /SD IDOK
    Abort
  ${EndIf}
  StrCpy $isUpdate 0
  StrCpy $relaunch 0
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/UPDATE" $1
  IfErrors fresh
    StrCpy $isUpdate 1
    ClearErrors
    ${GetOptions} $0 "/RELAUNCH" $1
    IfErrors +2
    StrCpy $relaunch 1
  fresh:
    IfFileExists "$INSTDIR\app\black-shores.install" 0 done
    ${IfNot} ${FileExists} "$DESKTOP\${PRODUCT}.lnk"
      !insertmacro UnselectSection ${SecDesktop}
    ${EndIf}
    ReadRegStr $0 HKCU "${RUNKEY}" "${APPID}"
    ${If} $0 != ""
      !insertmacro SelectSection ${SecLogin}
    ${EndIf}
  done:
FunctionEnd

Function .onInstSuccess
  StrCmp $relaunch 1 0 done
  SetOutPath "$INSTDIR\app"
  Exec '"${TARGET}"'
  done:
FunctionEnd

Function un.onInit
  !insertmacro setupCommon
  IfFileExists "$INSTDIR\app\black-shores.install" +2
  Abort
FunctionEnd

Section "un.程序、快捷方式与自启动项" unCore
  SectionIn RO
  !insertmacro waitForExit
  Delete "$DESKTOP\${PRODUCT}.lnk"
  Delete "$SMPROGRAMS\${PRODUCT}.lnk"
  DeleteRegValue HKCU "${RUNKEY}" "${APPID}"
  DeleteRegKey HKCU "${ARP}"
  SetOutPath "$TEMP"
  RMDir /r "$INSTDIR\app"
  IfFileExists "$INSTDIR\previous\black-shores.install" 0 +2
  RMDir /r "$INSTDIR\previous"
  IfFileExists "$INSTDIR\staging\black-shores.install" 0 +2
  RMDir /r "$INSTDIR\staging"
  RMDir /r "${PROFILE}\updates"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd

Section /o "un.同时清除本机存档、偏好与登录状态" unProfile
  MessageBox MB_ICONEXCLAMATION|MB_YESNO|MB_DEFBUTTON2 "将删除与其他 Windows 版本共用的本机存档、签到账号、设置以及安装目录下的便携数据。此操作无法撤销，仍要清除吗？" /SD IDNO IDNO retain
  RMDir /r "${PROFILE}"
  RMDir /r "$INSTDIR\data"
  RMDir "$INSTDIR"
  retain:
SectionEnd

