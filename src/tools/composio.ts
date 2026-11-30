import { Composio } from "@composio/core";
import { MastraProvider } from "@composio/mastra";

const composio = new Composio({ provider: new MastraProvider() });

const session = await composio.create("owner");

export const composioTools = await session.tools();