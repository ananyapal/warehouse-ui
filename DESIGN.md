# Warehouse Management System

## Problem overview

The warehouse has 25 locations arranged in a 5x5 grid. A1 is the entry and exit point for pallets, leaving 24 locations for storage.

Each storage location can hold one pallet at a time. Since the assignment assumes that transfers are immediate, the application does not need to simulate shuttle movement or calculate routes.

## Tech stack

- Frontend: React, TypeScript
- Backend: Python, Django REST Framework
- Local database: SQLite
- Testing: Playwright

## Database design

### Location

Each location has a unique code and a boolean field to identify whether it is a transfer point.

I decided not to store occupancy separately because it can be determined by checking if a pallet exists at that location. This avoids maintaining the same information in two places.

### Pallet

The pallet stores the pallet number, barcode, product name, quantity and storage location.

I used a one-to-one relationship between Pallet and Location because each location can hold at most one pallet. I also added a timestamp to keep track of when a pallet was loaded.

Occupied locations are protected from accidental deletion through the ORM.

### Shuttle

The shuttle model stores its identifier, status and battery percentage. Since transfers are immediate, I kept the shuttle as a read-only resource for the application rather than simulating its movement.

A database constraint ensures that the battery percentage stays between 0 and 100.

### OccupancyHistory

Current pallet records only reflect the present warehouse state, so I chose to store historical occupancy separately.

Each date has one occupancy record. Free capacity is calculated by subtracting the occupied count from 24.

The database restricts occupancy to values between 0 and 24.

The initial history uses synthetic data. The daily occupancy record is updated whenever a pallet is loaded or unloaded. For days without operations, the previous known occupancy value is carried forward.

## Assumptions

- Pallet numbers and barcodes are unique among pallets currently in storage.
- The barcode identifies the pallet, not individual products.
- Quantity represents the number of product units and must be greater than zero.
- A1 cannot be used for permanent storage.
- The shuttle's status and battery percentage will be stored in the database without simulating physical movement.

## Database initialization

I used a custom Django management command to initialize the warehouse data so that the setup can be reproduced on a fresh database.

The location setup uses get_or_create() to avoid inserting duplicate locations when the command is run multiple times.

The grid is generated using rows 1 to 5 and columns A to E, with A1 marked as the transfer point.

The initial warehouse contains eight sample pallets with different products and quantities. This provides a mix of occupied and free locations for demonstrating and testing both loading and unloading.

Sample stock should only be initialized during the initial setup so that rerunning the seed command does not restore previously unloaded pallets or interfere with existing warehouse stock.

The initial data includes eight sample pallets, one shuttle and seven days of occupancy history. The previous six days use synthetic occupancy values, while today's value is calculated from the actual pallet count.

I use existing occupancy history to determine whether the warehouse has already been initialized. This prevents the seed command from restoring previously unloaded pallets. Existing stock is also checked before inserting sample pallets.

The initialization runs inside a database transaction to avoid leaving partially initialized data if an operation fails.

## API design

The backend uses REST endpoints under the /api/ prefix. URL routing is separated between the project configuration and the warehouse app.

The locations endpoint returns all warehouse locations along with their associated pallet details using nested serializers. This simplifies rendering the warehouse grid on the frontend.

I used select_related() to retrieve locations and their associated pallets in a single database query, avoiding unnecessary queries during repeated map refreshes.

The shuttle endpoint returns the stored identifier, status and battery percentage. It returns a 404 response if the shuttle record is missing.

The dashboard endpoint combines current warehouse statistics with historical occupancy records. Current occupancy is calculated from the pallet table, and free capacity is derived from the number of storage locations.

The chart covers the last seven days, including today. For days without recorded activity, the last known occupancy is carried forward. Today's value comes directly from the current pallet count. If no previous occupancy value is known, the value is left unknown instead of assuming the warehouse was empty.

### Stock operations

The load endpoint uses a request serializer to validate and normalize incoming pallet details. The view then checks destination availability, transfer point restrictions and pallet identifier uniqueness before creating the pallet.

Pallet creation and occupancy history updates are performed within an atomic database transaction. If either operation fails, both changes are rolled back. Database constraints enforce unique pallet numbers, barcodes and single occupancy per storage location.

Concurrent stock operations can update the same occupancy history record, even when they involve different storage locations. To prevent inconsistent updates, A1 is used as a shared database lock, allowing only one stock-changing transaction at a time on databases supporting row-level locking. The lock is released when the transaction completes.

SQLite does not support row-level locking through `select_for_update()`. The local database is configured to use IMMEDIATE transactions with a 20-second timeout to help serialize concurrent writes. Database constraints provide additional protection against duplicate identifiers and double occupancy. Database lock errors remain possible under contention.

Occupancy history is updated whenever stock changes. One record is maintained per day, representing the latest occupancy for that date.

The unload endpoint accepts a source location code and checks that the location exists, is not the transfer point and contains a pallet. Unloading logically transfers the pallet through A1 and removes it from inventory without modifying the storage location itself. Pallet deletion and occupancy history updates reuse the same transaction and locking approach as the load endpoint.

Loading and unloading are modelled as immediate logical stock operations. Since physical shuttle movement is outside the scope of the application, pallets are created directly at their destination during loading and removed from inventory during unloading. A1 remains a transient transfer point and does not hold persistent stock.

### Authentication and authorization

The application reuses Django's built-in User and Group models for account management and role assignment.

DRF token authentication is used to keep authentication simple and support explicit token revocation when user access changes. The React frontend sends the token in the Authorization header with each authenticated API request, avoiding the need for cross-site session cookies.

API endpoints require authentication by default. Public endpoints, such as login, explicitly override this restriction.

Role-based permissions are enforced on the backend and reflected in the frontend. Hiding restricted features in the UI is not treated as a substitute for backend authorization.

DRF tokens do not expire automatically. Explicit token revocation is used to manage logout and relevant account changes.

Application roles are represented using Django Groups. Each demo user is assigned one role: admin, auditor or technician.

The seed command reads demo credentials from environment variables and creates or updates the corresponding accounts. Passwords are hashed using Django's built-in authentication utilities rather than stored directly.

Account deactivation uses Django's existing is_active field, allowing access to be removed without deleting the user record.

Role-based authorization is implemented using custom DRF permission classes. Stock operations are restricted to admins and technicians, while the historical dashboard is restricted to admins and auditors. User administration is restricted to admins.

Permission checks run before the view's business logic, keeping authorization separate from warehouse operations. Requests with missing or invalid authentication receive HTTP 401, while authenticated users without the required role receive HTTP 403.

### User administration

Admins can list users, create auditor and technician accounts, change roles, reset passwords and manage account access.

Accounts are deactivated rather than permanently deleted when access is removed. Existing authentication tokens are revoked when passwords, roles or account status change.

Password hashing is handled by Django's built-in authentication utilities. New and reset passwords require at least 12 characters.

Admin accounts are protected from modification through these endpoints to prevent accidental administrative lockout.

### Frontend architecture

The frontend is built using React, TypeScript and Vite. TypeScript interfaces define the data exchanged with the backend, while a shared API client handles HTTP requests, authorization headers and error responses.

Authentication tokens are stored in session storage and validated through the current-user endpoint when the application reloads.

The warehouse map displays all 25 locations, with text labels and colours distinguishing free storage, occupied storage and the transfer point. The application polls the backend every three seconds and refreshes warehouse state immediately after successful stock operations.

Available navigation and operations depend on the authenticated user's role. Backend permissions remain the authoritative access control.

The occupancy dashboard uses CSS-based stacked bar charts and tabular data without an additional charting dependency. Responsive CSS layouts support smaller screens.

### Testing approach

Playwright tests exercise the running frontend, API and database through Chromium.

The automated suite covers admin navigation, auditor read-only access, technician stock operations and cross-session inventory updates.

Tests read evaluation credentials from environment variables. The technician test generates unique pallet identifiers, selects an available storage location and unloads the test pallet after verifying the operation.

### Limitations and trade-offs

- The frontend uses a single main application component to reduce implementation overhead. Larger applications would benefit from splitting features into independent components.
- Polling was chosen over WebSockets because the warehouse is small and near-real-time updates are sufficient.
- Authentication tokens require explicit revocation and do not automatically expire.
- Historical sample data represents synthetic daily occupancy rather than an actual historical warehouse event log.
- Physical shuttle movement and hardware integration are outside the application scope.
- Automated tests cover primary workflows but are not exhaustive. Mobile layout and additional concurrency scenarios require further verification.
- If an automated stock-operation test fails after loading a pallet, manual cleanup may be necessary.