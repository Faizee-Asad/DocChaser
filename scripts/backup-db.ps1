# DocChaser — PostgreSQL Backup Helper (Windows PowerShell, AWS Amplify Gen 3)
# Required on the Basic plan ($0/mo), which does not include PITR/automated backups.
#
# Usage:
#   .\scripts\backup-db.ps1 [-EnvName production|preview|local] [-OutputFile backups\custom.sql]
#
# Notes:
# - `aws amplifygen3 db dump` runs `pg_dump` in a container via Docker (no local psql/pg_dump needed).
# - By default, Amplify Gen 3 excludes the managed `auth` schema from dumps so restores work cleanly.
# - Output files are written to `.\backups\` (gitignored). Encrypt dumps before off-site storage.

[CmdletBinding()]
param(
  [ValidateSet('production', 'preview', 'local')]
  [string]$EnvName = 'production',

  [string]$OutputFile = ''
)

$ErrorActionPreference = 'Stop'

$AwsCmd = Get-Command aws -ErrorAction SilentlyContinue
if ($AwsCmd) {
  $AwsExe = $AwsCmd.Source
} elseif (Test-Path 'C:\Program Files\Amazon\AWSCLIV2\aws.exe') {
  $AwsExe = 'C:\Program Files\Amazon\AWSCLIV2\aws.exe'
} else {
  throw 'AWS CLI v2 (aws.exe) not found. Install AWS CLI v2 and ensure it is in PATH.'
}

$DockerCmd = Get-Command docker -ErrorAction SilentlyContinue
$DefaultDockerDir = Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\resources\bin'
$ProgramFilesDockerDir = 'C:\Program Files\Docker\Docker\resources\bin'
if (-not $DockerCmd) {
  if (Test-Path (Join-Path $ProgramFilesDockerDir 'docker.exe')) {
    $env:PATH = "$ProgramFilesDockerDir;$env:PATH"
  } elseif (Test-Path (Join-Path $DefaultDockerDir 'docker.exe')) {
    $env:PATH = "$DefaultDockerDir;$env:PATH"
  } else {
    throw 'Docker is required by "aws amplifygen3 db dump" and was not found.'
  }
}

$BackupDir = Join-Path (Get-Location) 'backups'
if (-not (Test-Path $BackupDir)) {
  New-Item -ItemType Directory -Path $BackupDir | Out-Null
}

if ([string]::IsNullOrWhiteSpace($OutputFile)) {
  $Timestamp = (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ')
  $OutputFile = Join-Path $BackupDir "docchaser-$EnvName-$Timestamp.sql"
}

if ($EnvName -eq 'local') {
  Write-Host "Dumping local Amplify Gen 3 database to $OutputFile..."
  & $AwsExe amplifygen3 local db dump --output-file $OutputFile
} else {
  Write-Host "Dumping cloud Amplify Gen 3 database (env: $EnvName) to $OutputFile..."
  & $AwsExe amplifygen3 db dump --env $EnvName --output-file $OutputFile
}

if ($LASTEXITCODE -ne 0) {
  throw "Database backup failed with exit code $LASTEXITCODE."
}

Write-Host "Done: $OutputFile"
Write-Host "Reminder: Backups exclude the managed 'auth' schema by default. Encrypt this file before storing off-site."
