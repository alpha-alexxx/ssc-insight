import { Skeleton } from "@/components/skeleton";
import styles from "./_journal/journal.module.css";
export default function Loading() {
  return <div className={styles.workspace} aria-label="Loading journal"><Skeleton width={160} height={56}/><div className={styles.tabs}><Skeleton width={160} height={46}/></div><div className={styles.writingLayout}><div className={styles.dayLoading}><Skeleton height={54}/><Skeleton height={448}/><Skeleton height={120}/></div><Skeleton height={300}/></div></div>;
}
