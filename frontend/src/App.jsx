import React, { useState } from 'react';
import Layout from './components/Layout';
import ToastContainer from './components/ToastContainer';
import DashboardTugasPage from './pages/DashboardTugasPage';
import AkademikNilaiPage from './pages/AkademikNilaiPage';
import ForumDiskusiPage from './pages/ForumDiskusiPage';
import PapanPeringkatPage from './pages/PapanPeringkatPage';
import PresensiPage from './pages/PresensiPage';

export default function App() {
  const [activePage, setActivePage] = useState('tugas');

  const renderPage = () => {
    switch (activePage) {
      case 'tugas':
        return <DashboardTugasPage />;
      case 'forum':
        return <ForumDiskusiPage />;
      case 'peringkat':
        return <PapanPeringkatPage />;
      case 'presensi':
        return <PresensiPage />;
      case 'akademik':
        return <AkademikNilaiPage />;
      default:
        return <DashboardTugasPage />;
    }
  };

  return (
    <>
      <Layout activePage={activePage} onNavigate={setActivePage}>
        {renderPage()}
      </Layout>
      <ToastContainer />
    </>
  );
}
