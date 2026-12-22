import { Component } from "react";

/** Catches a page that breaks while drawing, so the rest of the store keeps working around it. */
export class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="wrap py-28" role="alert">
        <h1>This page stopped working</h1>
        <p className="mt-4 text-ink-soft">Your cart is safe. Reload the page to continue.</p>
        <button type="button" className="btn btn-primary mt-8" onClick={() => location.reload()}>Reload page</button>
      </div>
    );
  }
}
