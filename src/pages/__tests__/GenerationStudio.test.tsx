import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ImagePage from '../ImagePage';
import { I18nProvider } from '../../lib/i18n';
import { ToastProvider } from '../../components/ui/Toast';

const modelsState: { models: unknown[]; loading: boolean; configured: boolean } = {
  models: [],
  loading: false,
  configured: false,
};

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ profile: { plan_code: 'free' }, user: { id: 'u1' } }),
}));

vi.mock('../../hooks/useModels', () => ({
  useModels: () => ({
    models: modelsState.models,
    providers: null,
    loading: modelsState.loading,
    error: null,
    reload: vi.fn(),
    isConfigured: () => modelsState.configured,
  }),
}));

function renderStudio() {
  return render(
    <I18nProvider initialLocale="en">
      <ToastProvider>
        <MemoryRouter>
          <ImagePage />
        </MemoryRouter>
      </ToastProvider>
    </I18nProvider>,
  );
}

describe('AI Image studio', () => {
  beforeEach(() => {
    modelsState.models = [];
    modelsState.loading = false;
    modelsState.configured = false;
  });

  it('renders the page title and description', () => {
    renderStudio();
    expect(screen.getByRole('heading', { name: /ai image/i })).toBeInTheDocument();
    expect(screen.getByText(/turn text into stunning visuals/i)).toBeInTheDocument();
  });

  it('shows an empty state when no image models are configured', () => {
    renderStudio();
    expect(screen.getByText(/no image models are configured yet/i)).toBeInTheDocument();
  });

  it('shows a loading state while models load', () => {
    modelsState.loading = true;
    renderStudio();
    expect(screen.getByText(/loading/i)).toBeInTheDocument();
  });

  it('offers the prompt form when a model exists and reports Part 2 honestly on submit', () => {
    modelsState.configured = true;
    modelsState.models = [
      {
        id: 'm1',
        provider: 'mock',
        model_key: 'mock-image',
        display_name: 'Mock Image',
        modality: 'image',
        license: null,
        description: null,
        enabled: true,
        credit_cost: 2,
        requires_premium: false,
        sort_order: 1,
        created_at: '',
        updated_at: '',
      },
    ];
    renderStudio();

    expect(screen.getByLabelText(/describe your image/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /generate image/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/describe your image/i), {
      target: { value: 'A mountain lake at sunrise' },
    });
    fireEvent.click(screen.getByRole('button', { name: /generate image/i }));

    // The submit performs a real availability report — never fakes a result.
    expect(screen.getByRole('status')).toHaveTextContent(/part 2/i);
  });

  it('flags unconfigured providers on the model badge', () => {
    modelsState.models = [
      {
        id: 'm1',
        provider: 'groq',
        model_key: 'img-model',
        display_name: 'Img Model',
        modality: 'image',
        license: null,
        description: null,
        enabled: true,
        credit_cost: 5,
        requires_premium: false,
        sort_order: 1,
        created_at: '',
        updated_at: '',
      },
    ];
    modelsState.configured = false;
    renderStudio();
    expect(screen.getByText(/provider not configured/i)).toBeInTheDocument();
  });
});
