export default async function handler(req, res) {
  // Allow requests from anywhere (CORS)
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  if (req.method === "OPTIONS") return res.status(200).end();

  const { symbol } = req.query;
  if (!symbol) return res.status(400).json({ error: "symbol is required" });

  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=1mo`;
    const response = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" }
    });

    if (!response.ok) throw new Error("Failed to fetch from Yahoo Finance");

    const json = await response.json();
    const result = json?.chart?.result?.[0];
    if (!result) throw new Error(`Symbol ${symbol} not found`);

    const meta = result.meta;
    const closes = (result.indicators?.quote?.[0]?.close || []).filter(v => v != null);

    const cur  = meta.regularMarketPrice;
    const prev = meta.chartPreviousClose || cur;
    const change    = cur - prev;
    const changePct = ((change / prev) * 100).toFixed(2);

    // RSI
    const gains = [], losses = [];
    for (let i = 1; i < closes.length; i++) {
      const d = closes[i] - closes[i - 1];
      gains.push(d > 0 ? d : 0);
      losses.push(d < 0 ? -d : 0);
    }
    const n  = Math.min(14, gains.length || 1);
    const ag = gains.slice(-n).reduce((a, b) => a + b, 0) / n;
    const al = losses.slice(-n).reduce((a, b) => a + b, 0) / n;
    const rsi = al === 0 ? 100 : parseFloat((100 - 100 / (1 + ag / al)).toFixed(1));

    const ma20 = closes.length >= 20
      ? parseFloat((closes.slice(-20).reduce((a, b) => a + b, 0) / 20).toFixed(2))
      : null;
    const ma50 = closes.length >= 50
      ? parseFloat((closes.slice(-50).reduce((a, b) => a + b, 0) / 50).toFixed(2))
      : null;

    res.status(200).json({
      symbol:    symbol.replace(".SR", ""),
      name:      meta.shortName || symbol,
      market:    meta.exchangeName || "Unknown",
      price:     cur.toFixed(2),
      change:    change.toFixed(2),
      changePct,
      high52:    meta.fiftyTwoWeekHigh?.toFixed(2) || "—",
      low52:     meta.fiftyTwoWeekLow?.toFixed(2)  || "—",
      volume:    (meta.regularMarketVolume || 0).toLocaleString(),
      rsi,
      ma20,
      ma50,
      history:   closes.slice(-30).map(v => parseFloat(v.toFixed(2)))
    });

  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
