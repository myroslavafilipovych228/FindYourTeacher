const { query } = require('../config/db');
const { AppError } = require('./errorHandler');

async function getEffectivePermissions(roleName) {
  const res = await query(
    `WITH RECURSIVE role_tree AS (
       SELECT id, name, inherits, permissions
       FROM roles
       WHERE name = $1
       UNION
       SELECT r.id, r.name, r.inherits, r.permissions
       FROM roles r
       JOIN role_tree rt ON r.name = ANY(rt.inherits)
     )
     SELECT DISTINCT perm
     FROM role_tree, unnest(permissions) AS perm`,
    [roleName]
  );

  return new Set(res.rows.map((row) => row.perm));
}

function requirePermission(permission) {
  return async (req, res, next) => {
    try {
      if (!req.user || !req.user.role) {
        throw new AppError(401, 'Authentication required');
      }

      if (!req.effectivePermissions) {
        req.effectivePermissions = await getEffectivePermissions(req.user.role);
      }

      if (!req.effectivePermissions.has(permission)) {
        throw new AppError(403, `Forbidden: missing permission '${permission}'`);
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = {
  getEffectivePermissions,
  requirePermission,
};