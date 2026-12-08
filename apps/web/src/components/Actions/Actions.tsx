import styles from './Actions.module.css';

interface ActionsProps {
  onGetBooks: () => void;
  onHardcoverOnly: () => void;
}

/**
 * "Get Books" comes first in the DOM (it is the primary action, and first on mobile). On
 * desktop it is displayed on the right. The two actions are independent, so the visual order
 * changing does not change their meaning (WCAG 2.4.3).
 */
export function Actions({ onGetBooks, onHardcoverOnly }: ActionsProps) {
  return (
    <div className={styles.actions}>
      <button type="button" className={styles.primary} onClick={onGetBooks}>
        Get Books
      </button>
      <button type="button" className={styles.link} onClick={onHardcoverOnly}>
        Hardcover only
      </button>
    </div>
  );
}
