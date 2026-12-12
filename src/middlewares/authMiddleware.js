const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { query } = require('../config/db');
const { AppError } = require('./errorHandler');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'Authorization header missing or invalid');
    }

    const token = authHeader.slice(7);
    let payload;
    try {
      payload = jwt.verify(token, env.jwt.secret);
    } catch (err) {
      throw new AppError(401, 'Invalid or expired token');
    }

    const userRes = await query(
      `SELECT u.id, u.ldap_uid, u.full_name, u.email, u.department_id,
              r.name AS role, r.permissions, r.inherits
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.id = $1`,
      [payload.sub]
    );

    if (!userRes.rowCount) {
      throw new AppError(401, 'User not found');
    }

    req.user = userRes.rows[0];
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = {
  authenticate,
};