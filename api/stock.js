export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  if (req.method === "OPTIONS") return res.status(200).end();

  const { symbol } = req.query;
  if (!symbol) return res.status(400).json({ error: "symbol is required" });

  try {
    // Use v8 with proper headers to get latest data
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=1mo&includePrePost=false`;
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Accept": "application/json",
        "Cache-Control": "no-cache"
      }
    });

    if (!response.ok) throw new Error(`Yahoo returned ${response.status}`);

    const json = await response.json();
    const result = json?.chart?.result?.[0];
    if (!result) throw new Error(`Symbol ${symbol} not found`);

    const meta   = result.meta;
    const closes = (result.indicators?.quote?.[0]?.close || []).filter(v => v != null);

    // Use the most recent real-time price
    const cur  = meta.regularMarketPrice ?? meta.chartPreviousClose;
    const prev = meta.chartPreviousClose ?? cur;
    const change    = +(cur - prev).toFixed(2);
    const changePct = +((change / prev) * 100).toFixed(2);

    // RSI(14)
    const gains = [], losses = [];
    for (let i = 1; i < closes.length; i++) {
      const d = closes[i] - closes[i - 1];
      gains.push(d > 0 ? d : 0);
      losses.push(d < 0 ? -d : 0);
    }
    const n  = Math.min(14, gains.length || 1);
    const ag = gains.slice(-n).reduce((a, b) => a + b, 0) / n;
    const al = losses.slice(-n).reduce((a, b) => a + b, 0) / n;
    const rsi = al === 0 ? 100 : +((100 - 100 / (1 + ag / al)).toFixed(1));

    const ma = (arr, len) =>
      arr.length >= len
        ? +(arr.slice(-len).reduce((a, b) => a + b, 0) / len).toFixed(2)
        : null;

    res.status(200).json({
      symbol:    symbol.replace(".SR", ""),
      name:      meta.longName || meta.shortName || symbol,
      market:    meta.fullExchangeName || meta.exchangeName || "Unknown",
      price:     cur.toFixed(2),
      change:    change.toFixed(2),
      changePct: changePct.toFixed(2),
      high52:    meta.fiftyTwoWeekHigh?.toFixed(2)  || "—",
      low52:     meta.fiftyTwoWeekLow?.toFixed(2)   || "—",
      volume:    (meta.regularMarketVolume || 0).toLocaleString(),
      rsi,
      ma20:      ma(closes, 20),
      ma50:      ma(closes, 50),
      history:   closes.slice(-30).map(v => +v.toFixed(2))
    });

  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
