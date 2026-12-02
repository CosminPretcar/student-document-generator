import { BrowserRouter, Outlet, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { AdminLayout } from './components/admin/AdminLayout';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminDocumentDetailsPage } from './pages/admin/AdminDocumentDetailsPage';
import { AdminDocumentsPage } from './pages/admin/AdminDocumentsPage';
import { DocumentPage } from './pages/DocumentPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { StudentRegistrationPage } from './pages/StudentRegistrationPage';
import './App.css';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout><Outlet /></AppLayout>}>
        <Route path="/" element={<StudentRegistrationPage />} />
        <Route path="/documents/:id" element={<DocumentPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<AdminDashboardPage />} />
        <Route path="documents" element={<AdminDocumentsPage />} />
        <Route path="documents/:id" element={<AdminDocumentDetailsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
