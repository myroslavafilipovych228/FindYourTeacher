const express = require('express');
const { query } = require('../config/db');
const { authenticate } = require('../middlewares/authMiddleware');
const { requirePermission } = require('../middlewares/rbacMiddleware');
const { AppError } = require('../middlewares/errorHandler');

const router = express.Router();

// Публічний перелік викладачів та кафедр
router.get('/', async (req, res, next) => {
  try {
    const result = await query(
      `SELECT u.id, u.full_name, u.email, d.title AS department,
              tp.academic_title, tp.interests, tp.max_students
       FROM teacher_profiles tp
       JOIN users u ON u.id = tp.user_id
       LEFT JOIN departments d ON d.id = u.department_id
       ORDER BY u.full_name`
    );
    res.json({ teachers: result.rows });
  } catch (err) {
    next(err);
  }
});

// Детальна картка викладача за його user_id з його темами
router.get(
  '/:id',
  authenticate,
  requirePermission('teachers:read_details'),
  async (req, res, next) => {
    try {
      const teacherId = Number(req.params.id);
      if (!Number.isInteger(teacherId) || teacherId <= 0) {
        throw new AppError(400, 'Invalid teacher ID');
      }

      const teacherRes = await query(
        `SELECT u.id, u.full_name, u.email, d.title AS department,
                tp.academic_title, tp.interests, tp.max_students
         FROM teacher_profiles tp
         JOIN users u ON u.id = tp.user_id
         LEFT JOIN departments d ON d.id = u.department_id
         WHERE u.id = $1`,
        [teacherId]
      );

      if (!teacherRes.rowCount) {
        throw new AppError(404, 'Teacher not found');
      }

      const topicsRes = await query(
        `SELECT id, title, description, is_available
         FROM topics
         WHERE teacher_id = $1
         ORDER BY id`,
        [teacherId]
      );

      res.json({
        teacher: {
          ...teacherRes.rows[0],
          topics: topicsRes.rows,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;