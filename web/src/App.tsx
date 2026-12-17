import { Route, Routes, Link } from 'react-router-dom'
import Layout from './components/Layout'
import Overview from './pages/Overview'
import { lazy, Suspense } from 'react'
import { LoadingBlock } from './components/ui'
const About = lazy(() => import('./pages/About'))
const Analytics = lazy(() => import('./pages/Analytics'))
const Analyze = lazy(() => import('./pages/Analyze'))
const Datasets = lazy(() => import('./pages/Datasets'))
const Evaluation = lazy(() => import('./pages/Evaluation'))
const Evidence = lazy(() => import('./pages/Evidence'))
const Experiments = lazy(() => import('./pages/Experiments'))
const Models = lazy(() => import('./pages/Models'))
const Threats = lazy(() => import('./pages/Threats'))
import { EmptyState } from './components/ui'

const S = ({ children }: { children: React.ReactNode }) => <Suspense fallback={<div className="card p-6"><LoadingBlock rows={6} /></div>}>{children}</Suspense>

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Overview />} />
        <Route path="analyze" element={<S><Analyze /></S>} />
        <Route path="threats" element={<S><Threats /></S>} />
        <Route path="evidence" element={<S><Evidence /></S>} />
        <Route path="evidence/:windowId" element={<S><Evidence /></S>} />
        <Route path="datasets" element={<S><Datasets /></S>} />
        <Route path="models" element={<S><Models /></S>} />
        <Route path="experiments" element={<S><Experiments /></S>} />
        <Route path="evaluation" element={<S><Evaluation /></S>} />
        <Route path="analytics" element={<S><Analytics /></S>} />
        <Route path="about" element={<S><About /></S>} />
        <Route path="*" element={<EmptyState title="Page not found"><Link to="/" className="text-violet">Back to Overview</Link></EmptyState>} />
      </Route>
    </Routes>
  )
}
