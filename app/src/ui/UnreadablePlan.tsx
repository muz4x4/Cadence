/** Shown instead of the app, so that nothing can overwrite a plan that couldn't be read. */
export function UnreadablePlan() {
  return (
    <main className="notice">
      <h1>Your plan couldn’t be opened</h1>
      <p>
        Nothing has been changed or deleted. Please don’t clear any browser data. Tell Muz what you see here.
      </p>
    </main>
  );
}
