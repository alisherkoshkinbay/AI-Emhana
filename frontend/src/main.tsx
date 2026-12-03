import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom'

// The browser demo is a single static page, so it routes with #/… URLs
const AppRouter = import.meta.env.VITE_DEMO ? HashRouter : BrowserRouter
import '@fontsource-variable/inter'
import './index.css'
import Layout from './components/Layout'
import { Spinner, Toaster } from './components/ui'
import type { Role } from './lib/api'
import { AuthProvider, homeFor, useAuth } from './lib/auth'
import Landing from './pages/Landing'
import Clinics from './pages/Clinics'
import { Login, Register } from './pages/Auth'
import PatientDashboard from './pages/patient/Dashboard'
import Doctors from './pages/patient/Doctors'
import Appointments from './pages/patient/Appointments'
import Records from './pages/patient/Records'
import Labs from './pages/patient/Labs'
import Assistant from './pages/patient/Assistant'
import Profile from './pages/patient/Profile'
import DoctorDashboard from './pages/doctor/Dashboard'
import Schedule from './pages/doctor/Schedule'
import DoctorPatients from './pages/doctor/Patients'
import PatientDetail from './pages/doctor/PatientDetail'
import AdminDashboard from './pages/admin/Dashboard'
import Users from './pages/admin/Users'
import AdminAppointments from './pages/admin/Appointments'
import AdminImport from './pages/admin/Import'
import Audit from './pages/admin/Audit'
import LabDashboard from './pages/lab/Dashboard'
import LabEnter from './pages/lab/Enter'
import LabImport from './pages/lab/Import'

/** Route guard: not logged in -> /login; wrong role -> own home. Checked again on the server. */
function Guard({ role, children }: { role: Role; children: ReactNode }) {
  const { user, ready } = useAuth()
  if (!ready) return <Spinner />
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== role) return <Navigate to={homeFor(user.role)} replace />
  return <Layout>{children}</Layout>
}

const P = (el: ReactNode) => <Guard role="PATIENT">{el}</Guard>
const D = (el: ReactNode) => <Guard role="DOCTOR">{el}</Guard>
const A = (el: ReactNode) => <Guard role="ADMIN">{el}</Guard>
const L = (el: ReactNode) => <Guard role="LAB">{el}</Guard>

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <AppRouter>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/clinics" element={<Clinics />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/patient" element={P(<PatientDashboard />)} />
          <Route path="/patient/doctors" element={P(<Doctors />)} />
          <Route path="/patient/clinics" element={P(<Clinics embedded />)} />
          <Route path="/patient/appointments" element={P(<Appointments />)} />
          <Route path="/patient/records" element={P(<Records />)} />
          <Route path="/patient/labs" element={P(<Labs />)} />
          <Route path="/patient/assistant" element={P(<Assistant />)} />
          <Route path="/patient/profile" element={P(<Profile />)} />
          <Route path="/doctor" element={D(<DoctorDashboard />)} />
          <Route path="/doctor/schedule" element={D(<Schedule />)} />
          <Route path="/doctor/patients" element={D(<DoctorPatients />)} />
          <Route path="/doctor/patients/:id" element={D(<PatientDetail />)} />
          <Route path="/admin" element={A(<AdminDashboard />)} />
          <Route path="/admin/patients" element={A(<Users mode="patients" />)} />
          <Route path="/admin/doctors" element={A(<Users mode="doctors" />)} />
          <Route path="/admin/accounts" element={A(<Users mode="accounts" />)} />
          <Route path="/admin/appointments" element={A(<AdminAppointments />)} />
          <Route path="/admin/import" element={A(<AdminImport />)} />
          <Route path="/admin/audit" element={A(<Audit />)} />
          <Route path="/lab" element={L(<LabDashboard />)} />
          <Route path="/lab/enter" element={L(<LabEnter />)} />
          <Route path="/lab/import" element={L(<LabImport />)} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppRouter>
      <Toaster />
    </AuthProvider>
  </StrictMode>,
)
