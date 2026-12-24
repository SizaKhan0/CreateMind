import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './hooks/useAuth';
import { ThemeProvider } from './lib/theme';
import { I18nProvider } from './lib/i18n';
import { ToastProvider } from './components/ui/Toast';
import { AppShell } from './components/layout/AppShell';
import { ProtectedRoute, AdminRoute, GuestRoute } from './components/auth/RouteGuards';
import { Spinner } from './components/ui/Primitives';
import { isSupabaseConfigured } from './lib/supabase';
import { Logo } from './components/Logo';
import Home from './pages/Home';

// Auth pages are small but loaded on demand to keep the initial bundle lean.
const Chat = lazy(() => import('./pages/Chat'));
const ImagePage = lazy(() => import('./pages/ImagePage'));
const VideoPage = lazy(() => import('./pages/VideoPage'));
const Creations = lazy(() => import('./pages/Creations'));
const Plans = lazy(() => import('./pages/Plans'));
const Settings = lazy(() => import('./pages/Settings'));
const Admin = lazy(() => import('./pages/Admin'));
const Login = lazy(() => import('./pages/auth/Login'));
const Signup = lazy(() => import('./pages/auth/Signup'));
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/auth/ResetPassword'));
const VerifyEmail = lazy(() => import('./pages/auth/VerifyEmail'));
const AuthCallback = lazy(() => import('./pages/auth/AuthCallback'));
const NotFound = lazy(() => import('./pages/NotFound'));

function PageFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <Spinner />
    </div>
  );
}

/** Friendly screen when the deploy is missing its public configuration. */
function ConfigMissing() {
  return (
    <div className="hero-glow flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Logo onDark />
      <h1 className="mt-6 font-display text-xl font-bold text-cream-50">Configuration required</h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-cream-100/85">
        This deployment is missing <code className="text-gold-400">VITE_SUPABASE_URL</code> and/or{' '}
        <code className="text-gold-400">VITE_SUPABASE_ANON_KEY</code>. Copy{' '}
        <code className="text-gold-400">.env.example</code> to <code className="text-gold-400">.env</code>,
        fill in your Supabase project values and rebuild. See the README for details.
      </p>
    </div>
  );
}

export default function App() {
  if (!isSupabaseConfigured()) return <ConfigMissing />;

  return (
    <ThemeProvider>
      <I18nProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                {/* Guest-only auth pages */}
                <Route element={<GuestRoute />}>
                  <Route
                    path="/login"
                    element={
                      <Suspense fallback={<PageFallback />}>
                        <Login />
                      </Suspense>
                    }
                  />
                  <Route
                    path="/signup"
                    element={
                      <Suspense fallback={<PageFallback />}>
                        <Signup />
                      </Suspense>
                    }
                  />
                  <Route
                    path="/forgot-password"
                    element={
                      <Suspense fallback={<PageFallback />}>
                        <ForgotPassword />
                      </Suspense>
                    }
                  />
                </Route>

                {/* Auth callback / reset / verify — accessible with or without session */}
                <Route
                  path="/auth/callback"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <AuthCallback />
                    </Suspense>
                  }
                />
                <Route
                  path="/reset-password"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <ResetPassword />
                    </Suspense>
                  }
                />
                <Route
                  path="/verify-email"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <VerifyEmail />
                    </Suspense>
                  }
                />

                {/* Protected application */}
                <Route element={<ProtectedRoute />}>
                  <Route element={<ShellRoute />}>
                    <Route index element={<Home />} />
                    <Route
                      path="/chat"
                      element={
                        <Suspense fallback={<PageFallback />}>
                          <Chat />
                        </Suspense>
                      }
                    />
                    <Route
                      path="/image"
                      element={
                        <Suspense fallback={<PageFallback />}>
                          <ImagePage />
                        </Suspense>
                      }
                    />
                    <Route
                      path="/video"
                      element={
                        <Suspense fallback={<PageFallback />}>
                          <VideoPage />
                        </Suspense>
                      }
                    />
                    <Route
                      path="/creations"
                      element={
                        <Suspense fallback={<PageFallback />}>
                          <Creations />
                        </Suspense>
                      }
                    />
                    <Route
                      path="/plans"
                      element={
                        <Suspense fallback={<PageFallback />}>
                          <Plans />
                        </Suspense>
                      }
                    />
                    <Route
                      path="/settings"
                      element={
                        <Suspense fallback={<PageFallback />}>
                          <Settings />
                        </Suspense>
                      }
                    />
                    <Route element={<AdminRoute />}>
                      <Route
                        path="/admin"
                        element={
                          <Suspense fallback={<PageFallback />}>
                            <Admin />
                          </Suspense>
                        }
                      />
                    </Route>
                  </Route>
                </Route>

                <Route
                  path="*"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <NotFound />
                    </Suspense>
                  }
                />
                <Route path="/index.html" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}

/** Renders matched child routes inside the shared application shell. */
function ShellRoute() {
  return (
    <AppShell>
      <Suspense fallback={<PageFallback />}>
        <Outlet />
      </Suspense>
    </AppShell>
  );
}
