param(
    [ValidateSet('daily', 'news')]
    [string]$ModelProfile = 'daily'
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$backendPython = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $backendPython)) {
    throw 'Backend virtual environment is missing: .venv\Scripts\python.exe'
}
$checkpointName = if ($ModelProfile -eq 'news') { 'csl_stage1_weight.pth' } else { 'csl_daily_pose_only_slt.pth' }
$env:CHECKPOINT_PATH = Join-Path $PSScriptRoot ('pretrained_weight\' + $checkpointName)
if (-not (Test-Path -LiteralPath $env:CHECKPOINT_PATH)) { throw "Missing checkpoint for profile: $ModelProfile" }
Write-Host "Experimental model profile: $ModelProfile (translation quality is not verified)"
$env:RGB_SUPPORT = 'false'
$env:ENABLE_TTS = 'false'
$env:ENABLE_EMOLLM = 'false'
$env:HF_HUB_OFFLINE = '1'
$env:TRANSFORMERS_OFFLINE = '1'
& $backendPython -m uvicorn api:app --host 127.0.0.1 --port 8000
exit $LASTEXITCODE
