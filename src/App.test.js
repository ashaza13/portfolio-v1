import { render, screen } from '@testing-library/react';
import App from './App';

beforeAll(() => {
  // jsdom has no IntersectionObserver; the nav uses it to track the current section.
  window.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

test('renders the hero, the flow graphic and every section', () => {
  render(<App />);
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Ashaz Ahmed/);
  expect(screen.getByRole('img', { name: /pipelines stream raw rows/i })).toBeInTheDocument();
  ['top', 'story', 'systems', 'record', 'work', 'stack', 'contact'].forEach((id) => {
    expect(document.getElementById(id)).toBeInTheDocument();
  });
  expect(screen.getByRole('img', { name: /The start, A science-fair website/ })).toBeInTheDocument();
});
