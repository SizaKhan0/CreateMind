import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Login from '../Login';
import Signup from '../Signup';
import { I18nProvider } from '../../../lib/i18n';
import { ToastProvider } from '../../../components/ui/Toast';

const signUpMock = vi.fn();
const signInMock = vi.fn();

vi.mock('../../../lib/supabase', () => ({
  getSupabase: () => ({
    auth: {
      signUp: signUpMock,
      signInWithPassword: signInMock,
    },
  }),
  getSupabaseUrl: () => 'https://example.supabase.co',
  getFunctionsUrl: () => 'https://example.supabase.co/functions/v1',
}));

function renderPage(node: React.ReactNode, path = '/login') {
  return render(
    <I18nProvider initialLocale="en">
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/login" element={<>{node}</>} />
            <Route path="/signup" element={<>{node}</>} />
            <Route path="/" element={<div>home-page</div>} />
            <Route path="/verify-email" element={<div>verify-page</div>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </I18nProvider>,
  );
}

describe('authentication flows', () => {
  beforeEach(() => {
    signUpMock.mockReset();
    signInMock.mockReset();
  });

  it('shows an error for invalid credentials', async () => {
    signInMock.mockResolvedValue({
      data: { session: null },
      error: { message: 'Invalid login credentials' },
    });
    renderPage(<Login />);

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'user@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), {
      target: { value: 'wrong-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^log in$/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/invalid email or password/i);
    });
    expect(signInMock).toHaveBeenCalledWith({
      email: 'user@example.com',
      password: 'wrong-password',
    });
  });

  it('redirects to home after a successful login', async () => {
    signInMock.mockResolvedValue({
      data: { session: { access_token: 'token' } },
      error: null,
    });
    renderPage(<Login />);

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'user@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^log in$/i }));

    await waitFor(() => {
      expect(screen.getByText('home-page')).toBeInTheDocument();
    });
    expect(signInMock).toHaveBeenCalledTimes(1);
  });

  it('sends unconfirmed logins to the verify screen', async () => {
    signInMock.mockResolvedValue({
      data: { session: null },
      error: { message: 'Email not confirmed' },
    });
    renderPage(<Login />);

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'new@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^log in$/i }));

    await waitFor(() => {
      expect(screen.getByText('verify-page')).toBeInTheDocument();
    });
  });

  it('rejects short passwords on signup before calling Supabase', async () => {
    signUpMock.mockResolvedValue({ data: { session: null, user: null }, error: null });
    renderPage(<Signup />, '/signup');

    fireEvent.change(screen.getByLabelText(/display name/i), { target: { value: 'Test' } });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'new@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: 'short' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: /sign up/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/at least 8 characters/i);
    });
    expect(signUpMock).not.toHaveBeenCalled();
  });

  it('rejects mismatched passwords on signup', async () => {
    renderPage(<Signup />, '/signup');

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'new@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: 'password123' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: 'password456' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign up/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/do not match/i);
    });
    expect(signUpMock).not.toHaveBeenCalled();
  });

  it('signs up and routes to verification when no session returns', async () => {
    signUpMock.mockResolvedValue({ data: { session: null, user: { id: 'u1' } }, error: null });
    renderPage(<Signup />, '/signup');

    fireEvent.change(screen.getByLabelText(/display name/i), { target: { value: 'Test User' } });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'new@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: 'password123' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), {
      target: { value: 'password123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign up/i }));

    await waitFor(() => {
      expect(screen.getByText('verify-page')).toBeInTheDocument();
    });
    expect(signUpMock).toHaveBeenCalledTimes(1);
    const args = signUpMock.mock.calls[0][0] as { email: string; password: string };
    expect(args.email).toBe('new@example.com');
    expect(args.password).toBe('password123');
  });
});
