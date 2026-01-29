# Test booking creation as customer
$ErrorActionPreference = "Stop"

Write-Host "=== Testing Customer Booking Creation ===" -ForegroundColor Cyan

# Step 1: Login as customer
Write-Host "1. Logging in as customer..."
$loginBody = @{
    email = "testcustomer@test.com"
    password = "Test@123"
} | ConvertTo-Json

try {
    $loginResponse = Invoke-RestMethod -Uri "http://localhost:5000/api/v1/auth/login" -Method POST -Body $loginBody -ContentType "application/json"
    $token = $loginResponse.data.tokens.accessToken
    Write-Host "   Login successful!" -ForegroundColor Green
} catch {
    Write-Host "   Login failed: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# Step 2: Get halls
Write-Host "2. Getting available halls..."
try {
    $hallsResponse = Invoke-RestMethod -Uri "http://localhost:5000/api/v1/halls" -Method GET
    $hallId = $hallsResponse.data.halls[0].id
    $hallName = $hallsResponse.data.halls[0].name
    Write-Host "   Using hall: $hallName ($hallId)" -ForegroundColor Green
} catch {
    Write-Host "   Failed to get halls: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# Step 3: Create booking
Write-Host "3. Creating booking..."
$bookingBody = @{
    hallIds = @($hallId)
    eventDate = "2026-03-15"
    eventType = "BIRTHDAY"
    eventDetails = @{
        name = "Customer Test Birthday Party"
        description = "Testing customer to admin booking flow"
        startTime = "10:00"
        endTime = "18:00"
    }
    guestCount = @{
        expected = 150
    }
} | ConvertTo-Json -Depth 3

try {
    $bookingResponse = Invoke-RestMethod -Uri "http://localhost:5000/api/v1/bookings" -Method POST -Body $bookingBody -ContentType "application/json" -Headers @{Authorization="Bearer $token"}
    $bookingNumber = $bookingResponse.data.booking.bookingNumber
    $status = $bookingResponse.data.booking.status
    Write-Host "   Booking created successfully!" -ForegroundColor Green
    Write-Host "   Booking Number: $bookingNumber" -ForegroundColor Yellow
    Write-Host "   Status: $status" -ForegroundColor Yellow
} catch {
    $errorBody = $_.ErrorDetails.Message
    Write-Host "   Booking creation failed!" -ForegroundColor Red
    Write-Host "   Error: $errorBody" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "=== SUCCESS ===" -ForegroundColor Green
Write-Host "Booking $bookingNumber created with status $status"
Write-Host "This should now be visible in Admin1 dashboard under 'Pending Review'"
Write-Host ""
Write-Host "To verify, go to: http://localhost:3000/admin1"
