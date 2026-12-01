# e-Contínuo - agente do Windows
# Vigia a pasta de entrada, envia cada PDF ao sistema, salva a cópia local organizada
# e move o original para _processados (ou _erros). Nada é apagado.
# Uso: powershell -ExecutionPolicy Bypass -File econtinuo.ps1 [-UmaVez] [-Testar]
param(
  [string]$Config = (Join-Path $PSScriptRoot "econtinuo.json"),
  [switch]$UmaVez,
  [switch]$Testar
)
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Net.Http
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

if (-not (Test-Path $Config)) { Write-Host "Arquivo de configuração não encontrado: $Config"; exit 1 }
$cfg = Get-Content $Config -Raw -Encoding UTF8 | ConvertFrom-Json
$servidor = ($cfg.servidor).TrimEnd("/")
$entrada = $cfg.pastaEntrada
$copias = $cfg.pastaCopias
$intervalo = if ($cfg.intervaloSegundos) { [int]$cfg.intervaloSegundos } else { 60 }
$subpastas = if ($null -ne $cfg.subpastas) { [bool]$cfg.subpastas } else { $true }
$log = Join-Path $PSScriptRoot "econtinuo.log"

function Registrar([string]$msg) {
  $linha = "{0:yyyy-MM-dd HH:mm:ss}  {1}" -f (Get-Date), $msg
  Write-Host $linha
  Add-Content -Path $log -Value $linha -Encoding UTF8
}

$http = New-Object System.Net.Http.HttpClient
$http.Timeout = [TimeSpan]::FromMinutes(5)
$http.DefaultRequestHeaders.Authorization = New-Object System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", $cfg.token)

function Testar-Conexao {
  try {
    $r = $http.GetAsync("$servidor/api/v1/robo/ping").Result
    $txt = $r.Content.ReadAsStringAsync().Result
    if ($r.IsSuccessStatusCode) { Registrar "Conectado: $txt"; return $true }
    Registrar "Servidor respondeu $([int]$r.StatusCode): $txt"; return $false
  } catch { Registrar "Sem conexão com $servidor : $($_.Exception.InnerException.Message)"; return $false }
}

function Mover-Para([string]$arquivo, [string]$subpasta) {
  $destino = Join-Path (Join-Path $entrada $subpasta) (Get-Date -Format "yyyy-MM")
  New-Item -ItemType Directory -Force -Path $destino | Out-Null
  $nome = [IO.Path]::GetFileNameWithoutExtension($arquivo) + "_" + (Get-Date -Format "HHmmss") + [IO.Path]::GetExtension($arquivo)
  Move-Item -LiteralPath $arquivo -Destination (Join-Path $destino $nome)
}

function Enviar([System.IO.FileInfo]$f) {
  # Corpo multipart montado à mão: o MultipartFormDataContent do .NET escreve name=arquivo sem aspas
  # (e filename*=), que o leitor de formulários do Node 22 recusa ("Envie multipart/form-data...").
  $limite = "----eContinuo" + [Guid]::NewGuid().ToString("N")
  $utf8 = New-Object System.Text.UTF8Encoding($false)
  $nome = $f.Name -replace '["\r\n\\]', "_"
  $agente = $env:COMPUTERNAME -replace '[\r\n]', ""
  $inicio = "--$limite`r`nContent-Disposition: form-data; name=`"arquivo`"; filename=`"$nome`"`r`nContent-Type: application/pdf`r`n`r`n"
  $fim = "`r`n--$limite`r`nContent-Disposition: form-data; name=`"agente`"`r`n`r`n$agente`r`n--$limite--`r`n"
  $ms = New-Object System.IO.MemoryStream
  foreach ($pedaco in @($utf8.GetBytes($inicio), [System.IO.File]::ReadAllBytes($f.FullName), $utf8.GetBytes($fim))) {
    $ms.Write($pedaco, 0, $pedaco.Length)
  }
  $conteudo = New-Object System.Net.Http.ByteArrayContent(,$ms.ToArray())
  $conteudo.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse("multipart/form-data; boundary=$limite")
  $r = $http.PostAsync("$servidor/api/v1/robo/documentos", $conteudo).Result
  $txt = $r.Content.ReadAsStringAsync().Result
  if (-not $r.IsSuccessStatusCode) { throw "HTTP $([int]$r.StatusCode): $txt" }
  return ($txt | ConvertFrom-Json)
}

function Rodada {
  $ignorar = @("_processados", "_erros", "_nao_reconhecidos")
  $arquivos = Get-ChildItem -LiteralPath $entrada -Filter *.pdf -File -Recurse:$subpastas |
    Where-Object { $rel = $_.FullName.Substring($entrada.Length).TrimStart("\"); -not ($ignorar | Where-Object { $rel.StartsWith($_) }) } |
    Where-Object { ((Get-Date) - $_.LastWriteTime).TotalSeconds -gt 15 } |
    Sort-Object LastWriteTime | Select-Object -First 200
  foreach ($f in $arquivos) {
    try {
      $r = Enviar $f
      if ($r.copiaLocal -and $copias) {
        $alvo = Join-Path $copias ($r.copiaLocal -replace "/", "\")
        New-Item -ItemType Directory -Force -Path (Split-Path $alvo) | Out-Null
        Copy-Item -LiteralPath $f.FullName -Destination $alvo -Force
      }
      Registrar ("{0}  [{1}] {2}" -f $f.Name, $r.status, $r.mensagem)
      if ($r.status -eq "sem_template") { Mover-Para $f.FullName "_nao_reconhecidos" }
      elseif ($r.status -eq "erro") { Mover-Para $f.FullName "_erros" }
      else { Mover-Para $f.FullName "_processados" }
    } catch {
      Registrar ("{0}  [falha] {1}" -f $f.Name, $_.Exception.Message)
      if ($_.Exception.Message -match "HTTP (401|403)") { Registrar "Token inválido: corrija o econtinuo.json."; return }
    }
  }
}

if (-not (Test-Path $entrada)) { Registrar "Pasta de entrada não existe: $entrada"; exit 1 }
if (-not (Testar-Conexao)) { if ($Testar -or $UmaVez) { exit 1 } }
if ($Testar) { exit 0 }
Registrar "Vigiando $entrada (a cada $intervalo s). Feche a janela para parar."
do {
  try { Rodada } catch { Registrar "Erro na rodada: $($_.Exception.Message)" }
  if ($UmaVez) { break }
  Start-Sleep -Seconds $intervalo
} while ($true)
