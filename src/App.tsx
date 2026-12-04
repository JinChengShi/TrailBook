import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import Sidebar from './components/Sidebar'
import Today from './pages/Today'
import Timeline from './pages/Timeline'
import Reports from './pages/Reports'
import ReportView from './pages/ReportView'
import Stats from './pages/Stats'
import Projects from './pages/Projects'
import Appearance from './pages/Appearance'
import Templates from './pages/Templates'
import Settings from './pages/Settings'

export default function App() {
  return (
    <HashRouter>
      <div className="grid h-screen grid-cols-[216px_1fr]">
        <Sidebar />
        <main className="h-screen overflow-y-auto">
          <div className="mx-auto w-full max-w-[1020px] px-8 py-8 2xl:max-w-[1240px]">
            <Routes>
              <Route path="/" element={<Today />} />
              <Route path="/timeline" element={<Timeline />} />
              <Route path="/stats" element={<Stats />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/reports/:id" element={<ReportView />} />
              <Route path="/projects" element={<Projects />} />
              <Route path="/appearance" element={<Appearance />} />
              <Route path="/templates" element={<Templates />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </main>
      </div>
    </HashRouter>
  )
}
