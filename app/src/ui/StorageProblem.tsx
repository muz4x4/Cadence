import controls from './common/controls.module.css';

/** Shown instead of the app when the browser won't open its storage, so that no other plan takes hers. */
export function StorageProblem() {
  return (
    <main className="notice">
      <h1>Your plan can’t be reached</h1>
      <p>
        This browser won’t open its storage just now. Nothing has been changed or deleted. Close Cadence and
        open it again. If this stays, please don’t clear any browser data. Tell Muz what you see here.
      </p>
      <button type="button" className={controls.primary} onClick={() => window.location.reload()}>
        Try again
      </button>
    </main>
  );
}
