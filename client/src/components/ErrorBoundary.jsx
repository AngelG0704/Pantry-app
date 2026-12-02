import { Component } from 'react';
import { monitoring } from '../monitoring.js';
import { usePageTitle } from '../hooks/usePageTitle.js';

function ErrorScreen() {
  usePageTitle('Something went wrong');

  return (
    <main>
      <div className="not-found" role="alert">
        <h1>Something went wrong</h1>
        <p>The page hit an unexpected problem. It has been reported.</p>
        <p>
          <a href="/">Reload the app</a>
        </p>
      </div>
    </main>
  );
}

// Catches an error thrown while rendering, so the visitor sees a message instead
// of a blank page, and reports it to error tracking. It replaces the whole app, so
// it brings its own <main> and <h1>. It reuses the "not found" page styling, and the link is a plain <a>, so it reloads the whole app.
class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    monitoring.captureError(error);
  }

  render() {
    if (!this.state.failed) {
      return this.props.children;
    }

    return <ErrorScreen />;
  }
}

export default ErrorBoundary;
