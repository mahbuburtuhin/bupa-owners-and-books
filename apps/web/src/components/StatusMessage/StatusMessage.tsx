import type { ReactNode } from 'react';
import styles from './StatusMessage.module.css';

interface StatusMessageProps {
  /** `error` is announced immediately (role="alert"); `info` politely (role="status"). */
  tone?: 'info' | 'error';
  title?: string;
  children: ReactNode;
  /** Shown as "Reference: …" so users can quote it to support. */
  reference?: string | undefined;
  action?: { label: string; onClick: () => void } | undefined;
}

export function StatusMessage({
  tone = 'info',
  title,
  children,
  reference,
  action,
}: StatusMessageProps) {
  const className = tone === 'error' ? `${styles.message} ${styles.error}` : styles.message;
  return (
    <div className={className} role={tone === 'error' ? 'alert' : 'status'}>
      {title && <p className={styles.title}>{title}</p>}
      <p className={styles.body}>{children}</p>
      {reference && <p className={styles.reference}>Reference: {reference}</p>}
      {action && (
        <button type="button" className={styles.action} onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  );
}
