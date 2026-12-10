import type { Prisma } from "@/generated/prisma/client";
/** This utility is called only after requireUser verifies the current session. */
export async function resetJournalAccount(
  tx: Prisma.TransactionClient,
  userId: string,
  execute = false,
) {
  const where = { userId };
  const [entries, checkins, letters, questions, collections] = await Promise.all([
    tx.journalEntry.count({ where }),
    tx.journalCheckin.count({ where }),
    tx.journalCapsule.count({ where }),
    tx.journalQuestion.count({ where }),
    tx.journalCollection.count({ where }),
  ]);
  const counts = { entries, checkins, letters, questions, collections };
  if (execute) {
    // Include Trash. Deliberately name every table: never cascade into tracker data.
    await tx.journalEntry.deleteMany({ where });
    await tx.journalCheckin.deleteMany({ where });
    await tx.journalCapsule.deleteMany({ where });
    await tx.journalQuestion.deleteMany({ where });
    await tx.journalCollection.deleteMany({ where });
  }
  return { executed: execute, counts };
}
