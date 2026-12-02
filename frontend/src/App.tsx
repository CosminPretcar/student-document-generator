import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { DocumentPage } from './pages/DocumentPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { StudentRegistrationPage } from './pages/StudentRegistrationPage';
import './App.css';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<StudentRegistrationPage />} />
      <Route path="/documents/:id" element={<DocumentPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AppLayout>
        <AppRoutes />
      </AppLayout>
    </BrowserRouter>
  );
}

export default App;
