"""Package the desktop HTML and its Windows shortcut installer."""
import base64
from pathlib import Path
import re
import sys
from zipfile import ZIP_DEFLATED, ZipFile

source, destination = map(Path, sys.argv[1:])
html = source.read_bytes()
match = re.search(rb'const DESKTOP_ICO\s*=\s*"([^"]+)"', html)
if not match:
    raise ValueError("O HTML precisa conter o icone do Save It!.")
icon = base64.b64decode(match[1], validate=True)

installer = r"""@echo off
setlocal
chcp 65001 >nul
set "SAVE_IT_PACKAGE_DIR=%~dp0"
powershell.exe -NoProfile -NonInteractive -Command "$folder = $env:SAVE_IT_PACKAGE_DIR; $html = Join-Path $folder 'Save-It.html'; $icon = Join-Path $folder 'Save-It.ico'; if (!(Test-Path -LiteralPath $html) -or !(Test-Path -LiteralPath $icon)) { Write-Error 'Extraia todo o ZIP antes de criar o atalho.'; exit 1 }; $shell = New-Object -ComObject WScript.Shell; $shortcut = $shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Save It!.lnk')); $shortcut.TargetPath = $html; $shortcut.WorkingDirectory = $folder; $shortcut.IconLocation = $icon + ',0'; $shortcut.Description = 'Seus links, no seu lugar.'; $shortcut.Save()"
if errorlevel 1 (
  echo Nao foi possivel criar o atalho.
  if not defined CI pause
  exit /b 1
)
echo Atalho Save It! criado na Area de Trabalho.
echo Mantenha esta pasta para continuar usando o aplicativo.
if not defined CI pause
"""
instructions = """Save It! para Windows

1. Extraia todo o ZIP em uma pasta permanente.
2. Abra Criar-atalho.cmd.
3. Use o atalho Save It! na Área de Trabalho.

Mantenha Save-It.html e Save-It.ico juntos nessa pasta.
O atalho usa a logo do Save It! e abre o aplicativo no navegador padrão.
Ao atualizar, substitua o HTML na mesma pasta e continue usando o mesmo navegador.
"""

with ZipFile(destination, "w", compression=ZIP_DEFLATED) as archive:
    archive.writestr("Save-It.html", html)
    archive.writestr("Save-It.ico", icon)
    archive.writestr("Criar-atalho.cmd", installer.replace("\n", "\r\n").encode("utf-8"))
    archive.writestr("Leia-me.txt", instructions.encode("utf-8"))
