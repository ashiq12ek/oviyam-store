export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { imageBase64, mimeType, adminPassword, preferences } = req.body || {};

    const expectedPassword = process.env.ADMIN_PASSWORD || "illikkal164";
    if (!adminPassword || adminPassword !== expectedPassword) {
      return res.status(401).json({ error: "Unauthorized: Invalid admin password." });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: "GEMINI_API_KEY is not configured in Vercel Environment Variables." });
    }

    if (!imageBase64) {
      return res.status(400).json({ error: "No image provided." });
    }

    const userPrefText = preferences && preferences.trim()
      ? `\n\nIMPORTANT USER PREFERENCES / NOTES TO INCLUDE:\n"${preferences.trim()}"\nCarefully reflect these details (fabric, name style, tone, occasion, etc.) in your output.`
      : "";

    const prompt = `You are a luxury women's fashion copywriter for "OVIYAM by A.S Studio" (Kerala, India).
Analyze this product photo carefully.${userPrefText}

Return ONLY a valid JSON object with these exact keys (no markdown fences, no extra text):
{
  "name": "Short, elegant product name (3 to 6 words)",
  "category": "One of exactly: Dresses, Kurta Sets, Tops, Dupattas, Bottoms",
  "description": "Write a clean, luxury e-commerce description formatted with line breaks (\\n). Start with 1 refined opening sentence, then a blank line, then 4 crisp bullet points:\n• Silhouette: ...\n• Fabric & Feel: ...\n• Occasion: ...\n• Styling Tip: ...\nKeep every line short, scannable, and free of clutter.",
  "caption": "A short, stylish Instagram/WhatsApp caption (1 to 2 short lines with line break) and 2 to 3 relevant hashtags."
}`;

    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`;

    const response = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: mimeType || "image/jpeg",
                  data: imageBase64
                }
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.5,
          responseMimeType: "application/json"
        }
      })
    });

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || "Gemini API error"
      });
    }

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (e) {
      const cleaned = rawText.replace(/```json|```/g, "").trim();
      parsed = JSON.parse(cleaned);
    }

    return res.status(200).json({
      name: parsed.name || "",
      category: parsed.category || "Dresses",
      description: parsed.description || "",
      caption: parsed.caption || ""
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
}
