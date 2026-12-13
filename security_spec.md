# Security Specification & TDD Plan

## 1. Data Invariants
1. **Strict Ownership & Verified Identity**: Every user profile, conversation, message, and preset belongs to a single verified Firebase Auth user (`request.auth.uid`) with `request.auth.token.email_verified == true`.
2. **PII Isolation**: User profile documents (`/users/{userId}`) containing `email` and `photoURL` are never readable or listable by other users.
3. **Parent-Child Relational Integrity**: Every message under `/users/{userId}/conversations/{conversationId}/messages/{messageId}` must reference a valid existing (or same-batch created) parent conversation owned by `request.auth.uid` with matching `conversationId` and `ownerId`.
4. **Immutable Audit & Ownership Fields**: `ownerId`, `uid`, `conversationId`, `role`, and `createdAt` cannot be modified after creation.
5. **Server Timestamp Enforcement**: `createdAt` and `updatedAt` must equal `request.time` at write time.
6. **Strict Schema & Size Bounds**: Every write enforces `keys().hasAll(...)` and `keys().hasOnly(...)`, strict types, enum allowlists, and character limits to prevent resource poisoning or shadow fields.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Unauthenticated Conversation Create**: `create /users/u1/conversations/c1` with `auth: null`.
2. **Unverified Email Write**: `create /users/u1/conversations/c1` where `auth.token.email_verified == false`.
3. **Cross-User PII Read**: `get /users/u2` while authenticated as `u1`.
4. **Cross-User Conversation List**: `list /users/u2/conversations` while authenticated as `u1`.
5. **Identity Spoofing on Create**: `create /users/u1/conversations/c1` with `ownerId: "u2"` while authenticated as `u1`.
6. **Shadow / Ghost Field Injection**: `create /users/u1/presets/p1` including an extra field `isAdmin: true`.
7. **Oversized Document ID Poisoning**: `create /users/u1/conversations/<200-char-id>` or ID containing `/` or spaces.
8. **System Instruction Size Overflow**: `create /users/u1/conversations/c1` with `systemInstruction` exceeding 12,000 chars.
9. **Unsupported Model / Enum Bypass**: `create /users/u1/conversations/c1` with `model: "invalid-model"` or `thinkingLevel: "INVALID"`.
10. **Immutable Field Tampering on Update**: `update /users/u1/conversations/c1` attempting to alter `ownerId` or `createdAt`.
11. **Client-Forged Timestamp**: `create /users/u1/conversations/c1/messages/m1` with a backdated `createdAt` timestamp instead of `request.time`.
12. **Orphaned Message Write**: `create /users/u1/conversations/nonexistent/messages/m1` where the parent conversation does not exist.
