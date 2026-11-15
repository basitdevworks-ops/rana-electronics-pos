param(
  [string]$ProjectPath = $PSScriptRoot,
  [string]$Version = "1.0.0"
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

function Write-Step {
  param([string]$Message)

  Write-Host ""
  Write-Host "==> $Message" -ForegroundColor Cyan
}

function Invoke-Checked {
  param(
    [string]$FilePath,
    [string[]]$Arguments
  )

  Write-Host ("    " + $FilePath + " " + ($Arguments -join " ")) -ForegroundColor DarkGray
  & $FilePath @Arguments

  if ($LASTEXITCODE -ne 0) {
    throw "Command failed with exit code $LASTEXITCODE`: $FilePath $($Arguments -join ' ')"
  }
}

function Write-Utf8NoBom {
  param(
    [string]$Path,
    [string]$Content
  )

  $Encoding = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText($Path, $Content, $Encoding)
}

function Get-Sha256Lower {
  param([string]$Path)

  return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}

if (-not (Test-Path -LiteralPath $ProjectPath -PathType Container)) {
  throw "Project folder not found: $ProjectPath"
}

$ProjectPath = (Resolve-Path -LiteralPath $ProjectPath).Path
$PackagePath = Join-Path $ProjectPath "package.json"
$DistPath = Join-Path $ProjectPath "dist"
$ReleasePath = Join-Path $ProjectPath "release"
$DeployRoot = Join-Path $ProjectPath "CLIENT_DEPLOY"
$DeployVersionPath = Join-Path $DeployRoot ("Rana Electronics POS v" + $Version)
$ScriptsPath = Join-Path $ProjectPath "scripts"
$DocsPath = Join-Path $ProjectPath "docs"
$NodePatchPath = Join-Path $env:TEMP ("rana-production-config-" + [Guid]::NewGuid().ToString("N") + ".cjs")
$CurrentScriptPath = $PSCommandPath

if (-not (Test-Path -LiteralPath $PackagePath -PathType Leaf)) {
  throw "package.json not found. Run this script from C:\Rana Electronics POS."
}

$PackageText = [System.IO.File]::ReadAllText($PackagePath).TrimStart([char]0xFEFF)
$Package = $PackageText | ConvertFrom-Json

if ([string]$Package.name -notmatch "rana-electronics") {
  throw "Wrong project detected. This script is only for Rana Electronics POS."
}

$RunningApp = Get-Process -Name "Rana Electronics POS" -ErrorAction SilentlyContinue

if ($RunningApp) {
  Write-Step "Closing only running Rana Electronics POS processes"

  $RunningApp | Stop-Process -Force
  Start-Sleep -Milliseconds 800

  $StillRunning = Get-Process -Name "Rana Electronics POS" -ErrorAction SilentlyContinue

  if ($StillRunning) {
    throw "Rana Electronics POS processes could not be closed. End Rana Electronics POS.exe from Task Manager and run this script again."
  }

  Write-Host "Rana Electronics POS processes were closed." -ForegroundColor Green
}

foreach ($Tool in @("node.exe", "npm.cmd", "npx.cmd")) {
  if (-not (Get-Command $Tool -ErrorAction SilentlyContinue)) {
    throw "$Tool was not found in PATH."
  }
}

Push-Location $ProjectPath

try {
  Write-Step "Saving one reusable production build script inside scripts"

  New-Item -ItemType Directory -Path $ScriptsPath -Force | Out-Null
  New-Item -ItemType Directory -Path $DocsPath -Force | Out-Null

  $CanonicalScriptPath = Join-Path $ScriptsPath "build-production.ps1"
  Copy-Item -LiteralPath $CurrentScriptPath -Destination $CanonicalScriptPath -Force

  Write-Step "Repairing package configuration for separate dist and release folders"

  $NodePatch = @'
const fs = require("fs");

function readText(file) {
  return fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
}

function writeText(file, value) {
  fs.writeFileSync(file, value, { encoding: "utf8" });
}

function requireFile(file) {
  if (!fs.existsSync(file)) {
    throw new Error(`Required file is missing: ${file}`);
  }
}

requireFile("package.json");
requireFile("electron/main.cjs");
requireFile("electron/preload.cjs");

const version = process.argv[2] || "1.0.0";
const pkg = JSON.parse(readText("package.json"));

pkg.name = "rana-electronics-pos";
pkg.productName = "Rana Electronics POS";
pkg.version = version;
pkg.description =
  "Rana Electronics point of sale, billing, inventory, returns, installments, customers, suppliers, expenses, reports and backup system.";
pkg.author = {
  name: "Rana Electronics",
};
pkg.main = "electron/main.cjs";

pkg.scripts = pkg.scripts || {};
pkg.scripts.build = "vite build --base ./";
pkg.scripts.dist =
  "npm run build && electron-builder --win nsis --x64 --publish never";

const currentBuild =
  pkg.build && typeof pkg.build === "object"
    ? pkg.build
    : {};

const currentDirectories =
  currentBuild.directories &&
  typeof currentBuild.directories === "object"
    ? currentBuild.directories
    : {};

const currentWin =
  currentBuild.win && typeof currentBuild.win === "object"
    ? currentBuild.win
    : {};

const currentNsis =
  currentBuild.nsis && typeof currentBuild.nsis === "object"
    ? currentBuild.nsis
    : {};

const iconCandidates = [
  "build/rana-electronics.ico",
  "build/icon.ico",
  "build/app.ico",
];

const iconPath = iconCandidates.find((candidate) =>
  fs.existsSync(candidate),
);

if (!iconPath) {
  throw new Error(
    "Windows icon is missing. Expected build/rana-electronics.ico or build/icon.ico.",
  );
}

pkg.build = {
  ...currentBuild,
  appId: "com.ranaelectronics.pos",
  productName: "Rana Electronics POS",
  artifactName: "Rana Electronics POS Setup ${version}.${ext}",
  copyright: "Copyright © 2026 Rana Electronics",
  asar: true,
  npmRebuild: true,
  nodeGypRebuild: false,
  compression: "normal",
  files: [
    "dist/**/*",
    "electron/**/*",
    "build/**/*",
    "package.json",
  ],
  asarUnpack: [
    "node_modules/better-sqlite3/**/*",
  ],
  directories: {
    ...currentDirectories,
    buildResources: "build",
    output: "release",
  },
  win: {
    ...currentWin,
    icon: iconPath,
    executableName: "Rana Electronics POS",
    requestedExecutionLevel: "asInvoker",
    target: [
      {
        target: "nsis",
        arch: ["x64"],
      },
    ],
  },
  nsis: {
    ...currentNsis,
    oneClick: false,
    perMachine: false,
    allowElevation: true,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: "Rana Electronics POS",
    uninstallDisplayName: "Rana Electronics POS",
    runAfterFinish: true,
    deleteAppDataOnUninstall: false,
    installerIcon: iconPath,
    uninstallerIcon: iconPath,
    installerHeaderIcon: iconPath,
    displayLanguageSelector: false,
  },
};

delete pkg.build.icon;

writeText("package.json", `${JSON.stringify(pkg, null, 2)}\n`);

const cloudPath = "electron/services/cloud-backup-service.cjs";

if (fs.existsSync(cloudPath)) {
  let cloud = readText(cloudPath);

  cloud = cloud.replace(
    /\n[ \t]*const settings = readSettings\(\);[ \t]*\r?\n(?=[ \t]*const backup =)/,
    "\n",
  );

  cloud = cloud.replace(
    /\.\.\.\(options\.headers \|\| \{\}\)/g,
    "...options.headers",
  );

  writeText(cloudPath, cloud);
}

const receiptPath = "electron/services/receipt-service.cjs";

if (fs.existsSync(receiptPath)) {
  let receipt = readText(receiptPath);

  receipt = receipt.replace(
    /\n[ \t]*const paymentReference =[ \t]*\r?\n[ \t]*salePayment\?\.referenceNumber \|\| "";[ \t]*\r?\n/,
    "\n",
  );

  receipt = receipt.replace(
    /\n[ \t]*const salePayment =[\s\S]*?;[ \t]*\r?\n(?=\s*(?:const|let|var|return|if|switch|try|function|async function|module\.exports|exports\.|\}))/,
    "\n",
  );

  receipt = receipt.replace(
    /\.\.\.\(payload\.settings \|\| \{\}\)/g,
    "...payload.settings",
  );

  writeText(receiptPath, receipt);
}

const splashPath =
  "src/components/StartupSplash/StartupSplash.jsx";

if (fs.existsSync(splashPath)) {
  let splash = readText(splashPath);

  splash = splash.replace(
    /src=["']\/branding\/rana-electronics-splash\.png["']/g,
    'src={`${import.meta.env.BASE_URL}branding/rana-electronics-splash.png`}',
  );

  writeText(splashPath, splash);
}

if (fs.existsSync("index.html")) {
  let html = readText("index.html");

  html = html.replace(
    /href=["']\/branding\/rana-electronics-icon\.png["']/g,
    'href="./branding/rana-electronics-icon.png"',
  );

  writeText("index.html", html);
}

const mainText = readText("electron/main.cjs");

const productionFilePattern =
  /loadFile\s*\([\s\S]{0,500}(?:\.\.\/dist\/index\.html|dist[\\/"']+index\.html|index\.html)/;

if (!productionFilePattern.test(mainText)) {
  throw new Error(
    "electron/main.cjs does not contain a production loadFile call for dist/index.html. Installer build stopped to prevent another blank installed app.",
  );
}

const setupFiles = [
  "electron/services/first-time-setup-service.cjs",
  "electron/ipc/first-time-setup-ipc.cjs",
  "src/pages/FirstTimeSetup/FirstTimeSetup.jsx",
];

for (const setupFile of setupFiles) {
  requireFile(setupFile);
}

console.log("Production configuration completed.");
console.log("Frontend output: dist");
console.log("Installer output: release");
console.log("NSIS assisted installer: enabled");
console.log("First-Time Setup files: verified");
'@

  Write-Utf8NoBom -Path $NodePatchPath -Content $NodePatch
  Invoke-Checked -FilePath "node.exe" -Arguments @($NodePatchPath, $Version)

  Remove-Item -LiteralPath $NodePatchPath -Force -ErrorAction SilentlyContinue

  Write-Step "Validating project configuration and Electron source"

  Invoke-Checked -FilePath "node.exe" -Arguments @(
    "-e",
    "JSON.parse(require('fs').readFileSync('package.json','utf8')); console.log('package.json is valid JSON');"
  )

  Invoke-Checked -FilePath "node.exe" -Arguments @(
    "--check",
    "electron/main.cjs"
  )

  Invoke-Checked -FilePath "node.exe" -Arguments @(
    "--check",
    "electron/preload.cjs"
  )

  Write-Step "Running lint and refusing to build with warnings"

  $LintOutput = & npm.cmd run lint 2>&1
  $LintExitCode = $LASTEXITCODE

  foreach ($Line in $LintOutput) {
    Write-Host $Line
  }

  if ($LintExitCode -ne 0) {
    throw "Lint failed."
  }

  $LintText = $LintOutput -join "`n"

  if ($LintText -match "Found\s+[1-9][0-9]*\s+warning") {
    throw "Lint still contains warnings. Build stopped before creating the installer."
  }

  if ($LintText -match "\berror\b" -and $LintText -notmatch "0 errors") {
    throw "Lint output contains an error. Build stopped."
  }

  Write-Host "Lint passed with 0 warnings and 0 errors." -ForegroundColor Green

  Write-Step "Removing old frontend builds, old installers and old deployment folders"

  foreach ($OldFolder in @(
    $DistPath,
    $ReleasePath,
    $DeployRoot,
    (Join-Path $ProjectPath "out")
  )) {
    if (Test-Path -LiteralPath $OldFolder) {
      Remove-Item -LiteralPath $OldFolder -Recurse -Force
      Write-Host "Removed: $OldFolder" -ForegroundColor DarkGray
    }
  }

  Get-ChildItem -LiteralPath $ProjectPath -File -ErrorAction SilentlyContinue |
    Where-Object {
      $_.Name -like "*Setup*.exe" -or
      $_.Extension -eq ".blockmap" -or
      $_.Name -eq "latest.yml" -or
      $_.Name -eq "builder-effective-config.yaml" -or
      $_.Name -eq "builder-debug.yml"
    } |
    Remove-Item -Force -ErrorAction SilentlyContinue

  Write-Step "Building the frontend into dist"

  Invoke-Checked -FilePath "npm.cmd" -Arguments @(
    "run",
    "build"
  )

  $BuiltIndexPath = Join-Path $DistPath "index.html"
  $BuiltAssetsPath = Join-Path $DistPath "assets"

  if (-not (Test-Path -LiteralPath $BuiltIndexPath -PathType Leaf)) {
    throw "dist\index.html was not created."
  }

  if (-not (Test-Path -LiteralPath $BuiltAssetsPath -PathType Container)) {
    throw "dist\assets was not created."
  }

  $BuiltHtml = [System.IO.File]::ReadAllText($BuiltIndexPath)

  if ($BuiltHtml -match 'src="/assets/' -or $BuiltHtml -match 'href="/assets/') {
    throw "The frontend still contains absolute /assets paths. Installed app would open blank."
  }

  Write-Host "Frontend asset paths are relative and safe for the installed Electron app." -ForegroundColor Green

  Write-Step "Rebuilding better-sqlite3 for the installed Electron runtime"

  Invoke-Checked -FilePath "npx.cmd" -Arguments @(
    "electron-builder",
    "install-app-deps"
  )

  Write-Step "Creating the SBS-style assisted NSIS installer in release"

  Invoke-Checked -FilePath "npx.cmd" -Arguments @(
    "electron-builder",
    "--win",
    "nsis",
    "--x64",
    "--publish",
    "never"
  )

  $UnpackedExePath = Join-Path $ReleasePath "win-unpacked\Rana Electronics POS.exe"
  $AppAsarPath = Join-Path $ReleasePath "win-unpacked\resources\app.asar"

  if (-not (Test-Path -LiteralPath $UnpackedExePath -PathType Leaf)) {
    throw "release\win-unpacked\Rana Electronics POS.exe was not created."
  }

  if (-not (Test-Path -LiteralPath $AppAsarPath -PathType Leaf)) {
    throw "release\win-unpacked\resources\app.asar was not created."
  }

  $AsarCommand = Join-Path $ProjectPath "node_modules\.bin\asar.cmd"

  if (Test-Path -LiteralPath $AsarCommand -PathType Leaf) {
    $AsarListing = & $AsarCommand list $AppAsarPath 2>&1
    $AsarExitCode = $LASTEXITCODE

    if ($AsarExitCode -ne 0) {
      throw "app.asar validation failed."
    }

    $AsarText = $AsarListing -join "`n"

    if ($AsarText -notmatch "dist[\\/]+index\.html") {
      throw "The packaged app.asar does not contain dist/index.html."
    }

    Write-Host "app.asar contains the production frontend." -ForegroundColor Green
  }

  $InstallerCandidates = Get-ChildItem -LiteralPath $ReleasePath -File -Recurse |
    Where-Object {
      $_.Extension -eq ".exe" -and
      $_.Name -like "*Setup*" -and
      $_.Name -notlike "*uninstall*"
    } |
    Sort-Object LastWriteTime -Descending

  if (-not $InstallerCandidates) {
    throw "No Setup EXE was created inside release."
  }

  $Installer = $InstallerCandidates | Select-Object -First 1

  Write-Step "Preparing the clean client deployment folder"

  New-Item -ItemType Directory -Path $DeployVersionPath -Force | Out-Null

  $DeployInstallerPath = Join-Path $DeployVersionPath $Installer.Name
  Copy-Item -LiteralPath $Installer.FullName -Destination $DeployInstallerPath -Force

  $InstallerHash = Get-Sha256Lower -Path $DeployInstallerPath
  $InstallerSizeMb = [Math]::Round(
    (Get-Item -LiteralPath $DeployInstallerPath).Length / 1MB,
    2
  )

  $HashLines = @(
    "Rana Electronics POS"
    "Version: $Version"
    "Installer: $($Installer.Name)"
    "Size: $InstallerSizeMb MB"
    "SHA-256: $InstallerHash"
    "Built: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
  )

  Write-Utf8NoBom `
    -Path (Join-Path $DeployVersionPath "INSTALLER_SHA256.txt") `
    -Content (($HashLines -join [Environment]::NewLine) + [Environment]::NewLine)

  $ClientLines = @(
    "RANA ELECTRONICS POS v$Version"
    ""
    "Use this Setup EXE for client deployment:"
    $Installer.Name
    ""
    "Fresh computer flow:"
    "1. Run the Setup EXE."
    "2. Select the installation folder."
    "3. Complete the Windows installer."
    "4. Open Rana Electronics POS."
    "5. Branded splash appears."
    "6. First-Time Setup asks for shop, Admin and Cashier credentials."
    "7. Complete setup and sign in."
    ""
    "Application data:"
    "%APPDATA%\Rana Electronics POS"
    ""
    "Uninstalling the application does not delete the shop database."
    "Do not deploy release\win-unpacked as an installer."
  )

  Write-Utf8NoBom `
    -Path (Join-Path $DeployVersionPath "CLIENT_INSTALLATION_INSTRUCTIONS.txt") `
    -Content (($ClientLines -join [Environment]::NewLine) + [Environment]::NewLine)

  $BuildDocLines = @(
    "# Rana Electronics POS Production Build"
    ""
    "Version: $Version"
    ""
    "Production folders:"
    "- Frontend: dist"
    "- Installer and unpacked application: release"
    "- Client package: CLIENT_DEPLOY\Rana Electronics POS v$Version"
    ""
    "The Vite frontend and Electron Builder output must never use the same folder."
    "Vite uses dist. Electron Builder uses release."
    ""
    "Reusable command:"
    "powershell -ExecutionPolicy Bypass -File .\scripts\build-production.ps1"
    ""
    "Fresh installation flow:"
    "Windows installer -> branded splash -> First-Time Setup -> login -> POS"
    ""
    "Persistent business data:"
    "%APPDATA%\Rana Electronics POS"
  )

  Write-Utf8NoBom `
    -Path (Join-Path $DocsPath "BUILD_AND_INSTALL.md") `
    -Content (($BuildDocLines -join [Environment]::NewLine) + [Environment]::NewLine)

  Write-Step "Cleaning old patch scripts from the project root"

  $RootPatchFiles = Get-ChildItem -LiteralPath $ProjectPath -File -Filter "*.ps1" |
    Where-Object {
      $_.FullName -ne $CurrentScriptPath
    }

  foreach ($PatchFile in $RootPatchFiles) {
    Remove-Item -LiteralPath $PatchFile.FullName -Force
    Write-Host ("Removed old patch: " + $PatchFile.Name) -ForegroundColor DarkGray
  }

  Get-ChildItem -LiteralPath $ProjectPath -File -ErrorAction SilentlyContinue |
    Where-Object {
      $_.Name -like "*patch*.zip" -or
      $_.Name -like "rana-electronics-*-batch.zip"
    } |
    ForEach-Object {
      Remove-Item -LiteralPath $_.FullName -Force
      Write-Host ("Removed old patch archive: " + $_.Name) -ForegroundColor DarkGray
    }

  Write-Step "PRODUCTION INSTALLER CREATED SUCCESSFULLY"

  Write-Host ""
  Write-Host "Release folder:" -ForegroundColor Yellow
  Write-Host $ReleasePath -ForegroundColor Yellow
  Write-Host ""
  Write-Host "Client installer:" -ForegroundColor Green
  Write-Host $DeployInstallerPath -ForegroundColor Green
  Write-Host ""
  Write-Host "Version: $Version"
  Write-Host "Size: $InstallerSizeMb MB"
  Write-Host "SHA-256: $InstallerHash"
  Write-Host ""
  Write-Host "Reusable future build script:" -ForegroundColor Cyan
  Write-Host $CanonicalScriptPath -ForegroundColor Cyan
  Write-Host ""
  Write-Host "The downloaded root script can now be deleted. The reusable script remains in scripts." -ForegroundColor DarkGray
}
catch {
  if (Test-Path -LiteralPath $NodePatchPath -PathType Leaf) {
    Remove-Item -LiteralPath $NodePatchPath -Force -ErrorAction SilentlyContinue
  }

  Write-Host ""
  Write-Host "BUILD STOPPED" -ForegroundColor Red
  Write-Host $_.Exception.Message -ForegroundColor Red
  throw
}
finally {
  Pop-Location
}
