import { getOverview, getPerformance } from "@/features/mcp/tools/analytics";
import { getAttemptTool, listAttempts, logMockAttempt } from "@/features/mcp/tools/attempts";
import { getCalendar } from "@/features/mcp/tools/calendar";
import { getFileLink, listFiles } from "@/features/mcp/tools/files";
import {
  getPlanDay,
  getPlanProgress,
  setPlanRevision,
  setPlanTask,
} from "@/features/mcp/tools/plan";
import { appendScheduleItems, getSchedule, listSchedules } from "@/features/mcp/tools/schedules";
import { getTargets, listExams, setTargets } from "@/features/mcp/tools/settings";
import { createTask, listTasks, updateTask } from "@/features/mcp/tools/tasks";

/**
 * The tool catalogue, in the order a client sees it: orientation first, then
 * records, then the plan and the calendar, then the schedular tools, then
 * configuration, then files, then the writes.
 *
 * Splitting reads from writes in the listing is deliberate — it makes the
 * surface legible in `tools/list` and matches the two token scopes.
 */
export const MCP_READ_TOOLS = [
  getOverview,
  getPerformance,
  listAttempts,
  getAttemptTool,
  getPlanDay,
  getPlanProgress,
  getCalendar,
  listTasks,
  listSchedules,
  getSchedule,
  getTargets,
  listExams,
  listFiles,
  getFileLink,
] as const;

export const MCP_WRITE_TOOLS = [
  logMockAttempt,
  createTask,
  updateTask,
  setPlanTask,
  setPlanRevision,
  appendScheduleItems,
  setTargets,
] as const;

export const MCP_TOOL_DEFINITIONS = [...MCP_READ_TOOLS, ...MCP_WRITE_TOOLS];
