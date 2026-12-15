import { Component } from "react";
import { Link } from "react-router-dom";

const isChunkError = (e) => /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError/i.test(String(e?.message || e));

/**
 * Catches a crash in one page so the rest of the site (navbar, footer) keeps working, and offers "Try again".
 * After a new deploy the old page files are gone: a failed page download reloads the site once to get the new ones.
 * `resetKey` (the URL path) clears the error when the person navigates elsewhere.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    if (isChunkError(error)) {
      let tried = false;
      try { tried = sessionStorage.getItem("sh_chunk_reload") === "1"; sessionStorage.setItem("sh_chunk_reload", "1"); } catch { /* private mode */ }
      if (!tried) location.reload();
    }
  }

  componentDidUpdate(prev) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    const bn = typeof document !== "undefined" && document.documentElement.lang === "bn";
    return (
      <div className="page eb-page" role="alert">
        <div className="wrap narrow eb-box">
          <p className="eb-emoji" aria-hidden="true">🛠️</p>
          <h1 className="h2">{bn ? "এই পেজে একটা সমস্যা হয়েছে" : "Something went wrong on this page"}</h1>
          <p className="muted">{bn ? "বাকি সাইট ঠিক আছে। আবার চেষ্টা করো, না হলে হোমে ফিরে যাও।" : "The rest of the site is fine. Try again, or go back home."}</p>
          <div className="eb-actions">
            <button type="button" className="btn btn-ink" onClick={() => { try { sessionStorage.removeItem("sh_chunk_reload"); } catch { /* */ } this.setState({ error: null }); }}>
              {bn ? "আবার চেষ্টা করো" : "Try again"}
            </button>
            <Link className="btn btn-ghost" to="/" onClick={() => this.setState({ error: null })}>{bn ? "হোমে যাও" : "Go home"}</Link>
          </div>
        </div>
      </div>
    );
  }
}
