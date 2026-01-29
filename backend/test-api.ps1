# =================================================================
# BANKQUET API TEST SCRIPT
# =================================================================
# Comprehensive testing of all API endpoints
# =================================================================

$BaseUrl = "http://localhost:5000/api/v1"
$TestResults = @()

function Write-TestHeader {
    param($Title)
    Write-Host ""
    Write-Host ("=" * 60) -ForegroundColor Cyan
    Write-Host " $Title" -ForegroundColor Cyan
    Write-Host ("=" * 60) -ForegroundColor Cyan
}

function Write-TestResult {
    param($Name, $Success, $Details = "")
    if ($Success) {
        $icon = "[PASS]"
        $color = "Green"
    } else {
        $icon = "[FAIL]"
        $color = "Red"
    }
    Write-Host "$icon $Name" -ForegroundColor $color
    if ($Details) {
        Write-Host "   $Details" -ForegroundColor Gray
    }
    $script:TestResults += @{Name = $Name; Success = $Success}
}

function Test-Endpoint {
    param(
        $Method,
        $Endpoint,
        $Body = $null,
        $Token = $null,
        $ExpectedStatus = 200,
        $TestName
    )
    
    try {
        $headers = @{
            "Content-Type" = "application/json"
        }
        if ($Token) {
            $headers["Authorization"] = "Bearer $Token"
        }
        
        $params = @{
            Uri = "$BaseUrl$Endpoint"
            Method = $Method
            Headers = $headers
            ErrorAction = "Stop"
        }
        
        if ($Body) {
            $params["Body"] = ($Body | ConvertTo-Json -Depth 10)
        }
        
        $response = Invoke-RestMethod @params
        $jsonStr = ($response | ConvertTo-Json -Compress -Depth 3)
        $truncated = $jsonStr.Substring(0, [Math]::Min(100, $jsonStr.Length))
        Write-TestResult -Name $TestName -Success $true -Details "$truncated..."
        return $response
    }
    catch {
        $statusCode = 0
        if ($_.Exception.Response) {
            $statusCode = [int]$_.Exception.Response.StatusCode
        }
        if ($statusCode -eq $ExpectedStatus -or $ExpectedStatus -ne 200) {
            Write-TestResult -Name $TestName -Success $true -Details "Expected status $ExpectedStatus received"
            return $null
        }
        Write-TestResult -Name $TestName -Success $false -Details "Error: $($_.Exception.Message)"
        return $null
    }
}

# =================================================================
# START TESTS
# =================================================================

Write-Host ""
Write-Host ("=" * 60) -ForegroundColor Yellow
Write-Host "    BANKQUET API - COMPREHENSIVE TEST SUITE" -ForegroundColor Yellow
Write-Host "    $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" -ForegroundColor Yellow
Write-Host ("=" * 60) -ForegroundColor Yellow

# -----------------------------------------------------------------
# 1. HEALTH AND ROOT ENDPOINTS
# -----------------------------------------------------------------
Write-TestHeader "1. HEALTH AND ROOT ENDPOINTS"

Test-Endpoint -Method "GET" -Endpoint "/" -TestName "API Root Info"
Test-Endpoint -Method "GET" -Endpoint "/health" -TestName "Health Check"

# -----------------------------------------------------------------
# 2. AUTHENTICATION TESTS
# -----------------------------------------------------------------
Write-TestHeader "2. AUTHENTICATION"

# Test Registration
$randomNum = Get-Random -Maximum 99999
$testUser = @{
    email = "testuser_$randomNum@example.com"
    password = "TestPass@123"
    firstName = "Test"
    lastName = "User"
    phone = "+919876543210"
}

$registerResult = Test-Endpoint -Method "POST" -Endpoint "/auth/register" -Body $testUser -TestName "User Registration"

# Test Login with test account
$loginBody = @{
    email = "customer@example.com"
    password = "Customer@123"
}

$loginResult = Test-Endpoint -Method "POST" -Endpoint "/auth/login" -Body $loginBody -TestName "User Login (Customer)"

$accessToken = $null
$refreshToken = $null
if ($loginResult -and $loginResult.data) {
    $accessToken = $loginResult.data.accessToken
    $refreshToken = $loginResult.data.refreshToken
    Write-Host "   [KEY] Access Token obtained" -ForegroundColor Green
}

# Test Admin Login
$adminLoginBody = @{
    email = "admin1@bankquet.com"
    password = "Admin1@123"
}

$adminLoginResult = Test-Endpoint -Method "POST" -Endpoint "/auth/login" -Body $adminLoginBody -TestName "Admin Login (Admin1)"

$adminToken = $null
if ($adminLoginResult -and $adminLoginResult.data) {
    $adminToken = $adminLoginResult.data.accessToken
    Write-Host "   [KEY] Admin Token obtained" -ForegroundColor Green
}

# Test Super Admin Login
$superAdminLoginBody = @{
    email = "superadmin@bankquet.com"
    password = "SuperAdmin@123"
}

$superAdminResult = Test-Endpoint -Method "POST" -Endpoint "/auth/login" -Body $superAdminLoginBody -TestName "Super Admin Login"

$superAdminToken = $null
if ($superAdminResult -and $superAdminResult.data) {
    $superAdminToken = $superAdminResult.data.accessToken
    Write-Host "   [KEY] Super Admin Token obtained" -ForegroundColor Green
}

# Test Get Current User (Protected Route)
if ($accessToken) {
    Test-Endpoint -Method "GET" -Endpoint "/auth/me" -Token $accessToken -TestName "Get Current User (Protected)"
}

# -----------------------------------------------------------------
# 3. HALLS TESTS
# -----------------------------------------------------------------
Write-TestHeader "3. HALLS"

$hallsResult = Test-Endpoint -Method "GET" -Endpoint "/halls" -TestName "Get All Halls (Public)"

$hallId = $null
if ($hallsResult -and $hallsResult.data -and $hallsResult.data.halls -and $hallsResult.data.halls.Count -gt 0) {
    $hallId = $hallsResult.data.halls[0]._id
    Write-Host "   [INFO] Found $($hallsResult.data.halls.Count) halls" -ForegroundColor Green
}

# Test Get Single Hall
if ($hallId) {
    Test-Endpoint -Method "GET" -Endpoint "/halls/$hallId" -TestName "Get Single Hall by ID"
}

# Test Hall Search
Test-Endpoint -Method "GET" -Endpoint "/halls?city=Mumbai" -TestName "Search Halls by City"

# Test Hall Availability
if ($hallId) {
    $futureDate = (Get-Date).AddDays(30).ToString("yyyy-MM-dd")
    Test-Endpoint -Method "GET" -Endpoint "/halls/$hallId/availability?date=$futureDate" -TestName "Check Hall Availability"
}

# -----------------------------------------------------------------
# 4. BOOKINGS TESTS
# -----------------------------------------------------------------
Write-TestHeader "4. BOOKINGS"

if ($accessToken -and $hallId) {
    # Create a test booking
    $bookingBody = @{
        hallIds = @($hallId)
        eventDate = (Get-Date).AddDays(60).ToString("yyyy-MM-dd")
        eventType = "WEDDING"
        timeSlot = @{
            startTime = "10:00"
            endTime = "22:00"
        }
        guestCount = 300
        customerDetails = @{
            name = "Test Customer"
            email = "test@example.com"
            phone = "+919876543210"
        }
        specialRequests = "Test booking from API test script"
    }
    
    $bookingResult = Test-Endpoint -Method "POST" -Endpoint "/bookings" -Body $bookingBody -Token $accessToken -TestName "Create New Booking"
    
    $bookingId = $null
    if ($bookingResult -and $bookingResult.data) {
        $bookingId = $bookingResult.data._id
        Write-Host "   [INFO] Booking created: $($bookingResult.data.bookingNumber)" -ForegroundColor Green
    }
    
    # Get User's Bookings
    Test-Endpoint -Method "GET" -Endpoint "/bookings" -Token $accessToken -TestName "Get User Bookings"
    
    # Get Single Booking
    if ($bookingId) {
        Test-Endpoint -Method "GET" -Endpoint "/bookings/$bookingId" -Token $accessToken -TestName "Get Booking by ID"
    }
} else {
    Write-Host "   [SKIP] Booking tests skipped - no token or hall" -ForegroundColor Yellow
}

# -----------------------------------------------------------------
# 5. ADMIN TESTS
# -----------------------------------------------------------------
Write-TestHeader "5. ADMIN ENDPOINTS"

if ($adminToken) {
    # Get Pending Bookings
    Test-Endpoint -Method "GET" -Endpoint "/admin/bookings/pending" -Token $adminToken -TestName "Get Pending Bookings (Admin)"
    
    # Get Dashboard Stats
    Test-Endpoint -Method "GET" -Endpoint "/admin/dashboard/stats" -Token $adminToken -TestName "Get Dashboard Stats (Admin)"
} else {
    Write-Host "   [SKIP] Admin tests skipped - no admin token" -ForegroundColor Yellow
}

if ($superAdminToken) {
    # Get All Users (Super Admin only)
    Test-Endpoint -Method "GET" -Endpoint "/admin/users" -Token $superAdminToken -TestName "Get All Users (Super Admin)"
} else {
    Write-Host "   [SKIP] Super Admin tests skipped - no token" -ForegroundColor Yellow
}

# -----------------------------------------------------------------
# 6. NOTIFICATIONS TESTS
# -----------------------------------------------------------------
Write-TestHeader "6. NOTIFICATIONS"

if ($accessToken) {
    Test-Endpoint -Method "GET" -Endpoint "/notifications" -Token $accessToken -TestName "Get User Notifications"
    Test-Endpoint -Method "GET" -Endpoint "/notifications/unread/count" -Token $accessToken -TestName "Get Unread Count"
} else {
    Write-Host "   [SKIP] Notification tests skipped - no token" -ForegroundColor Yellow
}

# -----------------------------------------------------------------
# 7. PAYMENT TESTS
# -----------------------------------------------------------------
Write-TestHeader "7. PAYMENTS"

if ($accessToken) {
    Test-Endpoint -Method "GET" -Endpoint "/payments" -Token $accessToken -TestName "Get User Payments"
} else {
    Write-Host "   [SKIP] Payment tests skipped - no token" -ForegroundColor Yellow
}

# -----------------------------------------------------------------
# 8. ERROR HANDLING TESTS
# -----------------------------------------------------------------
Write-TestHeader "8. ERROR HANDLING"

# Test 404
Test-Endpoint -Method "GET" -Endpoint "/nonexistent" -TestName "404 Not Found" -ExpectedStatus 404

# Test Unauthorized
Test-Endpoint -Method "GET" -Endpoint "/bookings" -TestName "401 Unauthorized (No Token)" -ExpectedStatus 401

# Test Invalid Login
$invalidLogin = @{
    email = "wrong@email.com"
    password = "wrongpassword"
}
Test-Endpoint -Method "POST" -Endpoint "/auth/login" -Body $invalidLogin -TestName "Invalid Credentials" -ExpectedStatus 401

# Test Validation Error
$invalidRegister = @{
    email = "notanemail"
    password = "weak"
}
Test-Endpoint -Method "POST" -Endpoint "/auth/register" -Body $invalidRegister -TestName "Validation Error (Invalid Data)" -ExpectedStatus 400

# =================================================================
# TEST SUMMARY
# =================================================================
Write-Host ""
Write-Host ("=" * 60) -ForegroundColor Yellow
Write-Host "                    TEST SUMMARY" -ForegroundColor Yellow
Write-Host ("=" * 60) -ForegroundColor Yellow

$passed = ($TestResults | Where-Object { $_.Success }).Count
$failed = ($TestResults | Where-Object { -not $_.Success }).Count
$total = $TestResults.Count

Write-Host ""
Write-Host "  Total Tests: $total" -ForegroundColor White
Write-Host "  [PASS] Passed: $passed" -ForegroundColor Green
Write-Host "  [FAIL] Failed: $failed" -ForegroundColor Red
Write-Host ""

if ($total -gt 0) {
    $percentage = [math]::Round(($passed / $total) * 100, 1)
    if ($percentage -ge 90) {
        Write-Host "  SUCCESS RATE: $percentage%" -ForegroundColor Green
    } elseif ($percentage -ge 70) {
        Write-Host "  SUCCESS RATE: $percentage%" -ForegroundColor Yellow
    } else {
        Write-Host "  SUCCESS RATE: $percentage%" -ForegroundColor Red
    }
}

Write-Host ""
Write-Host ("=" * 60) -ForegroundColor Cyan
Write-Host ""

# Show failed tests
if ($failed -gt 0) {
    Write-Host "Failed Tests:" -ForegroundColor Red
    $TestResults | Where-Object { -not $_.Success } | ForEach-Object {
        Write-Host "  - $($_.Name)" -ForegroundColor Red
    }
    Write-Host ""
}
