# Bankquet Project

Bankquet is a full-stack web application for managing banquet hall bookings, user authentication, notifications, payments, and administration. The project is organized into two main folders: `backend` (Node.js/TypeScript API) and `frontend` (Next.js/React UI).

---

## Table of Contents
- [Features](#features)
- [Project Structure](#project-structure)
- [Backend](#backend)
- [Frontend](#frontend)
- [Setup & Installation](#setup--installation)
- [Scripts](#scripts)
- [Testing](#testing)
- [Logs](#logs)
- [License](#license)

---

## Features
- User registration, login, and profile management
- Banquet hall listing, availability, and booking
- Admin panel for managing users, halls, and bookings
- Payment processing and invoice generation
- Real-time notifications and socket support
- Audit and HTTP logging

---

## Project Structure
```
Bankquet/
│
├── backend/         # Node.js/Express API (TypeScript)
├── frontend/        # Next.js/React frontend
├── logs/            # Audit and HTTP logs
├── test-*.ps1       # PowerShell test scripts
└── README.md        # Project overview (this file)
```

---

## Backend
- **Location:** `backend/`
- **Tech Stack:** Node.js, Express, TypeScript, MongoDB
- **Key Folders:**
  - `src/controllers/` — API controllers
  - `src/models/` — Mongoose models
  - `src/routes/` — Express routes
  - `src/services/` — Business logic
  - `src/middleware/` — Auth, error, security, validation
  - `src/utils/` — Utility functions (JWT, logger, errors)
  - `src/socket/` — Real-time socket logic
  - `src/scripts/` — Seed scripts
  - `logs/` — Audit and HTTP logs
- **Entry Point:** `src/server.ts`
- **Config:** `src/config/`

### Backend Setup
1. `cd backend`
2. Install dependencies: `npm install`
3. Configure environment variables as needed
4. Start server: `npm run dev` or `npm start`

---

## Frontend
- **Location:** `frontend/`
- **Tech Stack:** Next.js, React, TypeScript, Tailwind CSS
- **Key Folders:**
  - `src/app/` — App routes and pages
  - `src/components/` — UI components
  - `src/lib/` — API and utility functions
  - `src/store/` — State management
  - `public/` — Static assets
- **Entry Point:** `src/app/page.tsx`

### Frontend Setup
1. `cd frontend`
2. Install dependencies: `npm install`
3. Start development server: `npm run dev`

---

## Setup & Installation
1. Clone the repository
2. Follow backend and frontend setup instructions above
3. Ensure MongoDB is running and accessible
4. Configure environment variables for both backend and frontend as needed

---

## Scripts
- **Backend:**
  - `npm run dev` — Start backend in development mode
  - `npm start` — Start backend in production mode
  - `npm run seed` — Seed database with initial data
- **Frontend:**
  - `npm run dev` — Start frontend in development mode
  - `npm run build` — Build frontend for production
  - `npm start` — Start frontend in production mode
- **Testing:**
  - PowerShell scripts (`test-*.ps1`) for API and booking tests

---

## Testing
- Use provided PowerShell scripts in the root and backend folders to test API endpoints and booking flows.
- Add your own tests as needed.

---

## Logs
- Logs are stored in the `logs/` folder, with subfolders for `audit` and `http` logs.
- Backend also maintains its own logs in `backend/logs/`.

---

## License
This project is licensed under the MIT License.
