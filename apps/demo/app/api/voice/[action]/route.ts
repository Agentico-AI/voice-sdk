import { voiceRoutes, type ToolExecutor } from "@agentico-ai/voice-sdk/next";

// Speech and planning go through your AI Gateway (AI_GATEWAY_API_KEY). With no key, /status
// says so and the browser's free speech is used instead.

const tools: ToolExecutor = {
  listTools: () => [
    { name: "whats_due", description: "List what's due for this founder this week", readOnly: true },
    { name: "create_venture", description: "Create a new venture", inputSchema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] } },
  ],
  async callTool(name, args) {
    if (name === "whats_due") return { say: "Two things: finish the name check and upload brand files." };
    if (name === "create_venture") return { say: `Created ${String(args.name ?? "the venture")}. Not really, it's a demo.` };
    return { say: "Done." };
  },
};

export const { GET, POST } = voiceRoutes({ tools, onError: (code) => console.error(code) });
