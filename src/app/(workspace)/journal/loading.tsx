import { Skeleton } from "@/components/skeleton";
import styles from "./_journal/journal.module.css";
import { JournalWritingSkeleton } from "./_journal/journal-skeleton";

export default function Loading() {
  return (
    <div className={styles.workspace} aria-label="Loading journal">
      <div className={styles.masthead}>
        <div>
          <Skeleton width={132} height={32} />
          <Skeleton width={260} height={24} className="mt-2" />
        </div>
        <Skeleton width={164} height={36} />
      </div>
      <JournalWritingSkeleton />
    </div>
  );
}
