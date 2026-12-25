import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute, AdminRoute, GuestRoute } from '../RouteGuards';

const authState = { session: null as unknown, loading: false, isAdmin: false };

vi.mock('../../../hooks/useAuth', () => ({
  useAuth: () => authState,
}));

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<div>login-page</div>} />
        </Route>
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<div>home-page</div>} />
          <Route element={<AdminRoute />}>
            <Route path="/admin" element={<div>admin-page</div>} />
          </Route>
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('route guards', () => {
  beforeEach(() => {
    authState.session = null;
    authState.loading = false;
    authState.isAdmin = false;
  });

  it('redirects anonymous users from protected routes to /login', () => {
    renderAt('/');
    expect(screen.getByText('login-page')).toBeInTheDocument();
    expect(screen.queryByText('home-page')).not.toBeInTheDocument();
  });

  it('redirects non-admins away from /admin', () => {
    authState.session = { access_token: 'x' };
    renderAt('/admin');
    expect(screen.getByText('home-page')).toBeInTheDocument();
    expect(screen.queryByText('admin-page')).not.toBeInTheDocument();
  });

  it('renders the admin area for administrators', () => {
    authState.session = { access_token: 'x' };
    authState.isAdmin = true;
    renderAt('/admin');
    expect(screen.getByText('admin-page')).toBeInTheDocument();
  });

  it('lets authenticated users past ProtectedRoute', () => {
    authState.session = { access_token: 'x' };
    renderAt('/');
    expect(screen.getByText('home-page')).toBeInTheDocument();
  });

  it('redirects authenticated users away from guest pages', () => {
    authState.session = { access_token: 'x' };
    renderAt('/login');
    expect(screen.getByText('home-page')).toBeInTheDocument();
    expect(screen.queryByText('login-page')).not.toBeInTheDocument();
  });

  it('shows a loading state while the session resolves', () => {
    authState.loading = true;
    renderAt('/');
    expect(screen.queryByText('login-page')).not.toBeInTheDocument();
    expect(screen.queryByText('home-page')).not.toBeInTheDocument();
    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });
});
