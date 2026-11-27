# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Zero-Trust Default Deny**: Any path not explicitly matched in `/users/{userId}`, `/savedLocations/{locationId}`, `/weatherSnapshots/{snapshotId}`, or `/fieldReports/{reportId}` is unconditionally denied (`allow read, write: if false;`).
2. **Verified Identity Enforcement**: Every write (`create`, `update`, `delete`) requires `request.auth != null` AND `request.auth.token.email_verified == true`.
3. **Strict Ownership Invariant**:
   - In `/users/{userId}`, `userId` MUST equal `request.auth.uid`, and `incoming().ownerId == request.auth.uid`.
   - In `/savedLocations/{locationId}`, `/weatherSnapshots/{snapshotId}`, and `/fieldReports/{reportId}`, `ownerId` MUST equal `request.auth.uid` on creation and remain immutable (`incoming().ownerId == existing().ownerId`) on update.
4. **No Blanket List Reads & Query Enforcer**:
   - Private collections (`/savedLocations`, `/weatherSnapshots`) enforce `resource.data.ownerId == request.auth.uid` on both `get` and `list`.
   - Community field reports (`/fieldReports`) enforce `resource.data.ownerId == request.auth.uid || resource.data.severity in ['Green', 'Yellow', 'Orange', 'Red']` with authenticated user checks.
5. **Path Variable & Payload Size Hardening**:
   - All document IDs (`userId`, `locationId`, `snapshotId`, `reportId`) are validated with `isValidId(id)` (`id is string && id.size() >= 1 && id.size() <= 128 && id.matches('^[a-zA-Z0-9_\\-]+$')`) on single-document operations (`get`, `create`, `update`, `delete`).
   - Every string field enforces strict `.size()` bounds matching `firebase-blueprint.json`.
6. **Temporal Integrity & Immutability**:
   - `createdAt == request.time` on `create` and `incoming().createdAt == existing().createdAt` on `update`.
   - `updatedAt == request.time` on both `create` and `update`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write (`savedLocations`)**: `{ ownerId: "uid_1", name: "Delhi" }` with `auth = null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write (`savedLocations`)**: Authenticated user with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Create (`weatherSnapshots`)**: User `uid_A` creates snapshot with `ownerId: "uid_B"` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection (`users`)**: User `uid_A` sends `{ ..., isAdmin: true }` -> Rejected by `hasOnly(...)` -> `PERMISSION_DENIED`.
5. **Owner Mutation on Update (`savedLocations`)**: User `uid_A` updates `ownerId` to `"uid_B"` -> Rejected by `affectedKeys().hasOnly(...)` and `ownerId` immutability -> `PERMISSION_DENIED`.
6. **Timestamp Forgery (`weatherSnapshots`)**: Client supplies past/future `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
7. **CreatedAt Tampering on Update (`fieldReports`)**: Client modifies `createdAt` during an update -> `PERMISSION_DENIED`.
8. **ID Poisoning Attack (`savedLocations`)**: Document ID contains spaces/slashes or exceeds 128 chars -> Rejected by `isValidId()` -> `PERMISSION_DENIED`.
9. **Denial-of-Wallet Oversized String (`fieldReports`)**: `observation` string length > 500 chars -> Rejected by `isValidFieldReport()` -> `PERMISSION_DENIED`.
10. **Invalid Enum Injection (`weatherSnapshots`)**: `heatwaveTier: "Purple"` -> Rejected by enum check `in ['Green', 'Yellow', 'Orange', 'Red']` -> `PERMISSION_DENIED`.
11. **Cross-Tenant Read (`savedLocations`)**: User `uid_B` attempts `get` or `list` on `uid_A`'s savedLocations -> `PERMISSION_DENIED`.
12. **Value Poisoning on Update (`weatherSnapshots`)**: User updates `note` with a number or 10KB string -> Rejected because `isValidWeatherSnapshot(incoming())` wraps the `allow update` block -> `PERMISSION_DENIED`.
