"use client";

import React, { useEffect, useState } from 'react';
import { Cloud, CloudRain, Sun, CloudLightning, Snowflake, Wind, Droplets } from 'lucide-react';

// Map WMO Weather interpretation codes to Lucide icons and descriptions
// https://open-meteo.com/en/docs
const getWeatherDetails = (code, size = 32) => {
    switch (true) {
        case (code === 0):
            return { icon: <Sun size={size} color="#fbbf24" />, desc: 'Clear' };
        case (code === 1 || code === 2 || code === 3):
            return { icon: <Cloud size={size} color="#9ca3af" />, desc: 'Partly Cloudy' };
        case (code === 45 || code === 48):
            return { icon: <Cloud size={size} color="#6b7280" />, desc: 'Fog' };
        case (code >= 51 && code <= 67): // Drizzle & Rain
            return { icon: <CloudRain size={size} color="#60a5fa" />, desc: 'Rain' };
        case (code >= 71 && code <= 77): // Snow
            return { icon: <Snowflake size={size} color="#e5e7eb" />, desc: 'Snow' };
        case (code >= 80 && code <= 82): // Rain showers
            return { icon: <CloudRain size={size} color="#3b82f6" />, desc: 'Showers' };
        case (code >= 95 && code <= 99): // Thunderstorm
            return { icon: <CloudLightning size={size} color="#f59e0b" />, desc: 'Storm' };
        default:
            return { icon: <Cloud size={size} color="#9ca3af" />, desc: 'Cloudy' };
    }
};

const getWindDirection = (deg) => {
    if (deg === null || deg === undefined || Number.isNaN(deg)) return '';
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(deg / 45) % 8];
};

export default function WeatherWidget({
    lat,
    lng,
    address,
    courseName,
    timezone = 'America/New_York',
    title = 'Tournament Forecast',
    variant = 'card'
}) {
    const [coords, setCoords] = useState(lat && lng ? { lat, lng } : null);
    const [current, setCurrent] = useState(null);
    const [forecast, setForecast] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (lat && lng) {
            setCoords({ lat, lng });
            return;
        }
        const query = (address || courseName || '').trim();
        if (!query) {
            setLoading(false);
            return;
        }

        let cancelled = false;
        const resolveCoords = async () => {
            try {
                // Extract city/state or name fallback for Open-Meteo geocoding
                const geoRes = await fetch(
                    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=en&format=json`
                );
                if (geoRes.ok) {
                    const geoData = await geoRes.json();
                    if (!cancelled && geoData?.results?.[0]) {
                        setCoords({
                            lat: geoData.results[0].latitude,
                            lng: geoData.results[0].longitude
                        });
                        return;
                    }
                }
            } catch {
                // Ignore geocoding error and fall through
            }
            if (!cancelled) {
                setLoading(false);
            }
        };

        resolveCoords();
        return () => {
            cancelled = true;
        };
    }, [lat, lng, address, courseName]);

    useEffect(() => {
        if (!coords?.lat || !coords?.lng) {
            return;
        }

        let cancelled = false;
        const fetchWeather = async () => {
            setLoading(true);
            setError(null);
            try {
                const url =
                    `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lng}` +
                    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m` +
                    `&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max` +
                    `&timezone=auto&temperature_unit=fahrenheit&wind_speed_unit=mph`;

                const res = await fetch(url);
                if (!res.ok) throw new Error('Failed to fetch weather data');

                const data = await res.json();
                if (cancelled) return;

                if (data.current) {
                    setCurrent({
                        temp: Math.round(data.current.temperature_2m),
                        feelsLike: Math.round(data.current.apparent_temperature),
                        humidity: Math.round(data.current.relative_humidity_2m),
                        code: data.current.weather_code,
                        windSpeed: Math.round(data.current.wind_speed_10m),
                        windDir: getWindDirection(data.current.wind_direction_10m)
                    });
                }

                const dailyData = (data.daily?.time || []).map((time, index) => ({
                    date: new Date(time + 'T12:00:00'),
                    maxTemp: Math.round(data.daily.temperature_2m_max[index]),
                    minTemp: Math.round(data.daily.temperature_2m_min[index]),
                    code: data.daily.weathercode[index],
                    precipProb: data.daily.precipitation_probability_max?.[index] ?? null,
                    windMax: data.daily.wind_speed_10m_max?.[index] != null
                        ? Math.round(data.daily.wind_speed_10m_max[index])
                        : null
                })).slice(0, 5);

                setForecast(dailyData);
            } catch (err) {
                console.error("Weather fetch error:", err);
                if (!cancelled) setError(err.message);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        fetchWeather();
        return () => {
            cancelled = true;
        };
    }, [coords?.lat, coords?.lng, timezone]);

    if (!coords?.lat || !coords?.lng) {
        if (!loading) return null;
    }

    const isEmbedded = variant === 'embedded';
    const containerStyle = isEmbedded
        ? {
            marginBottom: '2rem',
            padding: '1.25rem 1.5rem',
            background: 'var(--bg-card)',
            borderRadius: 'var(--radius)',
            borderLeft: '4px solid var(--accent)'
        }
        : {
            padding: '2rem',
            width: '100%',
            maxWidth: '800px',
            margin: '0 auto'
        };

    if (loading) {
        return (
            <div className={isEmbedded ? '' : 'card'} style={{ ...containerStyle, textAlign: 'center', minHeight: '110px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.95rem' }}>Loading course weather...</div>
            </div>
        );
    }

    if (error || !forecast || forecast.length === 0) {
        return null;
    }

    const currentDetails = current ? getWeatherDetails(current.code, 34) : null;
    const todayPrecip = forecast[0]?.precipProb;

    return (
        <div className={isEmbedded ? '' : 'card'} style={containerStyle}>
            <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: isEmbedded ? 'space-between' : 'center',
                gap: '0.75rem',
                marginBottom: '1rem'
            }}>
                <h3 style={{
                    color: 'var(--accent)',
                    margin: 0,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    fontSize: isEmbedded ? '1.1rem' : '1.35rem'
                }}>
                    <Cloud size={isEmbedded ? 20 : 26} /> {title}
                </h3>

                {current && currentDetails && (
                    <div style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: '0.9rem',
                        fontSize: '0.88rem',
                        color: 'var(--text-muted)'
                    }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-main)', fontWeight: 700, fontSize: '1.05rem' }}>
                            {getWeatherDetails(current.code, 20).icon}
                            {current.temp}°F
                            <span style={{ fontWeight: 500, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                                {currentDetails.desc}
                            </span>
                        </span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                            <Wind size={14} style={{ color: 'var(--accent)' }} />
                            {current.windSpeed} mph {current.windDir}
                        </span>
                        {todayPrecip != null && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                <Droplets size={14} style={{ color: '#60a5fa' }} />
                                {todayPrecip}% rain
                            </span>
                        )}
                        <span>Humidity {current.humidity}%</span>
                    </div>
                )}
            </div>

            <div style={{
                display: 'flex',
                gap: '0.75rem',
                overflowX: 'auto',
                paddingBottom: '0.35rem',
                justifyContent: forecast.length < 5 ? 'center' : 'space-between',
                scrollbarWidth: 'thin',
                WebkitOverflowScrolling: 'touch'
            }}>
                {forecast.map((day, i) => {
                    const details = getWeatherDetails(day.code, 28);
                    const isToday = i === 0;

                    return (
                        <div
                            key={i}
                            style={{
                                flex: '1 0 92px',
                                minWidth: '92px',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                background: isToday ? 'rgba(212,175,55,0.1)' : 'rgba(255,255,255,0.03)',
                                border: isToday ? '1px solid rgba(212,175,55,0.3)' : '1px solid rgba(255,255,255,0.06)',
                                padding: '0.85rem 0.65rem',
                                borderRadius: '12px',
                                transition: 'transform 0.2s ease',
                                cursor: 'default'
                            }}
                            className="weather-day"
                        >
                            <span style={{
                                fontWeight: 'bold',
                                color: isToday ? 'var(--accent)' : 'var(--text-main)',
                                marginBottom: '0.35rem',
                                fontSize: '0.85rem'
                            }}>
                                {isToday ? 'Today' : day.date.toLocaleDateString('en-US', { weekday: 'short' })}
                            </span>

                            <div style={{ margin: '0.35rem 0' }}>{details.icon}</div>

                            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: '0.35rem', textAlign: 'center' }}>
                                {details.desc}
                            </span>

                            <div style={{ display: 'flex', gap: '0.45rem', fontSize: '0.9rem' }}>
                                <span style={{ fontWeight: 'bold' }}>{day.maxTemp}°</span>
                                <span style={{ color: 'var(--text-muted)' }}>{day.minTemp}°</span>
                            </div>

                            {day.precipProb != null && day.precipProb > 0 && (
                                <span style={{
                                    marginTop: '0.3rem',
                                    fontSize: '0.72rem',
                                    color: '#60a5fa',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.2rem'
                                }}>
                                    <Droplets size={11} /> {day.precipProb}%
                                </span>
                            )}
                        </div>
                    );
                })}
            </div>

            <style jsx>{`
                .weather-day:hover {
                    transform: translateY(-4px);
                    background: rgba(255,255,255,0.08) !important;
                }
            `}</style>
        </div>
    );
}
