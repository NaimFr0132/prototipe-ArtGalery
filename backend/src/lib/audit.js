import { pool } from '../db.js';

// Never pass passwords, tokens, session ids or proof contents here (security.md section 10).
export async function audit(req, action, entityType, entityId, result = 'SUCCESS', client = pool) {
  await client.query(
    `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, result, correlation_id, request_ip)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [req.user?.id ?? null, action, entityType, entityId == null ? null : String(entityId), result, req.id, req.ip],
  );
}
