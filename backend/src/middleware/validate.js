import { validationResult } from 'express-validator';

export function handleValidation(req, res, next) {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    const errors = result.array();
    return res.status(400).json({
      status: 'error',
      message: errors[0].msg,
      errors,
    });
  }
  next();
}
