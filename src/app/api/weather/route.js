import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

const getWindDirection = (deg) => {
    if (deg === null || deg === undefined || Number.isNaN(deg)) return '';
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(deg / 45) % 8];
};

async function geocodeNominatim(query) {
    if (!query || !query.trim()) return null;
    try {
        const res = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query.trim())}`,
            {
                headers: { 'User-Agent': 'PinPlaced/1.0 (https://pinplaced.com)' },
                signal: AbortSignal.timeout(4000)
            }
        );
        if (!res.ok) return null;
        const data = await res.json();
        if (Array.isArray(data) && data[0]?.lat && data[0]?.lon) {
            return {
                lat: parseFloat(data[0].lat),
                lng: parseFloat(data[0].lon)
            };
        }
    } catch {
        // Ignore timeout/network errors
    }
    return null;
}

async function geocodeOpenMeteo(query) {
    if (!query || !query.trim()) return null;
    try {
        const res = await fetch(
            `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query.trim())}&count=1&language=en&format=json`,
            { signal: AbortSignal.timeout(3000) }
        );
        if (!res.ok) return null;
        const data = await res.json();
        if (data?.results?.[0]) {
            return {
                lat: data.results[0].latitude,
                lng: data.results[0].longitude
            };
        }
    } catch {
        // Ignore timeout/network errors
    }
    return null;
}

export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        let lat = searchParams.get('lat') ? parseFloat(searchParams.get('lat')) : null;
        let lng = searchParams.get('lng') ? parseFloat(searchParams.get('lng')) : null;
        const address = searchParams.get('address') || '';
        const courseName = searchParams.get('courseName') || '';
        const courseId = searchParams.get('courseId') || '';

        if (Number.isNaN(lat)) lat = null;
        if (Number.isNaN(lng)) lng = null;

        // If coordinates are missing, geocode from address or courseName
        if (lat === null || lng === null) {
            let resolved = null;

            if (address.trim()) {
                resolved = await geocodeNominatim(address);
            }
            if (!resolved && courseName.trim()) {
                resolved = await geocodeNominatim(courseName);
            }
            // Fallback: try city name extracted from comma-separated address
            if (!resolved && address.includes(',')) {
                const parts = address.split(',').map((p) => p.trim()).filter(Boolean);
                if (parts.length >= 2) {
                    resolved = await geocodeOpenMeteo(parts[parts.length - 2]);
                }
            }
            if (!resolved && courseName.trim()) {
                resolved = await geocodeOpenMeteo(courseName);
            }

            if (resolved) {
                lat = resolved.lat;
                lng = resolved.lng;
                if (courseId) {
                    prisma.course.update({
                        where: { id: courseId },
                        data: { lat, lng }
                    }).catch(() => {});
                }
            }
        }

        if (lat === null || lng === null) {
            return NextResponse.json({ unavailable: true, reason: 'missing_coordinates' });
        }

        const weatherUrl =
            `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
            `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m` +
            `&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max` +
            `&timezone=auto&temperature_unit=fahrenheit&wind_speed_unit=mph`;

        const weatherRes = await fetch(weatherUrl, {
            next: { revalidate: 900 },
            signal: AbortSignal.timeout(5000)
        });

        if (!weatherRes.ok) {
            return NextResponse.json({ error: 'Failed to fetch weather data' }, { status: 502 });
        }

        const data = await weatherRes.json();

        const current = data.current
            ? {
                temp: Math.round(data.current.temperature_2m),
                feelsLike: Math.round(data.current.apparent_temperature),
                humidity: Math.round(data.current.relative_humidity_2m),
                code: data.current.weather_code,
                windSpeed: Math.round(data.current.wind_speed_10m),
                windDir: getWindDirection(data.current.wind_direction_10m)
            }
            : null;

        const forecast = (data.daily?.time || []).map((time, index) => ({
            time,
            maxTemp: Math.round(data.daily.temperature_2m_max[index]),
            minTemp: Math.round(data.daily.temperature_2m_min[index]),
            code: data.daily.weathercode[index],
            precipProb: data.daily.precipitation_probability_max?.[index] ?? null,
            windMax: data.daily.wind_speed_10m_max?.[index] != null
                ? Math.round(data.daily.wind_speed_10m_max[index])
                : null
        })).slice(0, 5);

        return NextResponse.json({ lat, lng, current, forecast });
    } catch (err) {
        console.error('Weather API error:', err);
        return NextResponse.json({ error: 'Weather service unavailable' }, { status: 500 });
    }
}
