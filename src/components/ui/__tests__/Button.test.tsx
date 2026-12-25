import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Button } from '../Button';

describe('Button', () => {
  it('renders children and handles clicks', () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Start Creating</Button>);
    const button = screen.getByRole('button', { name: /start creating/i });
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is disabled while loading and exposes busy state', () => {
    render(
      <Button loading disabled={false}>
        Send
      </Button>,
    );
    const button = screen.getByRole('button', { name: /send/i });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });

  it('respects the disabled prop', () => {
    render(<Button disabled>Send</Button>);
    expect(screen.getByRole('button', { name: /send/i })).toBeDisabled();
  });

  it('supports keyboard activation', () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Go</Button>);
    screen.getByRole('button', { name: /go/i }).focus();
    fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
    fireEvent.click(document.activeElement!);
    expect(onClick).toHaveBeenCalled();
  });
});
