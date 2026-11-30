export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Only POST requests are allowed."
    });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "Gemini API key is not configured."
      });
    }

    const complaints = req.body?.complaints;

    if (!Array.isArray(complaints) || complaints.length === 0) {
      return res.status(400).json({
        error: "Please provide complaint records."
      });
    }

    if (complaints.length > 20) {
      return res.status(400).json({
        error: "Please analyze up to 20 complaints at a time."
      });
    }

    const safeComplaints = complaints.map(item => ({
      department: String(item.department || "").slice(0, 80),
      district: String(item.district || "").slice(0, 80),
      location: String(item.location || "").slice(0, 80),
      category: String(item.category || "").slice(0, 80),
      description: String(item.description || "").slice(0, 500),
      status: String(item.status || "").slice(0, 40)
    }));

    const prompt = `
You are GrievanceIQ, a public-service grievance analysis assistant.

Analyze these complaint records. They are synthetic demonstration data.
Do not identify people or invent facts.

Return:
1. Common complaint pattern
2. Possible root causes (clearly label as hypotheses)
3. Recommended preventive actions
4. What an officer should verify in the field
5. Limitations and uncertainty

Never claim a cause is confirmed. Do not recommend punitive action.

Complaint records:
${JSON.stringify(safeComplaints)}
`;

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          contents: [{
            parts: [{ text: prompt }]
          }]
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini API error:", data.error?.message || response.status);

      return res.status(502).json({
        error: "Gemini analysis service returned an error."
      });
    }

    const analysis =
      data.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("\n")
        .trim();

    if (!analysis) {
      return res.status(502).json({
        error: "Gemini returned an empty response."
      });
    }

    return res.status(200).json({ analysis });

  } catch (error) {
    console.error("Analysis error:", error.message);

    return res.status(500).json({
      error: "Unable to complete AI analysis."
    });
  }
}
