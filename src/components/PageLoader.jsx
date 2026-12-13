export default function PageLoader({ label = "Loading page..." }) {
  return (
    <div className="auth-loading-screen" role="status" aria-label={label}>
      <div className="loading-spinner" />
      <p>{label}</p>
    </div>
  );
}
