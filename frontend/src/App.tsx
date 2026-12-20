import { AnimatePresence, MotionConfig } from 'framer-motion';
import { Suspense, lazy } from 'react';
import { AppShell } from './components/layout/AppShell';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { CardSkeletonGrid } from './components/ui/Skeleton';
import { AuthProvider } from './context/AuthProvider';
import { DataProvider } from './context/DataProvider';
import { KeyVaultProvider } from './context/KeyVaultProvider';
import { ToastProvider } from './context/ToastProvider';
import { TransactionProvider } from './context/TransactionProvider';
import { WalletProvider } from './context/WalletProvider';
import { LandingPage } from './pages/LandingPage';
import { RouterProvider } from './router/RouterProvider';
import { useRouter } from './router/routerContext';

const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })));
const BountyDetailPage = lazy(() =>
  import('./pages/BountyDetailPage').then((m) => ({ default: m.BountyDetailPage })),
);
const BountyMarketplacePage = lazy(() =>
  import('./pages/BountyMarketplacePage').then((m) => ({ default: m.BountyMarketplacePage })),
);
const ContactPage = lazy(() =>
  import('./pages/ContactPage').then((m) => ({ default: m.ContactPage })),
);
const CreateBountyPage = lazy(() =>
  import('./pages/CreateBountyPage').then((m) => ({ default: m.CreateBountyPage })),
);
const DocumentationPage = lazy(() =>
  import('./pages/DocumentationPage').then((m) => ({ default: m.DocumentationPage })),
);
const FaqPage = lazy(() => import('./pages/FaqPage').then((m) => ({ default: m.FaqPage })));
const LeaderboardPage = lazy(() =>
  import('./pages/LeaderboardPage').then((m) => ({ default: m.LeaderboardPage })),
);
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);
const OrganizationDashboardPage = lazy(() =>
  import('./pages/OrganizationDashboardPage').then((m) => ({
    default: m.OrganizationDashboardPage,
  })),
);
const ProfileSettingsPage = lazy(() =>
  import('./pages/ProfileSettingsPage').then((m) => ({ default: m.ProfileSettingsPage })),
);
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);
const ResearcherDashboardPage = lazy(() =>
  import('./pages/ResearcherDashboardPage').then((m) => ({
    default: m.ResearcherDashboardPage,
  })),
);
const SubmissionManagementPage = lazy(() =>
  import('./pages/SubmissionManagementPage').then((m) => ({
    default: m.SubmissionManagementPage,
  })),
);

function RouteSwitch() {
  const { pathname } = useRouter();

  const renderPage = () => {
    if (pathname === '/') return <LandingPage key="landing" />;
    if (pathname === '/login') return <LoginPage key="login" />;
    if (pathname === '/register') return <RegisterPage key="register" />;
    if (pathname === '/bounties') return <BountyMarketplacePage key="bounties" />;

    if (pathname.startsWith('/bounties/')) {
      const bountyId = decodeURIComponent(pathname.slice('/bounties/'.length));
      if (bountyId && !bountyId.includes('/')) {
        return <BountyDetailPage key={`bounty-${bountyId}`} bountyId={bountyId} />;
      }
    }

    if (pathname === '/researcher') {
      return (
        <ProtectedRoute key="researcher" requiredRole="researcher">
          <ResearcherDashboardPage />
        </ProtectedRoute>
      );
    }

    if (pathname === '/organization') {
      return (
        <ProtectedRoute key="organization" requiredRole="organization">
          <OrganizationDashboardPage />
        </ProtectedRoute>
      );
    }

    if (pathname === '/create-bounty') {
      return (
        <ProtectedRoute key="create-bounty" requiredRole="organization">
          <CreateBountyPage />
        </ProtectedRoute>
      );
    }

    if (pathname === '/submissions') {
      return (
        <ProtectedRoute key="submissions">
          <SubmissionManagementPage />
        </ProtectedRoute>
      );
    }

    if (pathname === '/settings') {
      return (
        <ProtectedRoute key="settings">
          <ProfileSettingsPage />
        </ProtectedRoute>
      );
    }

    if (pathname === '/leaderboard') return <LeaderboardPage key="leaderboard" />;
    if (pathname === '/about') return <AboutPage key="about" />;
    if (pathname === '/docs') return <DocumentationPage key="docs" />;
    if (pathname === '/faq') return <FaqPage key="faq" />;
    if (pathname === '/contact') return <ContactPage key="contact" />;

    return <NotFoundPage key="not-found" />;
  };

  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <CardSkeletonGrid count={2} />
        </div>
      }
    >
      <AnimatePresence mode="wait">{renderPage()}</AnimatePresence>
    </Suspense>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <RouterProvider>
        <ToastProvider>
          <WalletProvider>
            <TransactionProvider>
              <AuthProvider>
                <KeyVaultProvider>
                  <DataProvider>
                    <AppShell>
                      <RouteSwitch />
                    </AppShell>
                  </DataProvider>
                </KeyVaultProvider>
              </AuthProvider>
            </TransactionProvider>
          </WalletProvider>
        </ToastProvider>
      </RouterProvider>
    </MotionConfig>
  );
}

export default App;
