"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isWithinKillzone = isWithinKillzone;
exports.isAsianSessionShieldActive = isAsianSessionShieldActive;
exports.evaluateKillzoneFilter = evaluateKillzoneFilter;
exports.isCryptoSymbol = isCryptoSymbol;
exports.evaluateHardMarketWindow = evaluateHardMarketWindow;
function parseMinutes(timeStr) {
    const [h, m] = timeStr.split(':').map(Number);
    return h * 60 + m;
}
function isTimeInWindow(currentMinutes, startStr, endStr) {
    const start = parseMinutes(startStr);
    const end = parseMinutes(endStr);
    if (start <= end) {
        return currentMinutes >= start && currentMinutes <= end;
    }
    else {
        return currentMinutes >= start || currentMinutes <= end;
    }
}
function isWithinKillzone(now = new Date()) {
    if (process.env.ENABLE_KILLZONE !== 'true') {
        return { active: true, reason: 'killzone_disabled' };
    }
    // Use Turkish Time (TRT, UTC+3)
    const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Europe/Istanbul',
        weekday: 'short',
        hour: 'numeric',
        minute: 'numeric',
        hour12: false,
    });
    const parts = formatter.formatToParts(now);
    let weekday = '';
    let hour = 0;
    let minute = 0;
    for (const part of parts) {
        if (part.type === 'weekday')
            weekday = part.value;
        if (part.type === 'hour')
            hour = parseInt(part.value, 10);
        if (part.type === 'minute')
            minute = parseInt(part.value, 10);
    }
    // Handle 24:00 which sometimes parses as 24
    if (hour === 24)
        hour = 0;
    // Check Weekdays (Mon-Fri)
    const isWeekend = weekday === 'Sat' || weekday === 'Sun';
    if (isWeekend) {
        return { active: false, reason: 'weekend' };
    }
    const currentMinutes = hour * 60 + minute;
    // Slot 1: 10:00 - 13:00 TRT
    const slot1Start = 10 * 60;
    const slot1End = 13 * 60;
    // Slot 2: 15:30 - 18:30 TRT
    const slot2Start = 15 * 60 + 30;
    const slot2End = 18 * 60 + 30;
    // Broad Active Institutional Session: 10:00 - 20:00 TRT (London Open to NY Late Session)
    const broadStart = 10 * 60;
    const broadEnd = 20 * 60;
    if (currentMinutes >= slot1Start && currentMinutes <= slot1End) {
        return { active: true, reason: 'slot1_10_13' };
    }
    if (currentMinutes >= slot2Start && currentMinutes <= slot2End) {
        return { active: true, reason: 'slot2_1530_1830' };
    }
    if (process.env.ENABLE_BROAD_KILLZONE === 'true' && currentMinutes >= broadStart && currentMinutes <= broadEnd) {
        return { active: true, reason: 'extended_session_10_20' };
    }
    return { active: false, reason: 'outside_trading_hours' };
}
function isAsianSessionShieldActive(now = new Date()) {
    const parts = zonedParts(now, 'Europe/Istanbul');
    return parts.hour >= 0 && parts.hour < 9;
}
function evaluateKillzoneFilter(nowOrSymbol = new Date(), maybeSymbol) {
    let now = new Date();
    let symbol;
    if (nowOrSymbol instanceof Date) {
        now = nowOrSymbol;
        symbol = maybeSymbol;
    }
    else if (typeof nowOrSymbol === 'string') {
        symbol = nowOrSymbol;
    }
    // Asya Seansı Kalkanı (00:00 - 09:00 TSİ Gece/Düşük Likidite Koruması - Forex, Emtia & Kripto)
    if (process.env.ENABLE_ASIAN_SESSION_SHIELD === 'true') {
        if (isAsianSessionShieldActive(now)) {
            return {
                active: false,
                reason: 'asian_session_shield_00_to_09_tsi',
                profile: 'PRODUCTION',
                filter: 'ACTIVE',
            };
        }
    }
    if (isCryptoSymbol(symbol)) {
        return {
            active: true,
            reason: 'crypto_24_7_trading',
            profile: 'PRODUCTION',
            filter: 'BYPASSED',
        };
    }
    const marketWindow = evaluateHardMarketWindow(now, symbol);
    if (!marketWindow.active) {
        return {
            ...marketWindow,
            profile: 'PRODUCTION',
            filter: 'ACTIVE',
        };
    }
    if (process.env.ENABLE_PVP_KILLZONE_BYPASS === 'true') {
        return {
            active: true,
            reason: 'pvp_killzone_bypass',
            profile: 'PVP_ACCELERATION',
            filter: 'BYPASSED',
        };
    }
    return {
        ...isWithinKillzone(now),
        profile: 'PRODUCTION',
        filter: 'ACTIVE',
    };
}
function isCryptoSymbol(symbol) {
    if (!symbol)
        return false;
    const s = symbol.toUpperCase();
    return (s.includes('BTC') ||
        s.includes('ETH') ||
        s.includes('SOL') ||
        s.includes('LTC') ||
        s.includes('AVAX') ||
        s.includes('LINK') ||
        s.includes('XRP') ||
        s.includes('ADA') ||
        s.includes('NEAR') ||
        s.includes('SUI') ||
        s.includes('DOGE') ||
        s.includes('DOT'));
}
/**
 * Non-bypassable market closure. PVP acceleration and disabled killzones may relax
 * intraday sessions, but never scan outside real market hours (or US hours for NAS100).
 */
function evaluateHardMarketWindow(now = new Date(), symbol) {
    if (isCryptoSymbol(symbol)) {
        return { active: true, reason: 'crypto_24_7_open' };
    }
    const newYork = zonedParts(now, 'America/New_York');
    if (newYork.weekday === 'Fri' && newYork.hour >= 17) {
        return { active: false, reason: 'friday_new_york_closed' };
    }
    if (newYork.weekday === 'Sat' || newYork.weekday === 'Sun') {
        return { active: false, reason: 'weekend_market_closed' };
    }
    const london = zonedParts(now, 'Europe/London');
    if (london.weekday === 'Mon' && london.hour < 8) {
        return { active: false, reason: 'monday_before_london_open' };
    }
    if (symbol && symbol.toUpperCase() === 'NAS100') {
        const nyMinutes = newYork.hour * 60 + newYork.minute;
        if (nyMinutes < 9 * 60 + 40 || nyMinutes > 16 * 60 + 20) {
            return { active: false, reason: 'us_equity_market_closed' };
        }
    }
    return { active: true, reason: 'market_window_open' };
}
function zonedParts(now, timeZone) {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        weekday: 'short',
        hour: 'numeric',
        minute: 'numeric',
        hour12: false,
    }).formatToParts(now);
    const weekday = parts.find((part) => part.type === 'weekday')?.value ?? '';
    const parsedHour = Number(parts.find((part) => part.type === 'hour')?.value ?? 0);
    const parsedMinute = Number(parts.find((part) => part.type === 'minute')?.value ?? 0);
    return { weekday, hour: parsedHour === 24 ? 0 : parsedHour, minute: parsedMinute };
}
