import { database } from "@/platform/db";
import { importJournal, journalImportPreview } from "@/features/journal/service";
import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import type { CustomExamDef } from "@/platform/exams";
import {
  getTrackerSettings,
  invalidateSettings,
  toCustomExamDef,
  type TrackerSettingsShape,
} from "@/platform/exam-settings";
import {
  attemptData,
  attemptInclude,
  toAttempt,
} from "@/features/attempts/server/attempt-persistence";
import {
  BACKUP_INSERT_CHUNK_SIZE,
  attemptFingerprint,
  buildBackup,
  planImport,
  plannerCounts,
  type BackupPreview,
  type ImportOptions,
  type ImportResult,
  type ParsedBackup,
  type BackupSettings,
} from "@/features/backup/backup-plan";
import { normalizeSubtasks } from "@/features/tasks/domain";
import { clampImportedDeletedAt } from "@/features/recovery/retention";
import { RequestError } from "@/platform/http/server-http";

// Settings live in exam-settings.ts since the backup import path also
// re-exports invalidation from here for existing importers.
export {
  getTrackerSettings as getSettings,
  saveTrackerSettings as saveSettings,
  invalidateSettings,
  loadExamContext,
  type TrackerSettingsShape,
} from "@/platform/exam-settings";

export async function exportBackup(userId: string) {
  return database().$transaction(
    async (tx) => {
      const [rows, settings, customExamRows, planTasks, planDays, groups, tasks, plans] =
        await Promise.all([
          tx.mockAttempt.findMany({
            where: { userId, deletedAt: null },
            include: attemptInclude,
            orderBy: [{ completedAt: "asc" }, { id: "asc" }],
          }),
          getTrackerSettings(userId),
          tx.customExam.findMany({
            where: { userId },
            orderBy: { createdAt: "asc" },
            select: { id: true, name: true, tiers: true },
          }),
          // Planner data is part of the account's study record: leaving it
          // out made the "portable backup" silently drop every completion,
          // note and personal task.
          tx.planTaskProgress.findMany({
            where: { userId },
            orderBy: { taskKey: "asc" },
          }),
          tx.planDayProgress.findMany({
            where: { userId },
            orderBy: { day: "asc" },
          }),
          tx.todoGroup.findMany({
            where: { userId, deletedAt: null },
            orderBy: { createdAt: "asc" },
            select: { id: true, name: true },
          }),
          tx.personalTask.findMany({
            where: { userId, deletedAt: null },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          }),
          // A user plan is study record too: it is the schedule an imported
          // document became. Trashed plans stay out, like trashed tasks.
          tx.studyPlan.findMany({
            where: { userId, deletedAt: null },
            orderBy: [{ startDate: "asc" }, { createdAt: "asc" }],
            include: {
              items: { orderBy: [{ date: "asc" }, { position: "asc" }] },
            },
          }),
        ]);

      const groupNameById = new Map(groups.map((g) => [g.id, g.name]));
      return buildBackup(
        rows.map(toAttempt),
        {
          activeExamId: settings.activeExamId,
          activeTierId: settings.activeTierId,
          enabledTiers: settings.enabledTiers,
          targets: settings.targets,
          preferences: settings.preferences,
        },
        customExamRows.map(toCustomExamDef).filter((exam): exam is CustomExamDef => exam != null),
        new Date(),
        {
          planTasks: planTasks.map((row) => ({
            taskKey: row.taskKey,
            completed: row.completed,
            score: row.score,
            percentile: row.percentile,
            wrong: row.wrong,
            unattempted: row.unattempted,
            rev1: row.rev1,
            rev2: row.rev2,
            rev3: row.rev3,
            notes: row.notes,
          })),
          planDays: planDays.map((row) => ({
            day: row.day,
            checklistDone: row.checklistDone,
            revisionDone: row.revisionDone,
            dayNotes: row.dayNotes,
          })),
          todoGroups: groups.map((group) => ({ name: group.name })),
          personalTasks: tasks.map((task) => ({
            title: task.title,
            notes: task.notes,
            dueDate: task.dueDate,
            url: task.url,
            resourceLabel: task.resourceLabel,
            category: task.category,
            priority: task.priority,
            status: task.status,
            groupName: task.groupId ? (groupNameById.get(task.groupId) ?? null) : null,
            subtasks: normalizeSubtasks(task.subtasks),
            deletedAt: task.deletedAt?.toISOString() ?? null,
            createdAt: task.createdAt.toISOString(),
          })),
          plans: plans.map((plan) => ({
            title: plan.title,
            notes: plan.notes,
            source: plan.source,
            sourceLabel: plan.sourceLabel,
            startDate: plan.startDate,
            endDate: plan.endDate,
            items: plan.items.map((item) => ({
              date: item.date,
              startMinute: item.startMinute,
              durationMinutes: item.durationMinutes,
              title: item.title,
              kind: item.kind,
              subject: item.subject,
              url: item.url,
              notes: item.notes,
              completed: item.completed,
            })),
          })),
        },
      );
    },
    { isolationLevel: "RepeatableRead" },
  );
}

function importFingerprint(input: {
  userId: string;
  existing: string[];
  currentSettings: string | null;
  incoming: string[];
  settings: string | null;
  /** Serialized planner content — preview invalidation must see it. */
  planner?: string;
  mode: ImportOptions["mode"];
  applyTarget: boolean;
}) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        input.userId,
        [...input.existing].sort(),
        input.currentSettings,
        [...input.incoming].sort(),
        input.settings,
        input.planner ?? null,
        input.mode,
        input.applyTarget,
      ]),
    )
    .digest("hex");
}

function* chunks<T>(items: T[], size: number) {
  for (let index = 0; index < items.length; index += size) yield items.slice(index, index + size);
}

export async function importBackup(
  userId: string,
  backup: ParsedBackup,
  options: ImportOptions,
): Promise<BackupPreview | ImportResult> {
  return database().$transaction(
    async (tx) => {
      const [existingRows, currentSettings] = await Promise.all([
        tx.mockAttempt.findMany({
          // Dedupe against live rows only: a trashed twin must not block an
          // import, and a merge never resurrects deleted work.
          where: { userId, deletedAt: null },
          include: attemptInclude,
        }),
        getTrackerSettings(userId),
      ]);
      const existing = existingRows.map(toAttempt);
      const plan = planImport(existing, backup.attempts, options.mode);
      const incomingSettings = backup.hasSettings ? backup.settings : null;
      const settingsKey = (value: BackupSettings | TrackerSettingsShape | null) =>
        value == null
          ? null
          : JSON.stringify([
              value.activeExamId,
              value.activeTierId,
              [...value.enabledTiers].sort(),
              value.targets,
              value.preferences ?? null,
            ]);
      const [existingPlanTasks, existingPlanDays, existingPersonalTasks] = await Promise.all([
        tx.planTaskProgress.count({ where: { userId } }),
        tx.planDayProgress.count({ where: { userId } }),
        tx.personalTask.count({ where: { userId } }),
      ]);
      const incomingPlanner = plannerCounts(backup.planner);
      const existingPlanner = {
        existingPlanTasks,
        existingPlanDays,
        existingPersonalTasks,
      };
      const journalPreview =
        options.applyJournal && backup.journal
          ? await journalImportPreview(tx, userId, backup.journal)
          : null;
      const fingerprint = importFingerprint({
        userId,
        existing: existing.map((attempt) => attemptFingerprint(attempt)),
        currentSettings: settingsKey(currentSettings),
        incoming: backup.attempts.map((attempt) => attemptFingerprint(attempt)),
        settings: incomingSettings ? settingsKey(incomingSettings) : null,
        // Planner rows are part of what the import changes, so the preview
        // fingerprint has to cover them: a file whose only difference is a
        // completed task must still invalidate a stale preview.
        planner: JSON.stringify([
          backup.planner,
          !!options.applyJournal,
          backup.journal ?? null,
          journalPreview?.fingerprint ?? null,
        ]),
        mode: options.mode,
        applyTarget: options.applyTarget,
      });
      const settingsAvailable = backup.hasSettings;
      const settingsApplied = settingsAvailable && options.applyTarget;
      const settingsChanged =
        settingsApplied && settingsKey(currentSettings) !== settingsKey(incomingSettings);
      const settingsPreview = {
        available: settingsAvailable,
        applied: settingsApplied,
        changed: settingsChanged,
      };
      const plannerPreview = { ...incomingPlanner, ...existingPlanner };
      if (options.preview)
        return {
          mode: options.mode,
          formatVersion: backup.version,
          journal: {
            available: !!backup.journal,
            selected: !!options.applyJournal,
            entries: journalPreview?.entries ?? 0,
            capsules: journalPreview?.capsules ?? 0,
            checkins: journalPreview?.checkins ?? 0,
            collections: journalPreview?.collections ?? 0,
            conflicts: journalPreview?.conflicts ?? 0,
          },
          legacy: backup.legacy,
          exportedAt: backup.exportedAt,
          total: plan.total,
          subjectResults: backup.attempts.reduce(
            (total, attempt) => total + attempt.subjects.length,
            0,
          ),
          importable: plan.importable,
          skippedDuplicates: plan.skippedDuplicates,
          conflicts: plan.conflicts,
          existingTargetCount: existing.length,
          willDelete: options.mode === "replace" ? existing.length : 0,
          settings: settingsPreview,
          planner: plannerPreview,
          samples: {
            skippedDuplicates: plan.skippedSamples,
            conflicts: plan.conflictSamples,
          },
          warnings: backup.warnings,
          previewFingerprint: fingerprint,
        } satisfies BackupPreview;

      if (!options.legacyRequest) {
        if (!options.previewFingerprint)
          throw new RequestError("Preview the backup before importing it.", 400);
        if (options.previewFingerprint !== fingerprint)
          throw new RequestError(
            "Your workspace or preview changed. Review the backup again.",
            409,
          );
      }
      if (options.mode === "replace" && !options.confirmReplace)
        throw new RequestError("Confirm replacing this account's data before importing.", 400);

      let deleted = 0;
      if (options.mode === "replace") {
        // Replace mirrors the file onto LIVE mocks only. Trash is deliberately
        // untouched: trashing thousands of rows would flood /trash and let a
        // restore re-create records the imported file already replaced.
        const result = await tx.mockAttempt.deleteMany({
          where: { userId, deletedAt: null },
        });
        deleted = result.count;
      }

      const rows = plan.accepted.map((attempt) => {
        const { subjects, ...data } = attemptData(attempt);
        return { id: randomUUID(), data, subjects: subjects.create };
      });
      for (const chunk of chunks(rows, BACKUP_INSERT_CHUNK_SIZE)) {
        await tx.mockAttempt.createMany({
          data: chunk.map(({ id, data }) => ({ id, ...data, userId })),
        });
        await tx.subjectResult.createMany({
          data: chunk.flatMap(({ id, subjects }) =>
            subjects.map((subject) => ({
              ...subject,
              attemptId: id,
            })),
          ),
        });
      }

      // Custom exams ride along with v3 backups; rows the account already
      // has (same id) are left untouched so re-imports stay idempotent. A
      // trashed row is restored instead: importing attempts that reference it
      // would otherwise leave them scoped to an exam the catalog no longer
      // lists.
      if (backup.customExams.length) {
        const existingRows = await tx.customExam.findMany({
          where: { userId, id: { in: backup.customExams.map((e) => e.id) } },
          select: { id: true, deletedAt: true },
        });
        const have = new Set(existingRows.map((row) => row.id));
        const trashed = existingRows.filter((row) => row.deletedAt).map((row) => row.id);
        if (trashed.length)
          await tx.customExam.updateMany({
            where: { userId, id: { in: trashed } },
            data: { deletedAt: null },
          });
        const missing = backup.customExams.filter((exam) => !have.has(exam.id));
        if (missing.length)
          await tx.customExam.createMany({
            data: missing.map((exam) => ({
              id: exam.id,
              userId,
              name: exam.name,
              tiers: exam.tiers,
            })),
          });
      }

      let appliedSettings = false;
      if (settingsApplied && incomingSettings) {
        await tx.trackerSettings.upsert({
          where: { userId },
          create: {
            userId,
            activeExamId: incomingSettings.activeExamId,
            activeTierId: incomingSettings.activeTierId,
            enabledTiers: incomingSettings.enabledTiers,
            targets: incomingSettings.targets,
            preferences: incomingSettings.preferences ?? {},
          },
          update: {
            activeExamId: incomingSettings.activeExamId,
            activeTierId: incomingSettings.activeTierId,
            enabledTiers: incomingSettings.enabledTiers,
            targets: incomingSettings.targets,
            preferences: incomingSettings.preferences ?? {},
          },
        });
        invalidateSettings(userId);
        appliedSettings = true;
      }

      const plannerResult = await importPlanner(tx, userId, backup.planner);
      const journalResult =
        options.applyJournal && backup.journal
          ? await importJournal(tx, userId, backup.journal)
          : undefined;

      return {
        mode: options.mode,
        imported: plan.accepted.length,
        skipped: plan.skippedDuplicates,
        conflicts: plan.conflicts,
        deleted,
        settings: { applied: appliedSettings },
        planner: plannerResult,
        journal: journalResult,
      } satisfies ImportResult;
    },
    {
      isolationLevel: "Serializable",
      maxWait: 10_000,
      timeout: 55_000,
    },
  );
}

/** Planner import. Always MERGE — replacing study progress is destructive in
 * a way replacing mock attempts is not (progress is derived from work the
 * user actually did, and there is no "safety copy" of it). Merge semantics:
 *
 *  - plan task progress: a completed flag never regresses to false; score/
 *    percentile/notes fill only when the account has none, so a re-import of
 *    an older file cannot erase newer work.
 *  - day progress: checklist/revision ids union; notes fill only if absent.
 *  - personal tasks: matched on (title, dueDate); existing rows keep their
 *    status, so a re-import never reopens or re-completes a task.
 *  - groups: created by NAME when missing, so restoring into another account
 *    re-creates the same grouping.
 *  - user plans: matched on (title, startDate); rows matched on (date, title).
 *    A row's completed flag never regresses, notes/link fill only when absent,
 *    and a plan's date range is re-derived after any append. Nothing is
 *    deleted — a restore into a second account merges schedules side by side.
 */
async function importPlanner(
  tx: Prisma.TransactionClient,
  userId: string,
  planner: ParsedBackup["planner"],
) {
  const result = {
    planTasks: 0,
    planDays: 0,
    personalTasks: 0,
    todoGroups: 0,
    plans: 0,
    planItems: 0,
  };
  if (
    !planner.planTasks.length &&
    !planner.planDays.length &&
    !planner.personalTasks.length &&
    !planner.plans.length
  )
    return result;

  const [existingTasks, existingDays, existingGroups, existingPersonal] = await Promise.all([
    tx.planTaskProgress.findMany({ where: { userId } }),
    tx.planDayProgress.findMany({ where: { userId } }),
    tx.todoGroup.findMany({
      where: { userId },
      select: { id: true, name: true, deletedAt: true },
    }),
    tx.personalTask.findMany({
      where: { userId },
      select: { id: true, title: true, dueDate: true },
    }),
  ]);

  const taskByKey = new Map(existingTasks.map((row) => [row.taskKey, row]));
  for (const incoming of planner.planTasks) {
    const current = taskByKey.get(incoming.taskKey);
    if (!current) {
      await tx.planTaskProgress.create({
        data: {
          userId,
          taskKey: incoming.taskKey,
          completed: incoming.completed,
          score: incoming.score,
          percentile: incoming.percentile,
          wrong: incoming.wrong,
          unattempted: incoming.unattempted,
          rev1: incoming.rev1,
          rev2: incoming.rev2,
          rev3: incoming.rev3,
          notes: incoming.notes,
        },
      });
      result.planTasks += 1;
      continue;
    }
    const merged = {
      completed: current.completed || incoming.completed,
      rev1: current.rev1 || incoming.rev1,
      rev2: current.rev2 || incoming.rev2,
      rev3: current.rev3 || incoming.rev3,
      score: current.score ?? incoming.score,
      percentile: current.percentile ?? incoming.percentile,
      wrong: current.wrong ?? incoming.wrong,
      unattempted: current.unattempted ?? incoming.unattempted,
      notes: current.notes ?? incoming.notes,
    };
    if (
      merged.completed !== current.completed ||
      merged.rev1 !== current.rev1 ||
      merged.rev2 !== current.rev2 ||
      merged.rev3 !== current.rev3 ||
      merged.score !== current.score ||
      merged.percentile !== current.percentile ||
      merged.wrong !== current.wrong ||
      merged.unattempted !== current.unattempted ||
      merged.notes !== current.notes
    ) {
      await tx.planTaskProgress.update({
        where: { id: current.id },
        data: merged,
      });
      result.planTasks += 1;
    }
  }

  const dayByNumber = new Map(existingDays.map((row) => [row.day, row]));
  for (const incoming of planner.planDays) {
    const current = dayByNumber.get(incoming.day);
    if (!current) {
      await tx.planDayProgress.create({
        data: {
          userId,
          day: incoming.day,
          checklistDone: incoming.checklistDone,
          revisionDone: incoming.revisionDone,
          dayNotes: incoming.dayNotes,
        },
      });
      result.planDays += 1;
      continue;
    }
    const checklistDone = [
      ...new Set([...current.checklistDone, ...incoming.checklistDone]),
    ].sort();
    const revisionDone = [...new Set([...current.revisionDone, ...incoming.revisionDone])].sort();
    const dayNotes = current.dayNotes ?? incoming.dayNotes;
    if (
      checklistDone.join(",") !== current.checklistDone.join(",") ||
      revisionDone.join(",") !== current.revisionDone.join(",") ||
      dayNotes !== current.dayNotes
    ) {
      await tx.planDayProgress.update({
        where: { id: current.id },
        data: { checklistDone, revisionDone, dayNotes },
      });
      result.planDays += 1;
    }
  }

  // Groups restore by name so a file from another account keeps its grouping.
  // A name held by a TRASHED group is reused, not duplicated: the unique
  // (userId, name) constraint includes trashed rows, and leaving the group
  // trashed would silently capture the imported tasks in an invisible group.
  const groupIdByName = new Map(existingGroups.map((g) => [g.name, g.id]));
  const wantedGroups = new Set(
    planner.personalTasks.map((task) => task.groupName).filter((name): name is string => !!name),
  );
  for (const name of wantedGroups) {
    const existing = groupIdByName.get(name);
    if (existing) {
      const row = existingGroups.find((g) => g.id === existing);
      if (row?.deletedAt) {
        await tx.todoGroup.update({
          where: { id: existing },
          data: { deletedAt: null },
        });
      }
      continue;
    }
    const created = await tx.todoGroup.create({
      data: { userId, name },
      select: { id: true },
    });
    groupIdByName.set(name, created.id);
    result.todoGroups += 1;
  }

  // Personal tasks are matched on (title, dueDate) — the same identity the
  // user perceives. An existing row is left alone so a re-import cannot
  // reopen a completed task or resurrect one the user has since trashed.
  const personalKey = (title: string, dueDate: string | null) => `${title}\u0000${dueDate ?? ""}`;
  const existingPersonalKeys = new Set(
    existingPersonal.map((row) => personalKey(row.title, row.dueDate)),
  );
  for (const incoming of planner.personalTasks) {
    if (existingPersonalKeys.has(personalKey(incoming.title, incoming.dueDate))) continue;
    await tx.personalTask.create({
      data: {
        userId,
        title: incoming.title,
        notes: incoming.notes,
        dueDate: incoming.dueDate,
        url: incoming.url,
        resourceLabel: incoming.resourceLabel || null,
        category: incoming.category,
        priority: incoming.priority,
        status: incoming.status,
        groupId: incoming.groupName ? (groupIdByName.get(incoming.groupName) ?? null) : null,
        subtasks: incoming.subtasks,
        // A deletion timestamp from an older backup is clamped so the import
        // cannot create a row that is already past its retention window.
        deletedAt: clampImportedDeletedAt(incoming.deletedAt),
        version: 1,
      },
    });
    existingPersonalKeys.add(personalKey(incoming.title, incoming.dueDate));
    result.personalTasks += 1;
  }

  /* ---------------- user plans ---------------- */
  if (planner.plans.length) {
    const existingPlans = await tx.studyPlan.findMany({
      where: { userId, deletedAt: null },
      select: {
        id: true,
        title: true,
        startDate: true,
        items: {
          select: { id: true, date: true, title: true, completed: true, notes: true, url: true },
        },
      },
    });
    const planKey = (title: string, startDate: string) => `${title}\u0000${startDate}`;
    const itemKey = (date: string, title: string) => `${date}\u0000${title}`;
    const byKey = new Map(existingPlans.map((plan) => [planKey(plan.title, plan.startDate), plan]));

    for (const incoming of planner.plans) {
      const current = byKey.get(planKey(incoming.title, incoming.startDate));
      if (!current) {
        // A restore into a second account legitimately owns more plans than
        // the UI's create cap allows; the cap is a guard on new plans, not an
        // integrity rule, so an import is never silently truncated.
        const created = await tx.studyPlan.create({
          data: {
            userId,
            title: incoming.title,
            notes: incoming.notes,
            source: incoming.source === "import" ? "import" : "manual",
            sourceLabel: incoming.sourceLabel,
            startDate: incoming.startDate,
            endDate: incoming.endDate,
            items: {
              create: incoming.items.map((item, index) => ({
                userId,
                date: item.date,
                startMinute: item.startMinute,
                durationMinutes: item.durationMinutes,
                title: item.title,
                kind: item.kind,
                subject: item.subject,
                url: item.url,
                notes: item.notes,
                completed: item.completed,
                position: index,
              })),
            },
          },
          select: { id: true },
        });
        byKey.set(planKey(incoming.title, incoming.startDate), {
          id: created.id,
          title: incoming.title,
          startDate: incoming.startDate,
          items: [],
        });
        result.plans += 1;
        result.planItems += incoming.items.length;
        continue;
      }

      const rowsByKey = new Map(
        current.items.map((item) => [itemKey(item.date, item.title), item]),
      );
      let appended = 0;
      let top = current.items.length;
      for (const item of incoming.items) {
        const row = rowsByKey.get(itemKey(item.date, item.title));
        if (!row) {
          await tx.planItem.create({
            data: {
              userId,
              planId: current.id,
              date: item.date,
              startMinute: item.startMinute,
              durationMinutes: item.durationMinutes,
              title: item.title,
              kind: item.kind,
              subject: item.subject,
              url: item.url,
              notes: item.notes,
              completed: item.completed,
              position: top,
            },
          });
          top += 1;
          appended += 1;
          continue;
        }
        // A completed flag never regresses; absent details only ever fill in.
        const merged = {
          completed: row.completed || item.completed,
          notes: row.notes ?? item.notes,
          url: row.url ?? item.url,
        };
        if (
          merged.completed !== row.completed ||
          merged.notes !== row.notes ||
          merged.url !== row.url
        )
          await tx.planItem.update({ where: { id: row.id }, data: merged });
      }
      if (appended) {
        result.planItems += appended;
        // Appending can widen the schedule; the range is derived, never stored
        // from the file, so recompute it from what the plan now holds.
        const bounds = await tx.planItem.aggregate({
          where: { planId: current.id },
          _min: { date: true },
          _max: { date: true },
        });
        if (bounds._min.date && bounds._max.date)
          await tx.studyPlan.update({
            where: { id: current.id },
            data: { startDate: bounds._min.date, endDate: bounds._max.date },
          });
      }
      result.plans += 1;
    }
  }

  return result;
}
