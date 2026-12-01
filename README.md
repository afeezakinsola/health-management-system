CarePulse Clinic – Healthcare Management System
A secure, RESTful healthcare management system built with Node.js and Express. CarePulse Clinic provides healthcare professionals with an API for managing patient records, staff accounts, patient visits, and supporting medical documents.

The system includes authentication, role-based access control, audit logging, caching, request validation, automated testing, and API documentation.

🚀 Features
Authentication and Access Control
JWT-based authentication
Doctor and nurse account roles
Role-Based Access Control (RBAC)
Protected API routes
Staff account management
Role-restricted administrative operations
Patient Management
Patient registration and record management
Retrieve individual patient profiles
Update and delete patient records
Patient search and filtering
Pagination for patient records
Support for multiple patient visit dates through dateOfVisits
Patient medical document and attachment uploads
PDF export of patient records
Staff Management
Staff directory
Individual staff profile retrieval
Staff profile updates
Staff account deletion
Role-based staff management permissions
Performance and Reliability
Redis caching for patient-list requests
Automatic cache invalidation after patient record changes
Optimized pagination queries
Idempotency support for patient creation
Safe request retries using idempotency keys
Security
JWT authentication and authorization
Helmet security headers
Joi request validation
MongoDB query sanitization
HTTP Parameter Pollution (HPP) protection
CORS configuration
API rate limiting
Audit logging for relevant system activities
Logging and Monitoring
Morgan HTTP request logging
Winston application logging
Error and combined log files
Prometheus metrics endpoint
Automated Testing
Jest testing framework
Supertest API integration testing
Authentication and authorization tests
Patient management tests
Audit log and security tests
Latest test results:

Test suites: 7 passed
Tests: 82 passed
Statement coverage: 69.76%
Branch coverage: 60.20%
Function coverage: 69.66%
Line coverage: 70.09%
🛠 Technology Stack
Technology

Purpose

Node.js

JavaScript runtime

Express.js

REST API framework

MongoDB

Database

Mongoose

Database modelling

Redis

Caching

JWT

Authentication

Joi

Request validation

Multer

File uploads

PDFKit

PDF generation

Helmet

HTTP security headers

Morgan

HTTP request logging

Winston

Application logging

Prometheus Client

Metrics and monitoring

Jest

Automated testing

Supertest

API integration testing

Swagger UI

API documentation

🌐 Live Deployment
Production API:

https://phc-backend-v9mb.onrender.com

API Base Path:

https://phc-backend-v9mb.onrender.com/api/v1

Swagger API Documentation:

https://phc-backend-v9mb.onrender.com/api-docs/

📌 API Versioning
All API endpoints are organized under:

/api/v1

This provides a consistent API structure and allows future versions to be introduced without disrupting existing integrations.

📚 API Endpoints
Authentication
Method

Endpoint

Description

POST

/api/v1/auth/login

Authenticate a user

GET

/api/v1/auth/users

Retrieve staff accounts

GET

/api/v1/auth/users/:id

Retrieve an individual staff account

PATCH

/api/v1/auth/users/:id

Update a staff account

DELETE

/api/v1/auth/users/:id

Delete a staff account

Staff management endpoints require authentication and the appropriate role permissions.

Public staff registration is disabled in the current security configuration. Initial hospital setup and staff onboarding follow the secure onboarding workflow.

Patient Management
Method

Endpoint

Description

GET

/api/v1/patients

Retrieve patients with search, filtering and pagination

POST

/api/v1/patients

Register a patient

GET

/api/v1/patients/:id

Retrieve an individual patient

PATCH

/api/v1/patients/:id

Update a patient record

DELETE

/api/v1/patients/:id

Delete a patient record

GET

/api/v1/patients/:id/export

Export a patient record as PDF

Actual endpoint availability and request schemas are documented in Swagger.

⚡ Performance and Idempotency
CarePulse Clinic uses Redis to cache patient-list responses and reduce unnecessary database queries.

Cache invalidation is performed when relevant patient records are created, updated or deleted.

For supported requests, idempotency prevents duplicate operations when clients retry requests.

Include an idempotency key in the request headers:

Idempotency-Key: unique-request-key

Use a unique key for each logical operation. Reuse the same key when retrying that operation.

🔐 Authentication
Protected endpoints require a valid JWT access token.

Include the token in the request headers:

Authorization: Bearer <token>

The API checks authentication and user permissions before allowing access to protected resources.

🛡 Security and Onboarding
The system includes security controls for authentication, authorization, request validation, database query sanitization, HTTP headers, rate limiting and audit logging.

Public staff registration is disabled in the current version. Initial hospital setup and staff onboarding are handled through the secure onboarding workflow.

See CAREPULSE_SECURITY_PHASE1.md for details about:

Initial hospital setup
Secure staff invitations
Audit logging
Environment configuration
API examples
Database migration warnings
📊 Monitoring and Metrics
The API exposes a Prometheus metrics endpoint:

GET /metrics

This endpoint provides application metrics that can be used with Prometheus-compatible monitoring tools.

📁 Logging
Application logs are maintained using Winston.

Log files:

logs/combined.log
logs/error.log
Morgan handles HTTP request logging.

⚙️ Local Development Setup
Prerequisites
Node.js
npm
MongoDB
Redis
Installation
Clone the repository and navigate into the project directory.

git clone: https://github.com/afeezakinsola/health-management-system

Install dependencies:

npm install
Create your environment file:

cp .env.example .env
Configure the required environment variables, including database connectivity, Redis, JWT secrets, and frontend origins.

Start the development server:

npm run dev
The application requires MongoDB and Redis connectivity.

🧪 Running Tests
Run the complete automated test suite:

npm test
Run tests with coverage:

npm test -- --coverage
The current automated test suite contains 82 passing tests across seven test suites.

🚀 Deployment
The backend API is deployed on Render.

Production URL:

https://phc-backend-v9mb.onrender.com

Ensure that production environment variables, MongoDB connectivity, Redis connectivity, JWT secrets and frontend CORS origins are correctly configured before deployment.

👨‍💻 Author
Afeez Akinsola

Backend Developer | Node.js | Express.js | MongoDB | REST API Development

