#define AppName "RAINYVID"
#define AppVersion "0.2.3"
#define AppPublisher "RAINYVID"
#define ProjectDir AddBackslash(SourcePath) + ".."

[Setup]
AppId={{9A32D8E4-6C81-4A9D-9A41-02A1D0020020}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher={#AppPublisher}
DefaultDirName={autopf}\RAINYVID
DefaultGroupName=RAINYVID
ArchitecturesAllowed=x64
ArchitecturesInstallIn64BitMode=x64
PrivilegesRequired=admin
OutputDir={#ProjectDir}\release
OutputBaseFilename=RAINYVID_Setup
SetupLogging=yes
UninstallDisplayName=RAINYVID
UninstallDisplayIcon={app}\RAINYVID.exe
WizardStyle=modern
; Limit compression memory for the full offline payload on Windows CI.
Compression=lzma2/max
SolidCompression=yes
LZMANumBlockThreads=1
DiskSpanning=yes
DiskSliceSize=max
SlicesPerDisk=1
CloseApplications=yes
RestartApplications=no
DisableProgramGroupPage=yes
Uninstallable=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a &desktop shortcut"; GroupDescription: "Additional shortcuts:"; Flags: unchecked

[Files]
Source: "{#ProjectDir}\README.md"; DestDir: "{app}"; DestName: "README.md"; Flags: ignoreversion
Source: "{#ProjectDir}\release\win-unpacked\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\RAINYVID MCP Setup"; Filename: "{app}\resources\runtime\mcp-tunnel\RAINYVID-MCP-Setup.cmd"; WorkingDir: "{app}\resources\runtime\mcp-tunnel"; IconFilename: "{app}\RAINYVID.exe"
Name: "{autoprograms}\RAINYVID"; Filename: "{app}\RAINYVID.exe"
Name: "{autodesktop}\RAINYVID"; Filename: "{app}\RAINYVID.exe"; Tasks: desktopicon

[Code]
procedure CurStepChanged(CurStep: TSetupStep);
var
  ResultCode: Integer;
  RedistPath: String;
begin
  if CurStep = ssPostInstall then
  begin
    RedistPath := ExpandConstant('{app}\resources\runtime\redistributables\vc_redist.x64.exe');
    if not FileExists(RedistPath) then
      RaiseException('Bundled Microsoft Visual C++ runtime is missing.');
    if not Exec(RedistPath, '/install /quiet /norestart', '', SW_HIDE, ewWaitUntilTerminated, ResultCode) then
      RaiseException('Could not start Microsoft Visual C++ runtime installer.');
    if not (ResultCode = 0) and not (ResultCode = 1638) and not (ResultCode = 3010) then
      RaiseException(Format('Microsoft Visual C++ runtime installation failed (exit code %d).', [ResultCode]));
  end;
end;
