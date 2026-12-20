import { Navigate, Route, Routes } from 'react-router'
import { RequireAuth } from './auth/RequireAuth'
import { HomePage } from './pages/HomePage'
import { HostPage } from './pages/HostPage'

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route element={<RequireAuth />}>
        <Route path="/host" element={<HostPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
