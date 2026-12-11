import * as fs from 'fs';
import * as path from 'path';

export interface NewsEvent {
  id: string;
  name: string;
  event_time_utc: string; // ISO 8601 string, e.g. "2026-09-11T12:30:00Z"
  currency: string;       // USD, EUR, GBP, ALL
  impact: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  affects_all_symbols?: boolean;
  affects_symbols?: string[];
  freeze_minutes_before?: number;
  freeze_minutes_after?: number;
}

export interface NewsConfigFile {
  default_freeze_minutes_before: number;
  default_freeze_minutes_after: number;
  high_impact_definitions?: Array<{
    id: string;
    name: string;
    currency: string;
    impact: string;
    affects_all_symbols?: boolean;
    freeze_minutes_before?: number;
    freeze_minutes_after?: number;
  }>;
  scheduled_events?: NewsEvent[];
}

export interface NewsFreezeStatus {
  isFrozen: boolean;
  activeEvent?: NewsEvent;
  minutesToEvent?: number;
  reason?: string;
}

function resolveNewsConfigPath(): string {
  const localPath = path.resolve(process.cwd(), 'config/news_events.json');
  if (fs.existsSync(localPath)) {
    return localPath;
  }
  const siblingRepoPath = path.resolve(__dirname, '../../Begonya/config/news_events.json');
  if (fs.existsSync(siblingRepoPath)) {
    return siblingRepoPath;
  }
  return localPath;
}

/**
 * Guards signal emission and validation during high-impact economic news windows.
 */
export class NewsGuard {
  private static instance: NewsGuard | null = null;
  private readonly configPath: string;
  private readonly sharedEventsPath: string;
  private customEvents: NewsEvent[] = [];
  private cachedConfig: NewsConfigFile | null = null;

  private constructor() {
    this.configPath = resolveNewsConfigPath();
    this.sharedEventsPath = path.resolve(process.cwd(), 'shared/economic_events.json');
  }

  public static getInstance(): NewsGuard {
    if (!NewsGuard.instance) {
      NewsGuard.instance = new NewsGuard();
    }
    return NewsGuard.instance;
  }

  private loadConfig(): NewsConfigFile {
    if (this.cachedConfig) return this.cachedConfig;

    let config: NewsConfigFile = {
      default_freeze_minutes_before: 15,
      default_freeze_minutes_after: 15,
      scheduled_events: [],
    };

    try {
      if (fs.existsSync(this.configPath)) {
        const raw = fs.readFileSync(this.configPath, 'utf-8').replace(/^\uFEFF/, '');
        config = JSON.parse(raw) as NewsConfigFile;
      }
    } catch (e) {
      console.warn(`[NewsGuard] news_events.json okunamadı: ${e}`);
    }

    this.cachedConfig = config;
    return config;
  }

  public registerEvent(event: NewsEvent): void {
    this.customEvents.push(event);
  }

  public clearCustomEvents(): void {
    this.customEvents = [];
  }

  public reloadConfig(): void {
    this.cachedConfig = null;
    this.loadConfig();
  }

  private getAllEvents(): NewsEvent[] {
    if (process.env.NODE_ENV === 'test' && process.env.NEWS_GUARD_LOAD_DISK_IN_TEST !== 'true') {
      return [...this.customEvents];
    }

    const config = this.loadConfig();
    const all = [...(config.scheduled_events || []), ...this.customEvents];

    try {
      if (fs.existsSync(this.sharedEventsPath)) {
        const raw = fs.readFileSync(this.sharedEventsPath, 'utf-8').replace(/^\uFEFF/, '');
        const shared = JSON.parse(raw) as NewsEvent[];
        if (Array.isArray(shared)) {
          all.push(...shared);
        }
      }
    } catch {
      // ignore missing/malformed optional shared events
    }

    return all;
  }

  private isSymbolAffected(event: NewsEvent, cleanSym: string): boolean {
    if (event.affects_all_symbols) return true;
    if (event.currency === 'ALL') return true;

    if (event.affects_symbols && event.affects_symbols.length > 0) {
      return event.affects_symbols.some(s => cleanSym.includes(s.toUpperCase()));
    }

    const cur = event.currency.toUpperCase();
    if (cur === 'USD') {
      return (
        cleanSym.includes('USD') ||
        cleanSym.includes('XAU') ||
        cleanSym.includes('GOLD') ||
        cleanSym.includes('BTC') ||
        cleanSym.includes('NAS') ||
        cleanSym.includes('SPX')
      );
    }

    if (cur === 'EUR') {
      return cleanSym.includes('EUR');
    }

    if (cur === 'GBP') {
      return cleanSym.includes('GBP');
    }

    return cleanSym.includes(cur);
  }

  public checkNewsFreeze(symbol?: string, checkTimeMs?: number): NewsFreezeStatus {
    const config = this.loadConfig();
    const defaultBefore = config.default_freeze_minutes_before ?? 15;
    const defaultAfter = config.default_freeze_minutes_after ?? 15;
    const nowMs = checkTimeMs ?? Date.now();
    const cleanSym = (symbol || 'ALL').toUpperCase();

    const events = this.getAllEvents();

    for (const event of events) {
      if (!this.isSymbolAffected(event, cleanSym)) {
        continue;
      }

      const eventTimeMs = new Date(event.event_time_utc).getTime();
      if (isNaN(eventTimeMs)) continue;

      const freezeBeforeMs = (event.freeze_minutes_before ?? defaultBefore) * 60 * 1000;
      const freezeAfterMs = (event.freeze_minutes_after ?? defaultAfter) * 60 * 1000;

      const windowStart = eventTimeMs - freezeBeforeMs;
      const windowEnd = eventTimeMs + freezeAfterMs;

      if (nowMs >= windowStart && nowMs <= windowEnd) {
        const diffMinutes = Math.round((nowMs - eventTimeMs) / (60 * 1000));
        let timingDesc = '';
        if (diffMinutes < 0) {
          timingDesc = `habere ${Math.abs(diffMinutes)} dakika kaldı`;
        } else if (diffMinutes === 0) {
          timingDesc = 'haber anı açıklandı!';
        } else {
          timingDesc = `haberden ${diffMinutes} dakika geçti (sindirme periyodu)`;
        }

        const reason = `[${event.name}] açıklama penceresi aktif (${timingDesc}). Broker spread açılması ve slippage riski sebebiyle işlemler donduruldu.`;

        return {
          isFrozen: true,
          activeEvent: event,
          minutesToEvent: diffMinutes,
          reason,
        };
      }
    }

    return {
      isFrozen: false,
    };
  }

  public getNearestUpcomingEvent(
    symbol?: string,
    checkTimeMs?: number
  ): { event: NewsEvent; minutesToEvent: number; isFrozen: boolean } | null {
    const config = this.loadConfig();
    const defaultBefore = config.default_freeze_minutes_before ?? 15;
    const defaultAfter = config.default_freeze_minutes_after ?? 15;
    const nowMs = checkTimeMs ?? Date.now();
    const cleanSym = (symbol || 'ALL').toUpperCase();

    const events = this.getAllEvents();
    let bestEvent: NewsEvent | null = null;
    let minMinutes = Number.POSITIVE_INFINITY;

    for (const event of events) {
      if (!this.isSymbolAffected(event, cleanSym)) continue;

      const eventTimeMs = new Date(event.event_time_utc).getTime();
      if (isNaN(eventTimeMs)) continue;

      const freezeBeforeMs = (event.freeze_minutes_before ?? defaultBefore) * 60 * 1000;
      const freezeAfterMs = (event.freeze_minutes_after ?? defaultAfter) * 60 * 1000;

      const inFreeze = nowMs >= (eventTimeMs - freezeBeforeMs) && nowMs <= (eventTimeMs + freezeAfterMs);
      const diffMinutes = Math.round((eventTimeMs - nowMs) / (60 * 1000));

      if (inFreeze) {
        return {
          event,
          minutesToEvent: diffMinutes,
          isFrozen: true,
        };
      }

      if (diffMinutes > 0 && diffMinutes < minMinutes) {
        minMinutes = diffMinutes;
        bestEvent = event;
      }
    }

    if (bestEvent) {
      return {
        event: bestEvent,
        minutesToEvent: minMinutes,
        isFrozen: false,
      };
    }

    return null;
  }
}
