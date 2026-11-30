import { MCPClient } from "@mastra/mcp";

export const mcpClient = new MCPClient({
  id: "entur-mcp-client",
  servers: {
    entur: {
      url: new URL("https://api.entur.io/journey-planner-mcp/v1/mcp"),
      requestInit: { headers: { "ET-Client-Name": "StudentChat" } },
    },
    metno: {
      url: new URL("https://webapi.met.no/mcp-server"),
      requestInit: {
        headers: { "User-Agent": "StudentChat/0.0.1 my-mastra-app" },
      },
    },
  },
});