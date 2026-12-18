import "server-only";
import { loadExamContext, requirePattern } from "@/platform/exam-settings";
import { prismaAttemptStore } from "./server/prisma-store";
import { createAttemptCommands } from "./server/service";

const commands = createAttemptCommands({
  store: prismaAttemptStore,
  async resolvePattern(ownerId, claim) {
    const context = await loadExamContext(ownerId);
    return requirePattern(context, claim.examId, claim.tierId).shape;
  },
});

/**
 * Public server interface for saving and removing owned mock attempts.
 *
 * HTTP and MCP both enter here after authenticating their caller. The raw
 * body is intentional: validation against the owner's resolved pattern is
 * part of this command, rather than an assumption made by a transport.
 */
export const createAttempt = commands.create;
export const replaceAttempt = commands.replace;
export const removeAttempt = commands.remove;
