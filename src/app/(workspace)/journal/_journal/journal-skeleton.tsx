import { Skeleton } from "@/components/skeleton";
import styles from "./journal.module.css";

/** Matches the dated document and its compact support dossier. */
export function JournalWritingSkeleton() {
  return (
      <div className={styles.writingLayout}>
        <div className={styles.sheetColumn}>
          <div className={styles.paperSheet} aria-hidden="true">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-4 sm:px-5">
              <div className="flex items-center gap-3">
                <div className="flex flex-col gap-1.5">
                  <Skeleton width={142} height={24} />
                  <Skeleton width={104} height={13} />
                </div>
                <Skeleton width={76} height={34} />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton width={94} height={28} />
                <Skeleton width={90} height={32} />
              </div>
            </div>
            <div className="flex items-center gap-1 border-b border-border px-3 py-2">
              {Array.from({ length: 7 }, (_, index) => (
                <Skeleton key={index} width={32} height={30} />
              ))}
            </div>
            <div className="min-h-[460px] p-5 sm:min-h-[520px] sm:p-7">
              <div className="flex flex-col gap-4">
                <Skeleton className="max-w-full" width="86%" height={17} />
                <Skeleton className="max-w-full" width="94%" height={17} />
                <Skeleton className="max-w-full" width="78%" height={17} />
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 sm:px-5">
              <Skeleton width={106} height={13} />
              <Skeleton width={138} height={13} />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 px-1">
            <Skeleton width={174} height={13} />
            <Skeleton width={124} height={32} />
          </div>
        </div>
        <div className={styles.dossierColumn} aria-hidden="true">
          <div className={styles.dossierCard}>
            <Skeleton width={118} height={17} />
            <Skeleton className="mt-4 max-w-full" width={150} height={13} />
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {Array.from({ length: 8 }, (_, index) => (
                <Skeleton key={index} height={56} />
              ))}
            </div>
            <Skeleton className="mt-4 max-w-full" height={30} />
          </div>
          <div className={styles.dossierCard}>
            <Skeleton width={150} height={17} />
            <Skeleton className="mt-4 max-w-full" width="92%" height={15} />
            <Skeleton className="mt-2 max-w-full" width="76%" height={15} />
            <Skeleton className="mt-4 max-w-full" height={78} />
          </div>
          <div className={styles.dossierCard}>
            <Skeleton width={160} height={17} />
            <Skeleton className="mt-4 max-w-full" height={34} />
            <Skeleton className="mt-2 max-w-full" height={34} />
          </div>
        </div>
      </div>
  );
}
