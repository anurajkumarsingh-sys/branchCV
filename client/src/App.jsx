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
        <main className="min-h-screen flex items-center justify-center bg-canvas dark:bg-canvas-dark text-ink dark:text-ink-dark px-4">
          <div className="max-w-md w-full rounded-xl border border-subtle dark:border-subtle-dark bg-surface dark:bg-surface-dark p-6 text-center space-y-3">
            <h1 className="text-base font-semibold">Something went wrong</h1>
            <p className="text-sm text-ink-muted dark:text-ink-dark-muted">
              An unexpected error interrupted this screen. Reloading usually resolves it.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-md bg-ink text-white dark:bg-ink-dark dark:text-canvas-dark px-4 py-2 text-sm font-medium hover:opacity-90"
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
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas dark:bg-canvas-dark text-ink-muted dark:text-ink-dark-muted text-sm">
        Checking session...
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
