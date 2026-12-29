const { formatPgError } = require('../config/db');

const PG_CONFLICT_CODES = new Set(['23505', '40001']);
const PG_BAD_REQUEST_CODES = new Set([
  '22001', // string_data_right_truncation
  '22003', // numeric_value_out_of_range
  '22007', // invalid_datetime_format
  '22008', // datetime_field_overflow
  '22P02', // invalid_text_representation
  '23502', // not_null_violation
  '23503', // foreign_key_violation
  '23514', // check_violation
  'P0001', // raise_exception (PL/pgSQL)
]);

function errorHandler(err, req, res, _next) {
  if (err && err.code) {
    const status = PG_CONFLICT_CODES.has(err.code)
      ? 409
      : PG_BAD_REQUEST_CODES.has(err.code) || err.code.startsWith('22') || err.code.startsWith('23')
        ? 400
        : err.statusCode || 500;

    return res.status(status).json(formatPgError(err));
  }

  const status = err.statusCode || 500;
  return res.status(status).json({
    success: false,
    message: err.message || 'Internal Server Error',
    pgCode: null,
    constraint: null,
    detail: null,
  });
}

module.exports = errorHandler;
