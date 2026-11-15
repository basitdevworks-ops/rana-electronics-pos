import "./NotFound.css";

function NotFound() {
  return (
    <main className="not-found-page">
      <section className="not-found-card">
        <div className="not-found-code">404</div>
        <h1>Page Not Found</h1>
        <p>
          The requested Rana Electronics POS page could not be found.
        </p>

        <button type="button" className="primary-button">
          Return to Dashboard
        </button>
      </section>
    </main>
  );
}

export default NotFound;
