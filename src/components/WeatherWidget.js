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

export default function WeatherWidget({
    lat,
    lng,
    address,
    courseName,
    courseId,
    timezone = 'America/New_York',
    title = 'Tournament Forecast',
    variant = 'card'
}) {
    const [current, setCurrent] = useState(null);
    const [forecast, setForecast] = useState(null);
    const [unavailable, setUnavailable] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (!lat && !lng && !address && !courseName) {
            setUnavailable(true);
            setLoading(false);
            return;
        }

        let cancelled = false;
        const fetchWeather = async () => {
            setLoading(true);
            setError(null);
            setUnavailable(false);
            try {
                const params = new URLSearchParams();
                if (lat != null && lng != null) {
                    params.set('lat', String(lat));
                    params.set('lng', String(lng));
                }
                if (address) params.set('address', address);
                if (courseName) params.set('courseName', courseName);
                if (courseId) params.set('courseId', courseId);

                const res = await fetch(`/api/weather?${params.toString()}`);
                if (!res.ok) throw new Error('Failed to fetch weather data');

                const data = await res.json();
                if (cancelled) return;

                if (data.unavailable) {
                    setUnavailable(true);
                    return;
                }

                setCurrent(data.current || null);
                const dailyData = (data.forecast || []).map((day) => ({
                    ...day,
                    date: new Date(day.time + 'T12:00:00')
                }));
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
    }, [lat, lng, address, courseName, courseId, timezone]);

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
            <div className={isEmbedded ? '' : 'card'} style={{ ...containerStyle, textAlign: 'center', minHeight: '96px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.95rem' }}>Loading course weather...</div>
            </div>
        );
    }

    if (unavailable) {
        if (!isEmbedded) return null;
        return (
            <div style={containerStyle}>
                <h3 style={{ color: 'var(--accent)', margin: '0 0 0.4rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.1rem' }}>
                    <Cloud size={20} /> {title}
                </h3>
                <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                    Add a course address in Settings to display live weather at this course.
                </p>
            </div>
        );
    }

    if (error || !forecast || forecast.length === 0) {
        if (!isEmbedded) return null;
        return (
            <div style={containerStyle}>
                <h3 style={{ color: 'var(--accent)', margin: '0 0 0.4rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.1rem' }}>
                    <Cloud size={20} /> {title}
                </h3>
                <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                    Weather forecast is temporarily unavailable for this course.
                </p>
            </div>
        );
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
