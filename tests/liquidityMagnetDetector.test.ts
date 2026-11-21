import {
  detectLiquidityMagnet,
  resolveDisplayLiquidityMagnet,
  detectInducementMagnet,
  resolveMaxInducementDistancePips,
} from '../src/liquidityMagnetDetector';
import { SwingPoint } from '../src/types';

describe('Liquidity Magnet Detector (EQH / EQL)', () => {
  it('detects EQH (Equal Highs) above current price for long trade', () => {
    const swings: SwingPoint[] = [
      { type: 'high', price: 1.0550, formedAtIndex: 10, confirmedAtIndex: 12, timestamp: 1000 },
      { type: 'low', price: 1.0500, formedAtIndex: 15, confirmedAtIndex: 17, timestamp: 2000 },
      { type: 'high', price: 1.0551, formedAtIndex: 20, confirmedAtIndex: 22, timestamp: 3000 }, // ~1 pip diff
    ];
    const currentPrice = 1.0520;

    const magnet = detectLiquidityMagnet(swings, currentPrice, 'long', 'EURUSD');
    expect(magnet).not.toBeNull();
    expect(magnet?.type).toBe('EQH');
    expect(magnet?.pointsCount).toBe(2);
    expect(magnet?.isActive).toBe(true);
    expect(magnet?.distancePips).toBeCloseTo(30.5, 0.5);
    expect(magnet?.description).toContain('EQH');
  });

  it('detects EQL (Equal Lows) below current price for short trade', () => {
    const swings: SwingPoint[] = [
      { type: 'high', price: 195.0, formedAtIndex: 10, confirmedAtIndex: 12, timestamp: 1000 },
      { type: 'low', price: 192.50, formedAtIndex: 15, confirmedAtIndex: 17, timestamp: 2000 },
      { type: 'low', price: 192.52, formedAtIndex: 20, confirmedAtIndex: 22, timestamp: 3000 }, // 2 points diff
    ];
    const currentPrice = 193.50;

    const magnet = detectLiquidityMagnet(swings, currentPrice, 'short', 'CHFJPY');
    expect(magnet).not.toBeNull();
    expect(magnet?.type).toBe('EQL');
    expect(magnet?.pointsCount).toBe(2);
    expect(magnet?.isActive).toBe(true);
    expect(magnet?.distancePips).toBeCloseTo(99, 1);
    expect(magnet?.description).toContain('EQL');
  });

  it('selects the nearest active equal-high cluster instead of the first detected cluster', () => {
    const swings: SwingPoint[] = [
      { type: 'high', price: 1.0600, formedAtIndex: 10, confirmedAtIndex: 12, timestamp: 1000 },
      { type: 'high', price: 1.0601, formedAtIndex: 12, confirmedAtIndex: 14, timestamp: 2000 },
      { type: 'low', price: 1.0550, formedAtIndex: 15, confirmedAtIndex: 17, timestamp: 3000 },
      { type: 'high', price: 1.0560, formedAtIndex: 18, confirmedAtIndex: 20, timestamp: 4000 },
      { type: 'high', price: 1.0561, formedAtIndex: 21, confirmedAtIndex: 23, timestamp: 5000 },
    ];

    const magnet = detectLiquidityMagnet(swings, 1.0500, 'long', 'EURUSD');

    expect(magnet).not.toBeNull();
    expect(magnet?.type).toBe('EQH');
    expect(magnet?.priceLevel).toBeCloseTo(1.05605, 5);
    expect(magnet?.distancePips).toBeCloseTo(60.5, 0.5);
  });



  it('marks an equal-high cluster as taken when liquidity was breached after formation but before late confirmation', () => {
    const swings: SwingPoint[] = [
      { type: 'high', price: 1.0550, formedAtIndex: 10, confirmedAtIndex: 12, timestamp: 1000 },
      { type: 'high', price: 1.0551, formedAtIndex: 20, confirmedAtIndex: 25, timestamp: 2000 },
    ];
    const candles = Array.from({ length: 31 }, (_, index) => ({
      timestamp: index * 1000,
      high: 1.0530,
      low: 1.0510,
    }));
    candles[21].high = 1.0560; // Liquidity is taken before the second swing is confirmed.

    const magnet = detectLiquidityMagnet(
      swings,
      1.0520,
      'long',
      'EURUSD',
      candles,
      30
    );

    expect(magnet).not.toBeNull();
    expect(magnet?.isActive).toBe(false);
    expect(magnet?.status).toBe('TAKEN');
    expect(magnet?.firstTakenAt).toBe(21000);
  });

  it('returns null when swings are too dispersed to be equal', () => {
    const swings: SwingPoint[] = [
      { type: 'high', price: 1.0550, formedAtIndex: 10, confirmedAtIndex: 12, timestamp: 1000 },
      { type: 'high', price: 1.0580, formedAtIndex: 20, confirmedAtIndex: 22, timestamp: 3000 }, // 30 pips diff
    ];
    const currentPrice = 1.0520;

    const magnet = detectLiquidityMagnet(swings, currentPrice, 'long', 'EURUSD');
    expect(magnet).toBeNull();
  });

  it('resolves nearest active single swing low (SSL) when EQL cluster is absent or taken (EURJPY #70 scenario)', () => {
    const swings: SwingPoint[] = [
      { type: 'low', price: 177.3411, formedAtIndex: 10, confirmedAtIndex: 12, timestamp: 1000 },
      { type: 'low', price: 177.8585, formedAtIndex: 15, confirmedAtIndex: 17, timestamp: 2000 },
      { type: 'low', price: 178.0322, formedAtIndex: 20, confirmedAtIndex: 22, timestamp: 3000 },
    ];
    const magnet = resolveDisplayLiquidityMagnet(swings, 178.460, 'short', 'EURJPY');

    expect(magnet).not.toBeNull();
    expect(magnet?.isActive).toBe(true);
    expect(magnet?.pointsCount).toBe(1);
    expect(magnet?.priceLevel).toBeCloseTo(178.0322, 4);
    expect(magnet?.description).toContain('SSL (Tekil Dip Likiditesi - Hedef Miknatis)');
    expect(magnet?.description).toContain('Ana Dip: 177.3411');
  });

  describe('Stop-Proximity Inducement Magnet Trap Filter (detectInducementMagnet)', () => {
    it('flags active EQL sitting right behind the stop loss on EURUSD LONG', () => {
      const zone = { low: 1.0842, high: 1.0850 };
      const swings: SwingPoint[] = [
        { type: 'low', price: 1.0836, formedAtIndex: 8, confirmedAtIndex: 10, timestamp: 1000 },
        { type: 'low', price: 1.08355, formedAtIndex: 14, confirmedAtIndex: 16, timestamp: 2000 },
      ];

      const trap = detectInducementMagnet(swings, zone, 'long', 'EURUSD', undefined, undefined, { atr15mPips: 12 });
      expect(trap).not.toBeNull();
      expect(trap?.type).toBe('EQL');
      expect(trap?.isActive).toBe(true);
      expect(trap?.distancePips).toBeCloseTo(6.3, 0.5);
    });

    it('ignores distant EQL far below the stop loss on EURUSD LONG', () => {
      const zone = { low: 1.0842, high: 1.0850 };
      const swings: SwingPoint[] = [
        { type: 'low', price: 1.0757, formedAtIndex: 3, confirmedAtIndex: 5, timestamp: 1000 },
        { type: 'low', price: 1.0758, formedAtIndex: 7, confirmedAtIndex: 9, timestamp: 2000 },
      ];

      const maxRadius = resolveMaxInducementDistancePips('EURUSD', zone, undefined, undefined, { atr15mPips: 12 });
      expect(maxRadius).toBe(15);

      const trap = detectInducementMagnet(swings, zone, 'long', 'EURUSD', undefined, undefined, { atr15mPips: 12 });
      expect(trap).toBeNull();
    });

    it('flags nearby EQH behind stop on USDJPY SHORT while ignoring distant EQH', () => {
      const zone = { low: 152.88, high: 153.00 };
      const nearSwings: SwingPoint[] = [
        { type: 'high', price: 153.11, formedAtIndex: 5, confirmedAtIndex: 7, timestamp: 1000 },
        { type: 'high', price: 153.12, formedAtIndex: 11, confirmedAtIndex: 13, timestamp: 2000 },
      ];
      const farSwings: SwingPoint[] = [
        { type: 'high', price: 153.75, formedAtIndex: 5, confirmedAtIndex: 7, timestamp: 1000 },
        { type: 'high', price: 153.76, formedAtIndex: 11, confirmedAtIndex: 13, timestamp: 2000 },
      ];

      expect(detectInducementMagnet(nearSwings, zone, 'short', 'USDJPY', undefined, undefined, { atr15mPips: 18 })?.isActive).toBe(true);
      expect(detectInducementMagnet(farSwings, zone, 'short', 'USDJPY', undefined, undefined, { atr15mPips: 18 })).toBeNull();
    });

    it('scales stop-proximity dynamically for Crypto (BTCUSD)', () => {
      const btcZone = { low: 69800, high: 70000 };
      const btcNearSwings: SwingPoint[] = [
        { type: 'low', price: 69620, formedAtIndex: 6, confirmedAtIndex: 8, timestamp: 1000 },
        { type: 'low', price: 69640, formedAtIndex: 12, confirmedAtIndex: 14, timestamp: 2000 },
      ];
      const btcFarSwings: SwingPoint[] = [
        { type: 'low', price: 67300, formedAtIndex: 2, confirmedAtIndex: 4, timestamp: 1000 },
        { type: 'low', price: 67320, formedAtIndex: 5, confirmedAtIndex: 7, timestamp: 2000 },
      ];

      expect(detectInducementMagnet(btcNearSwings, btcZone, 'long', 'BTCUSD', undefined, undefined, { atr15mPips: 220 })?.isActive).toBe(true);
      expect(detectInducementMagnet(btcFarSwings, btcZone, 'long', 'BTCUSD', undefined, undefined, { atr15mPips: 220 })).toBeNull();
    });
  });
});
