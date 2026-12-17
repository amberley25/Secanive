import { Route, Routes, Link } from 'react-router-dom'
import Layout from './components/Layout'
import Overview from './pages/Overview'
import { lazy, Suspense, useEffect } from 'react'
import { LoadingBlock } from './components/ui'
const loadAbout = () => import('./pages/About')
const About = lazy(loadAbout)
const loadAnalytics = () => import('./pages/Analytics')
const Analytics = lazy(loadAnalytics)
const loadAnalyze = () => import('./pages/Analyze')
const Analyze = lazy(loadAnalyze)
const loadDatasets = () => import('./pages/Datasets')
const Datasets = lazy(loadDatasets)
const loadEvaluation = () => import('./pages/Evaluation')
const Evaluation = lazy(loadEvaluation)
const loadEvidence = () => import('./pages/Evidence')
const Evidence = lazy(loadEvidence)
const loadExperiments = () => import('./pages/Experiments')
const Experiments = lazy(loadExperiments)
const loadModels = () => import('./pages/Models')
const Models = lazy(loadModels)
const loadThreats = () => import('./pages/Threats')
const Threats = lazy(loadThreats)
import { EmptyState } from './components/ui'

const S = ({ children }: { children: React.ReactNode }) => <Suspense fallback={<div className="card p-6"><LoadingBlock rows={6} /></div>}>{children}</Suspense>

export default function App() {
  // Fetch every page's code in the background after first paint, so switching pages never shows a blank loading state.
  useEffect(() => { const t = setTimeout(() => { for (const l of [loadAbout, loadAnalytics, loadAnalyze, loadDatasets, loadEvaluation, loadEvidence, loadExperiments, loadModels, loadThreats]) l().catch(() => {}) }, 800); return () => clearTimeout(t) }, [])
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
