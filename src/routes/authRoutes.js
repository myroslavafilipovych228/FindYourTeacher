const express = require('express');
const { loginWithLdap } = require('../services/authService');
const { authenticate } = require('../middlewares/authMiddleware');

const router = express.Router();

router.post('/login', async (req, res, next) => {
  try {
    const { uid, password } = req.body;
    const result = await loginWithLdap(uid, password);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;