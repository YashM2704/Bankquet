# 🏛️ Bankquet Backend API

> Enterprise-grade Banquet Hall Booking System - Backend API

## 🚀 Features

### Core Features
- **Multi-tenant Architecture** - Support for multiple organizations
- **Role-Based Access Control (RBAC)** - 5 user roles with granular permissions
- **Attribute-Based Access Control (ABAC)** - Permission-based authorization
- **Booking State Machine** - 9-state workflow with strict transitions
- **Atomic Multi-Hall Booking** - MongoDB transactions for consistency
- **Real-time Updates** - Socket.IO for instant notifications
- **360° Virtual Tours** - Three.js-ready panorama configuration

### Security Features
- JWT + Refresh Token Rotation
- Rate Limiting (General, Auth, Password Reset)
- CORS, Helmet, XSS Protection
- MongoDB Query Sanitization
- Password Hashing (bcrypt, 12 rounds)
- Account Lockout Protection

## 📋 User Roles

| Role | Description | Key Permissions |
|------|-------------|-----------------|
| **Customer** | End users who book halls | Create bookings, view own data |
| **Admin 1** | Document Verifier | Verify/reject documents |
| **Admin 2** | Payment Manager | Manage availability, verify payments |
| **Admin 3** | Final Approver | Final approval/rejection |
| **Super Admin** | System Administrator | Full access, user management |

## 🔄 Booking State Machine

```
ACTION_PENDING → DOCUMENTS_VERIFIED → PAYMENT_REQUESTED → 
PAYMENT_PENDING → PAYMENT_VERIFIED → FINAL_APPROVED
                                           ↓
ACTION_PENDING → DOCUMENT_CHANGES_REQUESTED ← (loop)
                                           ↓
              → DOCUMENTS_REJECTED
              → FINAL_REJECTED
              → CANCELLED
```

## 🛠️ Tech Stack

- **Runtime**: Node.js 20+
- **Framework**: Express.js
- **Language**: TypeScript (strict mode)
- **Database**: MongoDB with Mongoose
- **Real-time**: Socket.IO
- **Validation**: Zod
- **Auth**: JWT + bcrypt
- **Logging**: Winston

## 📁 Project Structure

```
backend/
├── src/
│   ├── config/          # Configuration & database
│   ├── constants/       # System constants
│   ├── controllers/     # HTTP request handlers
│   ├── events/          # Domain event system
│   ├── middleware/      # Express middleware
│   ├── models/          # MongoDB schemas
│   ├── routes/          # API routes
│   ├── scripts/         # CLI scripts (seed, migrate)
│   ├── services/        # Business logic
│   ├── socket/          # Socket.IO setup
│   ├── types/           # TypeScript types
│   ├── utils/           # Utility functions
│   └── server.ts        # Entry point
├── logs/                # Log files
├── .env.example         # Environment template
├── package.json
└── tsconfig.json
```

## 🚀 Getting Started

### Prerequisites

- Node.js 20+
- MongoDB 6+ (with replica set for transactions)
- Redis (optional, for caching)

### Installation

1. **Clone and install dependencies**
```bash
cd backend
npm install
```

2. **Configure environment**
```bash
cp .env.example .env
# Edit .env with your configuration
```

3. **Set up MongoDB Replica Set** (required for transactions)
```bash
# Option 1: Using Docker
docker run -d --name mongo-rs -p 27017:27017 mongo:6 --replSet rs0

# Initialize replica set
docker exec -it mongo-rs mongosh --eval "rs.initiate()"

# Option 2: Local MongoDB
# Add to mongod.conf:
# replication:
#   replSetName: "rs0"
```

4. **Seed the database**
```bash
npm run db:seed
```

5. **Start development server**
```bash
npm run dev
```

## 📡 API Endpoints

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/auth/register` | Register new user |
| POST | `/api/v1/auth/login` | Login user |
| POST | `/api/v1/auth/refresh` | Refresh tokens |
| POST | `/api/v1/auth/logout` | Logout user |
| POST | `/api/v1/auth/change-password` | Change password |
| GET | `/api/v1/auth/me` | Get current user |

### Bookings
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/bookings` | Create booking |
| GET | `/api/v1/bookings` | List bookings |
| GET | `/api/v1/bookings/:id` | Get booking |
| POST | `/api/v1/bookings/:id/cancel` | Cancel booking |

### Admin Workflow
| Method | Endpoint | Description | Role |
|--------|----------|-------------|------|
| GET | `/api/v1/admin/bookings/pending-documents` | Get pending docs | Admin 1 |
| POST | `/api/v1/admin/bookings/:id/approve-documents` | Approve docs | Admin 1 |
| POST | `/api/v1/admin/bookings/:id/request-changes` | Request changes | Admin 1 |
| POST | `/api/v1/admin/bookings/:id/request-payment` | Request payment | Admin 2 |
| POST | `/api/v1/admin/bookings/:id/verify-payment` | Verify payment | Admin 2 |
| POST | `/api/v1/admin/bookings/:id/final-approve` | Final approve | Admin 3 |

### Halls
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/halls` | Search halls |
| GET | `/api/v1/halls/:id` | Get hall details |
| GET | `/api/v1/halls/:id/availability` | Check availability |
| GET | `/api/v1/halls/:id/calendar` | Availability calendar |

### Payments
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/payments/initiate` | Initiate payment |
| POST | `/api/v1/payments/:id/verify` | Verify payment |
| POST | `/api/v1/payments/:id/refund` | Process refund |

## 🔌 WebSocket Events

### Client Events (Emit)
- `booking:subscribe` - Subscribe to booking updates
- `booking:unsubscribe` - Unsubscribe from booking
- `hall:subscribe` - Subscribe to hall availability

### Server Events (Listen)
- `booking:status_update` - Booking status changed
- `payment:update` - Payment status changed
- `notification` - New notification
- `hall:availability_update` - Hall availability changed

## 📝 Scripts

```bash
# Development
npm run dev          # Start with hot reload

# Build & Production
npm run build        # Compile TypeScript
npm start            # Run production server

# Database
npm run db:seed      # Seed database

# Code Quality
npm run lint         # Run ESLint
npm run lint:fix     # Fix lint errors
npm test             # Run tests
```

## 🔐 Test Accounts

After running `npm run db:seed`:

| Role | Email | Password |
|------|-------|----------|
| Super Admin | superadmin@bankquet.com | SuperAdmin@123 |
| Admin 1 | admin1@bankquet.com | Admin1@123 |
| Admin 2 | admin2@bankquet.com | Admin2@123 |
| Admin 3 | admin3@bankquet.com | Admin3@123 |
| Customer | customer@example.com | Customer@123 |

## 🧪 API Testing

Import the Postman collection or use the following curl examples:

```bash
# Register
curl -X POST http://localhost:5000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"Test@123","firstName":"Test","lastName":"User","phone":"+911234567890"}'

# Login
curl -X POST http://localhost:5000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"Test@123"}'

# Get Halls
curl http://localhost:5000/api/v1/halls

# Health Check
curl http://localhost:5000/api/v1/health
```

## 📊 Logging

Logs are stored in the `logs/` directory:
- `combined.log` - All logs
- `error.log` - Error logs only
- `audit.log` - Audit trail for compliance

## 🔧 Configuration

Key environment variables:

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | 5000 |
| `MONGODB_URI` | MongoDB connection string | - |
| `JWT_ACCESS_SECRET` | JWT signing key | - |
| `JWT_REFRESH_SECRET` | Refresh token key | - |
| `CORS_ORIGIN` | Allowed origins | localhost:3000 |
| `PAYMENT_GATEWAY` | mock/stripe/razorpay | mock |

## 📄 License

MIT License - see LICENSE file for details.

---

Built with ❤️ for enterprise-grade banquet management.
