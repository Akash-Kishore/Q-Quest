'use client';

import styles from './circuit.module.css';

export default function CircuitError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className={styles.shell}>
      <div className={styles.modalBackdrop}>
        <section role="alert" className={styles.limitDialog}>
          <span className={styles.limitIcon} aria-hidden="true">!</span>
          <h2>The playground stopped</h2>
          <p>Something went wrong and this circuit could not be shown. Starting again opens an empty circuit. If you downloaded a ZIP in this browser, Restore brings back that copy.</p>
          <button type="button" onClick={() => retry()}>Start again</button>
        </section>
      </div>
    </main>
  );
}
