# Firestore Security Specification — Blood Donor Finder

## 1. Data Invariants

1. **PII Ownership Isolation**: Every personal donor, hospital, blood request, notification, and chat message under `/users/{userId}/...` belongs strictly to `userId == request.auth.uid` with `request.auth.token.email_verified == true`.
2. **Interconnected Emergency Network (Shared Opt-In Collections)**:
   - `/emergencyAlerts/{alertId}`: Verified signed-in users can broadcast live emergency blood alerts (`isPublicBroadcast == true`) so all connected users, donors, and hospitals see urgent needs in real time. Only the creator can mark an alert `fulfilled` or delete it; verified responders may atomically increment `responsesCount` (+1) and transition `status` from `'active'` to `'responding'` only when paired with a response document.
   - `/emergencyAlerts/{alertId}/responses/{responseId}`: Master Gate requires parent `/emergencyAlerts/$(alertId)` to exist and not be `'fulfilled'`. Creating a response atomically verifies `getAfter(...).data.responsesCount == get(...).data.responsesCount + 1`.
   - `/networkProfiles/{profileId}`: Strictly keyed on `profileId == request.auth.uid`. Verified users opt in (`isOptedIn == true`) to appear on the interconnected donor/hospital presence directory with their chosen role (`donor`, `hospital`, `patient`), blood group, state, and district. Only the owner may create, update, or delete their own profile.
3. **Identity Integrity**: `ownerId` / `creatorId` / `responderId` / `userId` MUST match `request.auth.uid` on every create and remain immutable on update.
4. **Path Variable Hardening**: Every single-document target operation (`get`, `create`, `update`, `delete`) validates `isValidId(...)` (`^[a-zA-Z0-9_\-]+$`, 1–128 chars).
5. **Strict Keys & Volumetric Boundaries**: Every create checks both `hasAll` and `hasOnly` against the exact blueprint schema, and enforces `.size()` limits on every string field.
6. **Temporal Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on update.
7. **Relational & Atomic Integrity**:
   - Creating `/users/{userId}/requests/{requestId}` verifies parent hospital exists.
   - Creating `/users/{userId}/notifications/{notificationId}` verifies request and donor exist via `existsAfter`.
   - Creating `/emergencyAlerts/{alertId}/responses/{responseId}` verifies parent alert exists, is not `fulfilled`, and `responsesCount` increments by exactly `+1` via `getAfter`.
8. **Action-Based Updates & Terminal State Locking**:
   - `donors` updates allow only recording a donation (`+1` count).
   - `requests` updates allow only `open -> fulfilled`; terminal lock prevents further edits.
   - `emergencyAlerts` updates allow only creator `-> fulfilled` OR responder atomic `responsesCount + 1`; once `status == 'fulfilled'`, no further updates are permitted.
9. **Secure List Queries**: Every `allow list` explicitly evaluates `resource.data` (`ownerId == request.auth.uid`, `isPublicBroadcast == true`, `isPublicResponse == true`, or `isOptedIn == true`) — zero blanket `allow list: if isSignedIn()`.

## 2. Adversarial Payloads (Must Return PERMISSION_DENIED)

1. **Cross-User PII Read (`get`)**: User B tries to read `/users/userA/donors/donor1`.
2. **Unverified Email Write**: User A with `email_verified: false` tries to create a donor or emergency alert.
3. **Identity Spoofing**: User A creates an `emergencyAlert` with `creatorId: "userB"` or response with `responderId: "userB"`.
4. **Shadow / Ghost Field Injection**: User A creates a donor, alert, response, or network profile with an extra field `isAdmin: true`.
5. **ID Poisoning**: User A tries to write a document with invalid characters in `alertId` or `donorId`.
6. **Denial-of-Wallet String Overflow**: User A sends a 5,000-character `hospitalName` or `patientNote`.
7. **Age Out-of-Range**: User A creates a donor with `age: 12` or `age: 99`.
8. **Client-Forged Timestamp**: User A sends a backdated `createdAt` instead of `request.time`.
9. **Orphaned Response / Missing Atomic Counter**: User B creates `/emergencyAlerts/alert1/responses/resp1` without atomically incrementing `responsesCount` on `alert1`.
10. **Terminal State Violation**: User A or User B tries to modify or respond to an `emergencyAlert` or `BloodRequest` whose `existing().status == 'fulfilled'`.
11. **Value Poisoning on Update**: User B tries to set `responsesCount` to `+99` or modify `hospitalPhone` during a responder update on `emergencyAlerts`.
12. **Unauthorized Unfiltered List / Profile Hijack**: User B tries to list `/users/userA/donors` or update `/networkProfiles/userA`.
