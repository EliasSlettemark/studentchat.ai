import { Agent } from "@mastra/core/agent";
import { Memory } from "@mastra/memory";
import { createiMessageAdapter } from "@photon-ai/chat-adapter-imessage";
import { mcpClient } from "../mcp/client.ts";
import { composioTools } from "../tools/composio.ts";
import { grepTools } from "../tools/grep.ts";
import { schedules } from "../tools/schedules.ts";

export const imessageAgent = new Agent({
  id: "imessage-agent",
  name: "iMessage Agent",
  instructions: "",
  model: "openai/gpt-4.1",
  memory: new Memory({
    options: {
      observationalMemory: {
        model: "openai/gpt-4.1",
        temporalMarkers: true,
        activateAfterIdle: "auto",
      },
    },
  }),
  tools: {
    ...(await mcpClient.listTools()),
    ...composioTools,
    ...grepTools,
    schedules: schedules,
  },
  channels: {
    adapters: {
      imessage: {
        adapter: createiMessageAdapter(),
        toolDisplay: "text",
      },
    },
    threadContext: { maxMessages: 0 },
  },
});