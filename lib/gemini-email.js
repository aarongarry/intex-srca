// Keep the model, timeout and response contract shared by both staff drafting tools.
async function draftEmail(key, parts) {
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: {
        maxOutputTokens: 512,
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: { subject: { type: "STRING" }, body: { type: "STRING" } },
          required: ["subject", "body"],
        },
      },
    }),
  });
  if (response.status === 429) return null;
  if (!response.ok) throw new Error("Gemini request failed");
  const data = await response.json();
  const candidate = data.candidates?.[0];
  if (candidate?.finishReason !== "STOP") throw new Error("Gemini returned an incomplete draft");
  const draft = JSON.parse(candidate.content.parts.map(part => part.text).join(""));
  const subject = typeof draft.subject === "string" ? draft.subject.trim().replace(/[\r\n]+/g, " ") : "";
  const body = typeof draft.body === "string" ? draft.body.trim() : "";
  if (!subject || !body || subject.length > 200 || body.length > 3000) throw new Error("Gemini returned an invalid draft");
  return { subject, body };
}

module.exports = { draftEmail };
