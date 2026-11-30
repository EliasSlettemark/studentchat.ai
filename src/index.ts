import { Mastra } from "@mastra/core";
import { LibSQLStore } from "@mastra/libsql";
import { imessageAgent } from "./agents/imessage-agent.ts";

export const mastra = new Mastra({
  agents: { imessageAgent },
  storage: new LibSQLStore({
    id: "mastra-storage",
    url: "file:./mastra.db",
  }),
});

await mastra.startWorkers();