import { createTool } from "@mastra/core/tools";
import { z } from "zod";
 
export const schedules = createTool({
  id: "create_schedule",
  description: "",
  inputSchema: z.object({
    cron: z.string(),
    timezone: z.string(),
    prompt: z.string(),
  }),
  execute: async ({ cron, timezone, prompt }, context) => {
    const threadId = context.agent?.threadId;
    const resourceId = context.agent?.resourceId;

    if (!context.mastra || !threadId || !resourceId) {
      throw new Error();
    }

    const schedule = await context.mastra.schedules.create({
      agentId: "imessage-agent",
      cron,
      timezone,
      prompt,
      threadId,
      resourceId,
    });
    return { id: schedule.id };
  },
});