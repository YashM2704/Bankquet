$ErrorActionPreference = "Continue"

Write-Host "Testing Admin1 Approve Documents..." -ForegroundColor Cyan

# Login as Admin1
$login = @{email="admin1@bankquet.com"; password="Admin1@123"} | ConvertTo-Json
try {
    $resp = Invoke-RestMethod -Uri "http://localhost:5000/api/v1/auth/login" -Method POST -Body $login -ContentType "application/json"
    $token = $resp.data.tokens.accessToken
    Write-Host "Admin1 logged in successfully" -ForegroundColor Green
} catch {
    Write-Host "Login failed: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# Get pending bookings
try {
    $bookings = Invoke-RestMethod -Uri "http://localhost:5000/api/v1/bookings?status=ACTION_PENDING" -Method GET -Headers @{Authorization="Bearer $token"}
    Write-Host "Found $($bookings.data.bookings.Count) pending bookings" -ForegroundColor Yellow
    
    if ($bookings.data.bookings.Count -eq 0) {
        Write-Host "No pending bookings to approve" -ForegroundColor Yellow
        exit 0
    }
    
    $booking = $bookings.data.bookings[0]
    Write-Host "Booking ID: $($booking._id)" -ForegroundColor Cyan
    Write-Host "Booking Number: $($booking.bookingNumber)" -ForegroundColor Cyan
    Write-Host "Status: $($booking.status)" -ForegroundColor Cyan
} catch {
    Write-Host "Failed to get bookings: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "Details: $($_.ErrorDetails.Message)" -ForegroundColor Red
    exit 1
}

# Try to approve
$bookingId = $booking._id
Write-Host "`nAttempting to approve booking $bookingId..." -ForegroundColor Cyan

try {
    $result = Invoke-WebRequest -Uri "http://localhost:5000/api/v1/bookings/$bookingId/approve-documents" -Method POST -Headers @{Authorization="Bearer $token";"Content-Type"="application/json"} -Body '{"note":"Test approval"}' -UseBasicParsing
    Write-Host "Success! Status: $($result.StatusCode)" -ForegroundColor Green
    Write-Host "Response: $($result.Content)" -ForegroundColor Green
} catch {
    Write-Host "Approval failed!" -ForegroundColor Red
    Write-Host "Status Code: $($_.Exception.Response.StatusCode.value__)" -ForegroundColor Red
    $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
    $reader.BaseStream.Position = 0
    $responseBody = $reader.ReadToEnd()
    Write-Host "Error Response: $responseBody" -ForegroundColor Red
}
