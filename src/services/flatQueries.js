/**
 * PostgREST select strings shared by flatService and the real-database smoke test,
 * so the test exercises exactly the queries the app runs. No imports on purpose.
 */
export const MY_FLATS_SELECT = 'role, joined_at, flats ( id, name, created_by, created_at )'
export const MEMBERS_SELECT = 'user_id, role, status, joined_at, profiles ( full_name, email, avatar_url, upi_id )'
export const INVITATIONS_SELECT = 'id, code, expires_at, max_uses, use_count, revoked_at, created_at'
