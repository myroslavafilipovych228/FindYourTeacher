const express = require('express');
const { query } = require('../config/db');
const { authenticate } = require('../middlewares/authMiddleware');
const { requirePermission } = require('../middlewares/rbacMiddleware');
const { AppError } = require('../middlewares/errorHandler');

const router = express.Router();

router.use(authenticate);

// 1. Подання заявки студентом (requests:create)
router.post('/', requirePermission('requests:create'), async (req, res, next) => {
  try {
    const { teacherId, topicId, message } = req.body;
    if (!teacherId) {
      throw new AppError(400, 'teacherId is required');
    }

    // Перевіряємо, чи існує викладач і чи не вичерпано ліміт місць
    const teacherRes = await query(
      `SELECT tp.max_students,
              (SELECT COUNT(*) FROM requests r
               WHERE r.teacher_id = tp.user_id AND r.status IN ('ACCEPTED', 'CONFIRMED'))::int AS taken_slots
       FROM teacher_profiles tp
       WHERE tp.user_id = $1`,
      [teacherId]
    );

    if (!teacherRes.rowCount) {
      throw new AppError(404, 'Teacher profile not found');
    }

    const { max_students, taken_slots } = teacherRes.rows[0];
    if (taken_slots >= max_students) {
      throw new AppError(409, 'Teacher has no available student slots');
    }

    // Перевіряємо, чи студент уже не має активної заявки до цього викладача
    const dupRes = await query(
      `SELECT id FROM requests
       WHERE student_id = $1 AND teacher_id = $2 AND status IN ('SUBMITTED', 'ACCEPTED', 'CONFIRMED')`,
      [req.user.id, teacherId]
    );
    if (dupRes.rowCount) {
      throw new AppError(409, 'You already have an active request to this teacher');
    }

    const result = await query(
      `INSERT INTO requests (student_id, teacher_id, topic_id, message)
       VALUES ($1, $2, $3, $4)
       RETURNING id, student_id, teacher_id, topic_id, message, status, created_at`,
      [req.user.id, teacherId, topicId || null, message || null]
    );

    res.status(201).json({ request: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// 2. Перегляд власних заявок (для студента — подані ним, для викладача — подані до нього)
router.get('/my', requirePermission('requests:read_own'), async (req, res, next) => {
  try {
    const result = await query(
      `SELECT r.id, r.status, r.message, r.created_at,
              stu.full_name AS student_name,
              tch.full_name AS teacher_name,
              tp.title AS topic_title
       FROM requests r
       JOIN users stu ON stu.id = r.student_id
       JOIN users tch ON tch.id = r.teacher_id
       LEFT JOIN topics tp ON tp.id = r.topic_id
       WHERE r.student_id = $1 OR r.teacher_id = $1
       ORDER BY r.created_at DESC`,
      [req.user.id]
    );
    res.json({ requests: result.rows });
  } catch (err) {
    next(err);
  }
});

// 3. Перегляд усіх заявок у системі (лише ADMIN — requests:read_all)
router.get('/', requirePermission('requests:read_all'), async (req, res, next) => {
  try {
    const result = await query(
      `SELECT r.id, r.status, r.message, r.created_at,
              stu.full_name AS student_name,
              tch.full_name AS teacher_name,
              tp.title AS topic_title
       FROM requests r
       JOIN users stu ON stu.id = r.student_id
       JOIN users tch ON tch.id = r.teacher_id
       LEFT JOIN topics tp ON tp.id = r.topic_id
       ORDER BY r.created_at DESC`
    );
    res.json({ requests: result.rows });
  } catch (err) {
    next(err);
  }
});

// 4. Рішення викладача щодо заявки: ACCEPTED або REJECTED (requests:decide)
router.patch('/:id/decision', requirePermission('requests:decide'), async (req, res, next) => {
  try {
    const { decision } = req.body;
    if (!['ACCEPTED', 'REJECTED'].includes(decision)) {
      throw new AppError(400, "Decision must be 'ACCEPTED' or 'REJECTED'");
    }

    const reqRes = await query(
      'SELECT id, teacher_id, status FROM requests WHERE id = $1',
      [req.params.id]
    );
    if (!reqRes.rowCount) {
      throw new AppError(404, 'Request not found');
    }

    const requestRow = reqRes.rows[0];
    if (requestRow.teacher_id !== req.user.id) {
      throw new AppError(403, 'You can only decide on requests addressed to you');
    }
    if (requestRow.status !== 'SUBMITTED') {
      throw new AppError(409, `Cannot decide on request in status '${requestRow.status}'`);
    }

    const updated = await query(
      `UPDATE requests
       SET status = $1::request_status
       WHERE id = $2
       RETURNING id, student_id, teacher_id, topic_id, message, status, created_at`,
      [decision, req.params.id]
    );

    res.json({ request: updated.rows[0] });
  } catch (err) {
    next(err);
  }
});

// 5. Остаточне затвердження заявки деканатом / адміном: CONFIRMED (requests:confirm)
router.patch('/:id/confirm', requirePermission('requests:confirm'), async (req, res, next) => {
  try {
    const reqRes = await query(
      'SELECT id, topic_id, status FROM requests WHERE id = $1',
      [req.params.id]
    );
    if (!reqRes.rowCount) {
      throw new AppError(404, 'Request not found');
    }

    const requestRow = reqRes.rows[0];
    if (requestRow.status !== 'ACCEPTED') {
      throw new AppError(409, 'Only ACCEPTED requests can be confirmed');
    }

    const updated = await query(
      `UPDATE requests
       SET status = 'CONFIRMED'
       WHERE id = $1
       RETURNING id, student_id, teacher_id, topic_id, message, status, created_at`,
      [req.params.id]
    );

    // Якщо була обрана конкретна тема — позначаємо її як зайняту
    if (requestRow.topic_id) {
      await query('UPDATE topics SET is_available = false WHERE id = $1', [requestRow.topic_id]);
    }

    res.json({ request: updated.rows[0] });
  } catch (err) {
    next(err);
  }
});

// 6. Скасування власної заявки студентом до моменту її схвалення (requests:cancel_own)
router.delete('/:id', requirePermission('requests:cancel_own'), async (req, res, next) => {
  try {
    const reqRes = await query(
      'SELECT id, student_id, status FROM requests WHERE id = $1',
      [req.params.id]
    );
    if (!reqRes.rowCount) {
      throw new AppError(404, 'Request not found');
    }

    const requestRow = reqRes.rows[0];
    if (requestRow.student_id !== req.user.id) {
      throw new AppError(403, 'You can only cancel your own requests');
    }
    if (requestRow.status !== 'SUBMITTED') {
      throw new AppError(409, 'Only SUBMITTED requests can be cancelled');
    }

    await query('DELETE FROM requests WHERE id = $1', [req.params.id]);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

module.exports = router;