// Vercel BotID guards the paid voice calls. Inert unless NEXT_PUBLIC_VOICE_DEMO_BOTID=1
// (and VOICE_DEMO_BOTID=1 on the server, which does the check).
if (process.env.NEXT_PUBLIC_VOICE_DEMO_BOTID === "1") {
  void import("botid/client/core").then(({ initBotId }) =>
    initBotId({
      protect: [
        { path: "/api/voice/transcribe", method: "POST" },
        { path: "/api/voice/plan", method: "POST" },
        { path: "/api/voice/speak", method: "POST" },
      ],
    }),
  );
}
