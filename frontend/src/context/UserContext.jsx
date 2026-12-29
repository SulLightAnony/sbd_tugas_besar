import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import client from '../api/client';
import { useToast } from './ToastContext';

const STORAGE_KEY = 'overdose_active_user_nim';
const UserContext = createContext(null);

export function UserProvider({ children }) {
  const { showPgError } = useToast();
  const [students, setStudents] = useState([]);
  const [activeNim, setActiveNimState] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [refreshToken, setRefreshToken] = useState(0);

  const setActiveNim = useCallback((nim) => {
    setActiveNimState(nim);
    try {
      localStorage.setItem(STORAGE_KEY, nim);
    } catch {
      // ignore storage errors
    }
  }, []);

  const fetchStudents = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const res = await client.get('/akademik/mahasiswa');
      const list = Array.isArray(res.data?.data) ? res.data.data : [];
      setStudents(list);
      setActiveNimState((prev) => {
        if (prev === 'ADMIN') return 'ADMIN';
        if (prev && list.some((s) => s.nim === prev)) return prev;
        const fallback = list[0]?.nim || 'ADMIN';
        try {
          localStorage.setItem(STORAGE_KEY, fallback);
        } catch {
          // ignore
        }
        return fallback;
      });
    } catch (err) {
      showPgError(err, 'Gagal Memuat Daftar Pengguna');
    } finally {
      setLoadingUsers(false);
    }
  }, [showPgError]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents, refreshToken]);

  const refreshGlobalData = useCallback(() => {
    setRefreshToken((prev) => prev + 1);
  }, []);

  const isAdmin = activeNim === 'ADMIN';
  const activeUser = useMemo(() => {
    if (isAdmin) {
      return {
        nim: 'ADMIN',
        nama_lengkap: 'Admin Akademik',
        kelas: 'ALL',
        pj_courses: [],
        isAdmin: true,
      };
    }
    const found = students.find((s) => s.nim === activeNim) || null;
    if (!found) return null;
    return {
      ...found,
      pj_courses: Array.isArray(found.pj_courses) ? found.pj_courses : [],
      isAdmin: false,
    };
  }, [activeNim, isAdmin, students]);

  return (
    <UserContext.Provider
      value={{
        students,
        activeNim,
        setActiveNim,
        activeUser,
        isAdmin,
        loadingUsers,
        refreshToken,
        refreshGlobalData,
        fetchStudents,
      }}
    >
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  const ctx = useContext(UserContext);
  if (!ctx) throw new Error('useUser must be used within UserProvider');
  return ctx;
}
