"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_MARKET_TIMEZONE = void 0;
exports.resolveMarketSession = resolveMarketSession;
exports.resolveSession = resolveSession;
exports.DEFAULT_MARKET_TIMEZONE = 'Europe/Istanbul';
function resolveMarketSession(timestamp, timezone = exports.DEFAULT_MARKET_TIMEZONE) {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        weekday: 'short',
        hour: 'numeric',
        hour12: false,
    }).formatToParts(new Date(timestamp));
    const weekday = parts.find(part => part.type === 'weekday')?.value ?? 'Sun';
    let hourLocal = Number(parts.find(part => part.type === 'hour')?.value ?? 0);
    if (hourLocal === 24)
        hourLocal = 0;
    return {
        session: resolveSession(hourLocal),
        dayOfWeek: weekdayToNumber(weekday),
        dayOfWeekName: weekday,
        hourLocal,
        timezone,
    };
}
function resolveSession(hourLocal) {
    if (hourLocal >= 10 && hourLocal < 13)
        return 'london';
    if (hourLocal >= 13 && hourLocal < 15)
        return 'overlap';
    if (hourLocal >= 15 && hourLocal < 19)
        return 'new_york';
    if (hourLocal >= 3 && hourLocal < 10)
        return 'asian';
    return 'off_session';
}
function weekdayToNumber(weekday) {
    const map = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 0 };
    return map[weekday] ?? 0;
}
