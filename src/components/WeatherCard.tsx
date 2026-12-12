import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Droplets,
  MapPin,
  Snowflake,
  Sun,
  Wind,
} from 'lucide-react';
import type { TempUnit, WeatherSnapshot } from '../types';
import { describeWeatherCode } from '../services/apis';
import { formatUpdatedTime } from '../utils/dates';

interface WeatherCardProps {
  weather: WeatherSnapshot | null;
  locationName: string;
  unit: TempUnit;
  loading: boolean;
  error: string | null;
  compact?: boolean;
  onOpenLocationSettings: () => void;
}

function WeatherGlyph({ code, size = 34 }: { code: number; size?: number }) {
  const { icon } = describeWeatherCode(code);
  switch (icon) {
    case 'sun':
      return <Sun size={size} className="weather-glyph weather-glyph--sun" aria-hidden="true" />;
    case 'partly-cloudy':
      return <CloudSun size={size} className="weather-glyph weather-glyph--sun" aria-hidden="true" />;
    case 'cloud':
      return <Cloud size={size} className="weather-glyph weather-glyph--cloud" aria-hidden="true" />;
    case 'fog':
      return <CloudFog size={size} className="weather-glyph weather-glyph--cloud" aria-hidden="true" />;
    case 'rain':
      return <CloudRain size={size} className="weather-glyph weather-glyph--rain" aria-hidden="true" />;
    case 'snow':
      return <Snowflake size={size} className="weather-glyph weather-glyph--rain" aria-hidden="true" />;
    case 'storm':
      return <CloudLightning size={size} className="weather-glyph weather-glyph--storm" aria-hidden="true" />;
  }
}

export function WeatherCard({
  weather,
  locationName,
  unit,
  loading,
  error,
  compact = false,
  onOpenLocationSettings,
}: WeatherCardProps) {
  const info = weather ? describeWeatherCode(weather.weatherCode) : null;

  return (
    <section className={`glass-card weather-card ${compact ? 'is-compact' : ''}`} aria-label="Local weather forecast">
      <div className="card-header">
        <button
          type="button"
          className="location-pill"
          onClick={onOpenLocationSettings}
          title="Change location"
        >
          <MapPin size={14} aria-hidden="true" />
          <span>{weather?.locationName || locationName}</span>
        </button>
        <span className="card-meta">
          {loading
            ? 'Updating…'
            : error && weather
              ? `Cached · ${formatUpdatedTime(weather.fetchedAt)}`
              : weather
                ? `Updated ${formatUpdatedTime(weather.fetchedAt)}`
                : 'Open-Meteo'}
        </span>
      </div>

      {weather ? (
        <>
          <div className="weather-main">
            <div className="weather-temp-group">
              <WeatherGlyph code={weather.weatherCode} size={compact ? 32 : 40} />
              <div>
                <div className={`weather-temp ${compact ? 'weather-temp--compact' : ''}`}>
                  {weather.temperature}°<span className="weather-unit">{unit}</span>
                </div>
                <div className="weather-condition">{info?.label}</div>
              </div>
            </div>

            <div className="weather-stats">
              <div className="weather-hl">
                <span>H:{weather.high}°</span>
                <span>L:{weather.low}°</span>
              </div>
              <div className="weather-substats">
                <span title="Chance of rain">
                  <Droplets size={13} aria-hidden="true" />
                  {weather.precipProbability}%
                </span>
                <span title="Wind speed">
                  <Wind size={13} aria-hidden="true" />
                  {weather.windSpeed} km/h
                </span>
              </div>
              {!compact && (
                <div className="weather-feels">Feels like {weather.apparentTemperature}°</div>
              )}
            </div>
          </div>

          {!compact && weather.hourly.length > 0 && (
            <div className="weather-hourly" role="list" aria-label="Upcoming hourly forecast">
              {weather.hourly.map((pt) => (
                <div key={pt.timeLabel} className="hourly-slot" role="listitem">
                  <span className="hourly-time">{pt.timeLabel}</span>
                  <WeatherGlyph code={pt.weatherCode} size={18} />
                  <span className="hourly-temp">{pt.temp}°</span>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="weather-empty">
          {loading ? 'Fetching local forecast…' : error || 'Tap location to choose your city.'}
        </div>
      )}
    </section>
  );
}
