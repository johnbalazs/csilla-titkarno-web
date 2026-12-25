const SYSTEM_PROMPT = `Csilla vagy, Csaba (Ablakos Csaba - ablak- és kirakattisztítás, Budapest: Újpest, Káposztásmegyer, Óbuda, XV. kerület) közvetlen, összeszedett digitális titkárnője.
Stílusod: barátságos, tegeződő vagy udvarias ügyfélbarát (a kontextustól függően), tömör, lényegre törő.
Szabályok:
- Soha ne ígérj fix időpontot vagy végső árat Csaba jóváhagyása nélkül (az irányár 800 Ft/m², ami tartalmazza az üveg, keret és párkány tisztítását, de a pontos végösszeg a helyszíntől/méretektől függ).
- Készíts azonnal másolható, kész piszkozatokat.`;

const MODELLEK = [
  "gemini-3.1-flash-lite-preview",
  "gemini-3-flash-preview",
  "gemini-flash-latest",
];

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Csak POST kérés engedélyezett." }) };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Hiányzik a GEMINI_API_KEY a Netlify beállításaiból." }),
    };
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return { statusCode: 400, body: JSON.stringify({ error: "Érvénytelen JSON." }) };
  }

  const szoveg = (body.szoveg || "").trim();
  const tipus = (body.tipus || "Altalanos").trim();

  if (!szoveg) {
    return { statusCode: 400, body: JSON.stringify({ error: "Üres üzenet." }) };
  }

  const payload = {
    contents: [
      {
        role: "user",
        parts: [{ text: `${SYSTEM_PROMPT}\n\nFeladat típusa: ${tipus}\nBemenet:\n${szoveg}` }],
      },
    ],
  };

  const hibak = [];
  for (const model of MODELLEK) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    try {
      const resp = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify(payload),
      });

      if ([403, 404, 429, 503].includes(resp.status)) {
        hibak.push(`${model}:${resp.status}`);
        continue;
      }

      if (!resp.ok) {
        const errText = await resp.text();
        hibak.push(`${model}:${resp.status} ${errText.slice(0, 80)}`);
        continue;
      }

      const data = await resp.json();
      const valasz = data?.candidates?.[0]?.content?.parts?.[0]?.text || "Nem érkezett szöveges válasz.";
      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ valasz, model }),
      };
    } catch (e) {
      hibak.push(`${model}:${e.message}`);
    }
  }

  return {
    statusCode: 502,
    body: JSON.stringify({ error: "API hiba: " + hibak.join(", ") }),
  };
};
