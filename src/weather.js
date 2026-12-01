/* Pronóstico de Valencia desde Open-Meteo (gratuito, sin clave). Incluye los 2 días anteriores para saber si ha llovido. */
export async function fetchWeather(lat = 39.47, lon = -0.38) {
  const daily = "temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_gusts_10m_max,et0_fao_evapotranspiration";
  const url = "https://api.open-meteo.com/v1/forecast?latitude=" + lat + "&longitude=" + lon + "&timezone=Europe%2FMadrid&past_days=2&forecast_days=8&daily=" + daily;
  const r = await fetch(url);
  if (!r.ok) throw new Error("Open-Meteo respondió " + r.status);
  const j = await r.json(), d = j.daily;
  if (!d || !d.time) throw new Error("Respuesta sin datos");
  const days = d.time.map((date, i) => {
    const mm = d.precipitation_sum[i], pr = d.precipitation_probability_max[i];
    return {
      date, high: d.temperature_2m_max[i], low: d.temperature_2m_min[i], mm: mm == null ? 0 : mm,
      rain: pr == null ? (mm >= 1 ? 100 : 0) : pr, gust: d.wind_gusts_10m_max[i], et0: d.et0_fao_evapotranspiration[i]
    };
  }).filter(w => w.high != null && w.low != null);
  return { fetchedAt: Date.now(), updated: d.time[Math.min(2, d.time.length - 1)], days };
}
