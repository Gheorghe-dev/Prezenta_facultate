const { execSync } = require('child_process');
const path = require('path');
const os = require('os');
const fs = require('fs');

const rootDir = path.resolve(__dirname, '..');
const iconPath = path.join(rootDir, 'attendly.ico');
const launchTarget = path.join(rootDir, 'Start-Attendly.bat');
const launchIcon = fs.existsSync(iconPath) ? `${iconPath},0` : '';

const oldShortcuts = [
  'Attendly Web.lnk',
  'Attendly_web.lnk',
  'Attendly Desktop.lnk',
  'Attendly_desktop.lnk',
  'QR Attendance System.lnk',
  'Stop Attendly.lnk',
];

const tempVbs = path.join(os.tmpdir(), `create_attendly_shortcut_${Date.now()}.vbs`);
const vbsLines = [
  'Set WshShell = CreateObject("WScript.Shell")',
  'Set fso = CreateObject("Scripting.FileSystemObject")',
  'desktopDir = WshShell.SpecialFolders("Desktop")',
  ...oldShortcuts.flatMap((name) => [
    `If fso.FileExists(desktopDir & "\\${name}") Then fso.DeleteFile desktopDir & "\\${name}", True`,
    `If fso.FileExists("${rootDir}\\${name}") Then fso.DeleteFile "${rootDir}\\${name}", True`,
  ]),
  `CreateSc desktopDir & "\\Attendly.lnk", "${launchTarget}", "", "Launch Attendly (QR Attendance)", "${launchIcon}"`,
  `CreateSc "${rootDir}\\Attendly.lnk", "${launchTarget}", "", "Launch Attendly (QR Attendance)", "${launchIcon}"`,
  'WScript.Echo desktopDir & "\\Attendly.lnk"',
  '',
  'Sub CreateSc(scPath, targetPath, args, desc, icon)',
  '  Set sc = WshShell.CreateShortcut(scPath)',
  '  sc.TargetPath = targetPath',
  '  sc.Arguments = args',
  `  sc.WorkingDirectory = "${rootDir}"`,
  '  sc.Description = desc',
  '  If icon <> "" Then sc.IconLocation = icon',
  '  sc.Save',
  'End Sub',
];

fs.writeFileSync(tempVbs, vbsLines.join('\r\n'), 'utf-8');

try {
  const out = execSync(`cscript //nologo "${tempVbs}"`, { encoding: 'utf-8' }).trim();
  console.log(`✓ Created desktop shortcut: ${out}`);
  console.log(`✓ Created workspace shortcut: ${path.join(rootDir, 'Attendly.lnk')}`);
} catch (err) {
  console.error('Failed to create shortcut:', err.message);
  process.exitCode = 1;
} finally {
  try {
    if (fs.existsSync(tempVbs)) fs.unlinkSync(tempVbs);
  } catch {}
}
