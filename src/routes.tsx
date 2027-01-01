import { Outlet, createBrowserRouter, useRouteError } from 'react-router-dom'
// Keep checkout available even if a long-running kiosk outlives this deployment.
import Payment from './features/payment/components/Payment'
import { KioskLayout } from './layouts/KioskLayout'
import { KioskStationCapture } from './components/KioskStationCapture'
import { Suspense, lazy } from 'react'

const Home = lazy(() => import('./pages/Home'))
const Game = lazy(() => import('./pages/Game'))
const Login = lazy(() => import('./pages/Login'))
const MapPage = lazy(() => import('./pages/Map'))
const AdminTerminals = lazy(() => import('./pages/AdminTerminals'))

function RouteError() {
  const error = useRouteError()
  const failedImport = error instanceof Error &&
    /failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|unable to preload CSS/i.test(error.message)

  return (
    <main className="min-h-screen bg-cream text-dark-blue flex flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-bold">
        {failedImport ? 'This page couldn’t load' : 'Something went wrong'}
      </h1>
      <p>
        {failedImport
          ? 'Check the connection and reload the page. You may need to sign in again.'
          : 'If you started a payment, ask staff to check its status before paying again.'}
      </p>
      <button
        type="button"
        className="rounded-lg bg-dark-blue px-6 py-3 font-semibold text-cream"
        onClick={() => window.location.reload()}
      >
        Reload page
      </button>
    </main>
  )
}

function RootLayout() {
  return (
    <>
      <KioskStationCapture />
      <Outlet />
    </>
  )
}

const PreviewScene = lazy(() => import('./features/game/components/Scene'))

export const router = createBrowserRouter([
  ...(import.meta.env.DEV ? [{
    path: '/reveal-preview',
    element: <main className="h-screen"><Suspense fallback={null}><PreviewScene currentStage={1} previousStage={0} /></Suspense></main>,
  }] : []),
  {
    element: <RootLayout />,
    errorElement: <RouteError />,
    children: [
      {
        element: <KioskLayout />,
        children: [
          { path: '/', element: <Home /> },
          { path: '/game', element: <Game /> },
          { path: '/login', element: <Login /> },
          { path: '/map', element: <MapPage /> },
          { path: '/quick-round-payment', element: <Payment mode="quick-round" /> },
          { path: '/visit-payment', element: <Payment mode="visit" /> },
        ],
      },
      {
        path: '/admin/terminals',
        element: (
          <Suspense
            fallback={
              <div className="min-h-screen bg-cream text-dark-blue flex items-center justify-center p-6 font-sans">
                <div className="text-center">
                  <div className="w-8 h-8 border-2 border-dark-blue/25 border-t-[#2B5434] rounded-full animate-spin mx-auto mb-3" />
                  <p className="text-sm font-medium tracking-wide">Loading Square Terminal Admin…</p>
                </div>
              </div>
            }
          >
            <AdminTerminals />
          </Suspense>
        ),
      },
    ],
  },
])

