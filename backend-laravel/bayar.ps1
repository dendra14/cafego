$base = "http://127.0.0.1:8000/api/v1"
$key  = (Select-String -Path .env -Pattern '^MIDTRANS_SERVER_KEY=').Line.Split('=',2)[1].Trim('"')

$code = "CG-20261102-0003"
$amt  = "25000.00"

$sha = [System.Security.Cryptography.SHA512]::Create()
$sig = ($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes("${code}200${amt}${key}")) | ForEach-Object { $_.ToString("x2") }) -join ""

$body = @{
    order_id           = "CG-20261102-0006"
    status_code        = "200"
    gross_amount       = "25000.00"
    transaction_status = "settlement"
    signature_key      = $sig
} | ConvertTo-Json

$r = Invoke-RestMethod -Method Post "$base/payments/notification" -ContentType "application/json" -Body $body
Write-Host $r.message