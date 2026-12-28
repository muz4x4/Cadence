/** The terms are outside this app's own folder, so a home screen shows them with a way back. */
export function OwnRiskLine({ className }: { className?: string }) {
  return (
    <p className={className}>
      © 2026 Muz. Free to use at your own risk.{' '}
      <a href="https://muz4x4.github.io/muz-apps/terms.html" target="_blank" rel="noopener noreferrer">
        Terms
      </a>
    </p>
  );
}
