import { ImageResponse } from 'next/og';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          background: 'linear-gradient(135deg, #0b0d12 0%, #151b28 55%, #1d1410 100%)',
          color: '#ffffff',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div
            style={{
              width: 68,
              height: 68,
              borderRadius: 18,
              background: 'linear-gradient(135deg, #ff5500, #ff8c00)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 38,
              fontWeight: 900,
              color: '#fff',
            }}
          >
            W
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontSize: 38, fontWeight: 900, letterSpacing: -1 }}>
              <span>WORD</span>
              <span style={{ color: '#ff5500' }}>FIGHT</span>
            </div>
            <div style={{ fontSize: 16, letterSpacing: 4, color: '#9ca3af', textTransform: 'uppercase' }}>
              1v1 Competitive English Word Arena
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ fontSize: 64, fontWeight: 900, lineHeight: 1.08, letterSpacing: -2 }}>
            Дуэль на скорость и словарный запас
          </div>
          <div style={{ fontSize: 28, color: '#d1d5db' }}>
            3 → 4 → 5 → ... → 16 букв · Условия раунда · Рейтинг Elo (Levels 1–10)
          </div>
        </div>

        <div style={{ display: 'flex', gap: 16 }}>
          {['Ranked 1v1', 'Бот Ур. 1–10', 'Приватные дуэли', 'Разбор слов'].map((tag) => (
            <div
              key={tag}
              style={{
                padding: '12px 22px',
                borderRadius: 14,
                border: '1px solid rgba(255,255,255,0.16)',
                background: 'rgba(255,255,255,0.06)',
                fontSize: 20,
                fontWeight: 700,
                color: '#f3f4f6',
              }}
            >
              {tag}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size },
  );
}
