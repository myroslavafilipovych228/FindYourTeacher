const express = require('express');
const { query } = require('../config/db');
const { authenticate } = require('../middlewares/authMiddleware');
const { requirePermission } = require('../middlewares/rbacMiddleware');
const { AppError } = require('../middlewares/errorHandler');

const router = express.Router();

router.use(authenticate);

// 1. Отримання списку всіх користувачів системи (requests:read_all або окреме адмін-право)
router.get('/users', requirePermission('requests:read_all'), async (req, res, next) => {
  try {
    const result = await query(
      `SELECT u.id, u.ldap_uid, u.full_name, u.email,
              r.name AS role, d.title AS department,
              tp.academic_title, tp.max_students
       FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN departments d ON d.id = u.department_id
       LEFT JOIN teacher_profiles tp ON tp.user_id = u.id
       ORDER BY r.id, u.full_name`
    );
    res.json({ users: result.rows });
  } catch (err) {
    next(err);
  }
});

// 2. Оновлення квоти місць викладача (max_students)
router.patch('/teachers/:id/quota', requirePermission('requests:confirm'), async (req, res, next) => {
  try {
    const maxStudents = Number(req.body.maxStudents);
    if (!Number.isInteger(maxStudents) || maxStudents < 0 || maxStudents > 50) {
      throw new AppError(400, 'maxStudents must be an integer between 0 and 50');
    }

    const updated = await query(
      `UPDATE teacher_profiles
       SET max_students = $1
       WHERE user_id = $2
       RETURNING user_id, academic_title, max_students`,
      [maxStudents, req.params.id]
    );

    if (!updated.rowCount) {
      throw new AppError(404, 'Teacher profile not found');
    }

    res.json({ teacherProfile: updated.rows[0] });
  } catch (err) {
    next(err);
  }
});

module.exports = router;