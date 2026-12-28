import React, { Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './contexts/AuthContext';
import { NotificationPopupProvider } from './contexts/NotificationPopupContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { AmbientFluxBackground } from './components/ui/AmbientFluxBackground';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { AdminRoute, ProtectedRoute, PublicOnlyRoute } from './routes/RouteGuards';

const LandingPage = React.lazy(() =>
  import('./pages/public/LandingAtmosPage').then((m) => ({ default: m.LandingAtmosPage }))
);
const AboutPage = React.lazy(() =>
  import('./pages/public/PublicPages').then((m) => ({ default: m.AboutPage }))
);
const HowItWorksPage = React.lazy(() =>
  import('./pages/public/PublicPages').then((m) => ({ default: m.HowItWorksPage }))
);
const HelpFaqPage = React.lazy(() =>
  import('./pages/public/PublicPages').then((m) => ({ default: m.HelpFaqPage }))
);
const PrivacyTermsPage = React.lazy(() =>
  import('./pages/public/PublicPages').then((m) => ({ default: m.PrivacyTermsPage }))
);
const NotFoundPage = React.lazy(() =>
  import('./pages/public/PublicPages').then((m) => ({ default: m.NotFoundPage }))
);

const LoginPage = React.lazy(() =>
  import('./pages/auth/AuthPages').then((m) => ({ default: m.LoginPage }))
);
const SignupPage = React.lazy(() =>
  import('./pages/auth/AuthPages').then((m) => ({ default: m.SignupPage }))
);
const ForgotPasswordPage = React.lazy(() =>
  import('./pages/auth/AuthPages').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = React.lazy(() =>
  import('./pages/auth/AuthPages').then((m) => ({ default: m.ResetPasswordPage }))
);

const OnboardingPage = React.lazy(() =>
  import('./pages/onboarding/OnboardingPage').then((m) => ({ default: m.OnboardingPage }))
);
const DiscoverPage = React.lazy(() =>
  import('./pages/dashboard/DiscoverPage').then((m) => ({ default: m.DiscoverPage }))
);
const CommunitiesExplorePage = React.lazy(() =>
  import('./pages/communities/CommunitiesPages').then((m) => ({
    default: m.CommunitiesExplorePage,
  }))
);
const CommunityDetailsPage = React.lazy(() =>
  import('./pages/communities/CommunitiesPages').then((m) => ({
    default: m.CommunityDetailsPage,
  }))
);
const DiscussionsFeedPage = React.lazy(() =>
  import('./pages/discussions/DiscussionsPages').then((m) => ({
    default: m.DiscussionsFeedPage,
  }))
);
const DiscussionDetailPage = React.lazy(() =>
  import('./pages/discussions/DiscussionsPages').then((m) => ({
    default: m.DiscussionDetailPage,
  }))
);
const PeoplePage = React.lazy(() =>
  import('./pages/people/PeoplePages').then((m) => ({ default: m.PeoplePage }))
);
const MessagesPage = React.lazy(() =>
  import('./pages/messages/MessagesPage').then((m) => ({ default: m.MessagesPage }))
);
const ProfilePage = React.lazy(() =>
  import('./pages/people/PeoplePages').then((m) => ({ default: m.ProfilePage }))
);
const NotificationsPage = React.lazy(() =>
  import('./pages/notifications/NotificationsPage').then((m) => ({
    default: m.NotificationsPage,
  }))
);
const GlobalSearchPage = React.lazy(() =>
  import('./pages/settings/SearchAndSettingsPages').then((m) => ({
    default: m.GlobalSearchPage,
  }))
);
const SettingsPage = React.lazy(() =>
  import('./pages/settings/SearchAndSettingsPages').then((m) => ({
    default: m.SettingsPage,
  }))
);
const AdminDashboardPage = React.lazy(() =>
  import('./pages/admin/AdminPages').then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminModerationPage = React.lazy(() =>
  import('./pages/admin/AdminPages').then((m) => ({ default: m.AdminModerationPage }))
);
const AdminReportsPage = React.lazy(() =>
  import('./pages/admin/AdminPages').then((m) => ({ default: m.AdminReportsPage }))
);
const AdminUsersPage = React.lazy(() =>
  import('./pages/admin/AdminPages').then((m) => ({ default: m.AdminUsersPage }))
);
const AdminCommunitiesPage = React.lazy(() =>
  import('./pages/admin/AdminPages').then((m) => ({ default: m.AdminCommunitiesPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function RouteFallback() {
  return (
    <main className="relative z-10 min-h-screen flex items-center justify-center text-on-surface">
      <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
    </main>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AmbientFluxBackground />
        <AuthProvider>
        <BrowserRouter>
          <NotificationPopupProvider>
            <Suspense fallback={<RouteFallback />}>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/index.html" element={<Navigate to="/" replace />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/how-it-works" element={<HowItWorksPage />} />
              <Route path="/help" element={<HelpFaqPage />} />
              <Route path="/privacy" element={<PrivacyTermsPage />} />

              <Route
                path="/login"
                element={
                  <PublicOnlyRoute>
                    <LoginPage />
                  </PublicOnlyRoute>
                }
              />
              <Route
                path="/signup"
                element={
                  <PublicOnlyRoute>
                    <SignupPage />
                  </PublicOnlyRoute>
                }
              />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              {/* Onboarding */}
              <Route
                path="/onboarding"
                element={
                  <ProtectedRoute requireOnboarding={false}>
                    <OnboardingPage />
                  </ProtectedRoute>
                }
              />

              {/* Communities (Explore accessible publicly; detail/actions authenticated) */}
              <Route path="/communities" element={<CommunitiesExplorePage />} />
              <Route
                path="/communities/:id"
                element={
                  <ProtectedRoute>
                    <CommunityDetailsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/communities/:id/discussions"
                element={
                  <ProtectedRoute>
                    <CommunityDetailsPage />
                  </ProtectedRoute>
                }
              />

              {/* Authenticated Core Routes */}
              <Route
                path="/discover"
                element={
                  <ProtectedRoute>
                    <DiscoverPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/discussions"
                element={
                  <ProtectedRoute>
                    <DiscussionsFeedPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/discussions/:id"
                element={
                  <ProtectedRoute>
                    <DiscussionDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/people"
                element={
                  <ProtectedRoute>
                    <PeoplePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/messages"
                element={
                  <ProtectedRoute>
                    <MessagesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/messages/:conversationId"
                element={
                  <ProtectedRoute>
                    <MessagesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile/:username"
                element={
                  <ProtectedRoute>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/notifications"
                element={
                  <ProtectedRoute>
                    <NotificationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/search"
                element={
                  <ProtectedRoute>
                    <GlobalSearchPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute>
                    <SettingsPage />
                  </ProtectedRoute>
                }
              />

              {/* Administrative Routes */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute>
                    <AdminRoute>
                      <AdminDashboardPage />
                    </AdminRoute>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/moderation"
                element={
                  <ProtectedRoute>
                    <AdminRoute>
                      <AdminModerationPage />
                    </AdminRoute>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/reports"
                element={
                  <ProtectedRoute>
                    <AdminRoute>
                      <AdminReportsPage />
                    </AdminRoute>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <ProtectedRoute>
                    <AdminRoute>
                      <AdminUsersPage />
                    </AdminRoute>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/communities"
                element={
                  <ProtectedRoute>
                    <AdminRoute>
                      <AdminCommunitiesPage />
                    </AdminRoute>
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
          </NotificationPopupProvider>
        </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
