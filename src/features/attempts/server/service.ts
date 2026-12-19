import type { Attempt, AttemptInput, PatternShape } from "@/features/attempts/domain";
import { attemptSchemaFor } from "@/features/attempts/domain";
import { attemptClaim, attemptIdSchema } from "../contracts";

/**
 * The persistence decisions an attempt command needs.
 *
 * Each method receives the verified owner. Implementations must apply that
 * owner in the same write as the record condition so a read-then-write race
 * cannot cross account boundaries. Replacement and deletion are single store
 * operations and therefore atomic without exposing transactions to callers.
 */
export type AttemptWriteStore = {
  create(ownerId: string, input: AttemptInput, pattern: PatternShape): Promise<Attempt>;
  replace(
    ownerId: string,
    attemptId: string,
    input: AttemptInput,
    pattern: PatternShape,
  ): Promise<Attempt>;
  softDelete(ownerId: string, attemptId: string): Promise<{ id: string }>;
};

export type AttemptPatternResolver = (
  ownerId: string,
  claim: { examId?: string; tierId?: string },
) => Promise<PatternShape>;

/**
 * Application commands shared by HTTP and MCP transports.
 *
 * The transport supplies a body but never an owner. This layer resolves the
 * owner's current exam pattern, validates the complete attempt against it,
 * and only then invokes persistence. Moving this sequence here prevents one
 * transport from accepting a marking or subject layout another rejects.
 */
export function createAttemptCommands(deps: {
  store: AttemptWriteStore;
  resolvePattern: AttemptPatternResolver;
}) {
  async function validate(ownerId: string, body: unknown) {
    const pattern = await deps.resolvePattern(ownerId, attemptClaim(body));
    return { pattern, input: attemptSchemaFor(pattern).parse(body) };
  }

  return {
    async create(ownerId: string, body: unknown) {
      const { input, pattern } = await validate(ownerId, body);
      return deps.store.create(ownerId, input, pattern);
    },

    async replace(ownerId: string, rawAttemptId: string, body: unknown) {
      const attemptId = attemptIdSchema.parse(rawAttemptId);
      const { input, pattern } = await validate(ownerId, body);
      return deps.store.replace(ownerId, attemptId, input, pattern);
    },

    async remove(ownerId: string, rawAttemptId: string) {
      const attemptId = attemptIdSchema.parse(rawAttemptId);
      return deps.store.softDelete(ownerId, attemptId);
    },
  };
}
