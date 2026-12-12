const jwt = require('jsonwebtoken');
const { query } = require('../config/db');
const env = require('../config/env');
const { authenticateAndFetchUser } = require('./ldapService');
const { AppError } = require('../middlewares/errorHandler');

async function loginWithLdap(uid, password) {
  const ldapUser = await authenticateAndFetchUser(uid, password);

  if (!ldapUser.groups.length) {
    throw new AppError(403, 'User has no assigned LDAP groups');
  }

  const roleRes = await query(
    `SELECT r.id, r.name, r.permissions
     FROM ldap_group_roles lgr
     JOIN roles r ON r.id = lgr.role_id
     WHERE lgr.group_cn = ANY($1::text[])
     ORDER BY CASE r.name
       WHEN 'ADMIN' THEN 1
       WHEN 'TEACHER' THEN 2
       WHEN 'STUDENT' THEN 3
       ELSE 4
     END
     LIMIT 1`,
    [ldapUser.groups]
  );

  if (!roleRes.rowCount) {
    throw new AppError(403, 'No application role mapped to user LDAP groups');
  }

  const role = roleRes.rows[0];

  const userRes = await query(
    `INSERT INTO users (ldap_uid, full_name, email, role_id)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (ldap_uid) DO UPDATE
       SET full_name = EXCLUDED.full_name,
           email = EXCLUDED.email,
           role_id = EXCLUDED.role_id
     RETURNING id, ldap_uid, full_name, email, role_id, department_id`,
    [ldapUser.uid, ldapUser.fullName, ldapUser.email, role.id]
  );

  const user = userRes.rows[0];

  const token = jwt.sign(
    {
      sub: user.id,
      uid: user.ldap_uid,
      role: role.name,
    },
    env.jwt.secret,
    { expiresIn: env.jwt.expiresIn }
  );

  return {
    token,
    user: {
      id: user.id,
      uid: user.ldap_uid,
      fullName: user.full_name,
      email: user.email,
      role: role.name,
      permissions: role.permissions,
    },
  };
}

module.exports = {
  loginWithLdap,
};