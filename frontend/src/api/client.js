import axios from 'axios';

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5001/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

export function extractApiError(err) {
  const data = err?.response?.data;
  if (data && typeof data === 'object') {
    return {
      message: data.message || err.message || 'Terjadi kesalahan.',
      pgCode: data.pgCode || null,
      constraint: data.constraint || null,
      detail: data.detail || null,
      status: err.response?.status || null,
    };
  }
  return {
    message: err?.message || 'Tidak dapat terhubung ke server backend.',
    pgCode: null,
    constraint: null,
    detail: null,
    status: err?.response?.status || null,
  };
}

export default client;
