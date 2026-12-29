param([switch]$Remover)
$ErrorActionPreference = 'Stop'
$folder = Join-Path $env:LOCALAPPDATA 'Oliva'
$file = Join-Path $folder 'chatgpt.bin'
if ($Remover) {
    if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file }
    Write-Host 'Chave local removida. Revogue tambem o acesso em Conectar IA no Oliva.'
    return
}
if (Test-Path -LiteralPath $file) {
    throw 'Ja existe uma chave. Revogue no Oliva e execute com -Remover antes de trocar.'
}
Add-Type -AssemblyName System.Security
$inputToken = Read-Host 'Cole somente o valor de OLIVA_TOKEN da configuracao manual do Oliva' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($inputToken)
try {
    $value = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
    if ($value -cnotmatch '^([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.){2}[A-Za-z0-9_-]{43}$') {
        throw 'Formato invalido. Use o token por comando, sem aspas.'
    }
    $bytes = [Text.Encoding]::UTF8.GetBytes($value)
    $encrypted = [Security.Cryptography.ProtectedData]::Protect($bytes, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)
    [IO.Directory]::CreateDirectory($folder) | Out-Null
    $stream = [IO.File]::Open($file, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write)
    try { $stream.Write($encrypted, 0, $encrypted.Length) } finally { $stream.Dispose() }
    Write-Host 'Chave protegida para este usuario do Windows. Reabra o ChatGPT Desktop.'
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    $inputToken.Dispose()
    if ($bytes) { [Array]::Clear($bytes, 0, $bytes.Length) }
    $value = $null
}
