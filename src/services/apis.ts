import type { FxSnapshot, HeadlineItem, TempUnit, WeatherLocation, WeatherSnapshot } from '../types';

export interface WeatherCodeInfo {
  label: string;
  icon: 'sun' | 'partly-cloudy' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm';
}

export function describeWeatherCode(code: number): WeatherCodeInfo {
  if (code === 0) return { label: 'Clear Sky', icon: 'sun' };
  if (code === 1 || code === 2) return { label: 'Partly Cloudy', icon: 'partly-cloudy' };
  if (code === 3) return { label: 'Overcast', icon: 'cloud' };
  if (code === 45 || code === 48) return { label: 'Foggy', icon: 'fog' };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return { label: 'Rain', icon: 'rain' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: 'Snow', icon: 'snow' };
  if (code >= 95) return { label: 'Thunderstorm', icon: 'storm' };
  return { label: 'Fair', icon: 'partly-cloudy' };
}

export async function fetchWeather(
  location: WeatherLocation,
  unit: TempUnit
): Promise<WeatherSnapshot> {
  const tempUnitParam = unit === 'F' ? 'fahrenheit' : 'celsius';
  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${encodeURIComponent(location.latitude)}` +
    `&longitude=${encodeURIComponent(location.longitude)}` +
    `&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m` +
    `&hourly=temperature_2m,weather_code,precipitation_probability` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
    `&temperature_unit=${tempUnitParam}` +
    `&wind_speed_unit=kmh` +
    `&forecast_days=2` +
    `&timezone=auto`;

  const res = await fetch(url);
  if (!res.ok) throw new Error('Weather request failed');
  const data = await res.json();

  const currentHourIso: string = data.current?.time ?? '';
  const hourlyTimes: string[] = data.hourly?.time ?? [];
  const hourlyTemps: number[] = data.hourly?.temperature_2m ?? [];
  const hourlyCodes: number[] = data.hourly?.weather_code ?? [];

  let startIdx = hourlyTimes.findIndex((t) => t >= currentHourIso);
  if (startIdx < 0) startIdx = 0;

  const hourly = [];
  for (let step = 0; step < 5; step++) {
    const idx = startIdx + step * 3;
    if (idx < hourlyTimes.length) {
      const dt = new Date(hourlyTimes[idx]);
      const label =
        step === 0
          ? 'Now'
          : dt.toLocaleTimeString(undefined, { hour: 'numeric' });
      hourly.push({
        timeLabel: label,
        temp: Math.round(hourlyTemps[idx] ?? 0),
        weatherCode: hourlyCodes[idx] ?? 0,
      });
    }
  }

  return {
    locationName: location.name,
    temperature: Math.round(data.current?.temperature_2m ?? 0),
    apparentTemperature: Math.round(data.current?.apparent_temperature ?? 0),
    weatherCode: data.current?.weather_code ?? 0,
    windSpeed: Math.round(data.current?.wind_speed_10m ?? 0),
    high: Math.round(data.daily?.temperature_2m_max?.[0] ?? 0),
    low: Math.round(data.daily?.temperature_2m_min?.[0] ?? 0),
    precipProbability: Math.round(data.daily?.precipitation_probability_max?.[0] ?? 0),
    hourly,
    fetchedAt: new Date().toISOString(),
  };
}

export async function searchCities(query: string): Promise<WeatherLocation[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=5&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('City search failed');
  const data = await res.json();
  if (!Array.isArray(data.results)) return [];
  return data.results.map(
    (item: { name: string; admin1?: string; country?: string; latitude: number; longitude: number }) => ({
      name: item.name,
      admin: item.admin1,
      country: item.country,
      latitude: item.latitude,
      longitude: item.longitude,
    })
  );
}

export async function fetchHeadlines(rssUrl: string): Promise<HeadlineItem[]> {
  const cleaned = rssUrl.trim();
  if (cleaned) {
    const res = await fetch(
      `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(cleaned)}`
    );
    if (!res.ok) throw new Error('RSS fetch failed');
    const data = await res.json();
    if (data.status === 'ok' && Array.isArray(data.items)) {
      const feedTitle: string = data.feed?.title || 'RSS Feed';
      return data.items.slice(0, 6).map(
        (item: { guid?: string; link?: string; title?: string; pubDate?: string }, idx: number) => ({
          id: item.guid || item.link || `rss-${idx}`,
          title: item.title || 'Untitled',
          url: item.link || '#',
          source: feedTitle,
          publishedAt: item.pubDate,
        })
      );
    }
  }

  // Default: Hacker News front page via fast Algolia HN API (CORS-enabled, zero key)
  const res = await fetch('https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=6');
  if (!res.ok) throw new Error('Headlines fetch failed');
  const data = await res.json();
  return (data.hits ?? []).map(
    (hit: { objectID: string; title: string; url?: string; points?: number; created_at?: string }) => {
      const url = hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`;
      let host = 'news.ycombinator.com';
      try {
        host = new URL(url).hostname.replace(/^www\./, '');
      } catch {
        // fallback
      }
      return {
        id: hit.objectID,
        title: hit.title,
        url,
        source: host,
        points: hit.points,
        publishedAt: hit.created_at,
      };
    }
  );
}

export async function fetchFxRates(base: string, targets: string[]): Promise<FxSnapshot> {
  const safeBase = (base || 'USD').toUpperCase();
  const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(safeBase)}`);
  if (!res.ok) throw new Error('FX fetch failed');
  const data = await res.json();
  const allRates: Record<string, number> = data.rates ?? {};
  const rates: Record<string, number> = {};
  for (const code of targets) {
    const upper = code.toUpperCase();
    if (typeof allRates[upper] === 'number') {
      rates[upper] = allRates[upper];
    }
  }
  return {
    base: safeBase,
    rates,
    fetchedAt: new Date().toISOString(),
  };
}
