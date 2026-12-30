import { Component } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Workspace from './pages/Workspace';
import CompareView from './pages/CompareView';
import SharedReview from './pages/SharedReview';

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen flex items-center justify-center bg-canvas dark:bg-black text-ink dark:text-zinc-100 px-4">
          <div className="max-w-md w-full rounded-2xl border border-zinc-200 dark:border-white/[0.12] bg-white dark:bg-[#0B0B0E] p-7 text-center space-y-3">
            <h1 className="font-display text-2xl text-zinc-950 dark:text-white">Something went wrong</h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              An unexpected error interrupted this screen. Reloading usually resolves it.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-full bg-zinc-950 text-white dark:bg-white dark:text-black px-5 py-2 text-xs font-medium hover:opacity-90"
            >
              Reload page
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading, token } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas dark:bg-black text-zinc-500 text-sm">
        Checking session...
      </div>
    );
  }

  if (!isAuthenticated && token) {
    return (
      <div className="min-h-screen flex items-center justify-center gap-3 bg-canvas dark:bg-black text-zinc-500 text-sm">
        Could not verify your session.
        <button type="button" className="underline" onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}

export default function App() {
  return (
    <ErrorBoundary>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/repo/:repoId"
          element={
            <ProtectedRoute>
              <Workspace />
            </ProtectedRoute>
          }
        />
        <Route
          path="/repo/:repoId/compare"
          element={
            <ProtectedRoute>
              <CompareView />
            </ProtectedRoute>
          }
        />
        <Route path="/share/:token" element={<SharedReview />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ErrorBoundary>
  );
}
