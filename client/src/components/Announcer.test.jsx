import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Announcer from './Announcer.jsx';
import { useAnnouncement } from '../hooks/useAnnouncement.js';

function Harness() {
  const [message, announce] = useAnnouncement();

  return (
    <>
      <Announcer message={message} />
      <button type="button" onClick={() => announce('Saved')}>
        Save
      </button>
    </>
  );
}

describe('Announcer', () => {
  it('is an empty status region until something is announced', () => {
    render(<Announcer message={null} />);

    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('is hidden from sight but not from screen readers', () => {
    render(<Announcer message={{ id: 1, text: 'Saved' }} />);

    expect(screen.getByRole('status')).toHaveClass('sr-only');
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
  });

  it('keeps the same region and says the same words again as a new element', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const region = screen.getByRole('status');

    await user.click(screen.getByRole('button', { name: 'Save' }));
    const first = screen.getByText('Saved');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const second = screen.getByText('Saved');

    expect(screen.getByRole('status')).toBe(region);
    expect(second).not.toBe(first);
    expect(region).toHaveTextContent('Saved');
  });
});
