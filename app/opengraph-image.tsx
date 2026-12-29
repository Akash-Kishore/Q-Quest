import { ImageResponse } from 'next/og';

export const alt = 'Q-QUEST: quantum computing, made visible';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  const ring = { cx: 24, cy: 24, rx: 20, ry: 8.5, stroke: 'white', strokeWidth: 2 };
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%', height: '100%', display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', color: 'white',
          backgroundImage: 'linear-gradient(135deg, #9d4edd 0%, #5a189a 55%, #240046 100%)',
        }}
      >
        <svg width="200" height="200" viewBox="0 0 48 48" fill="none">
          <ellipse {...ring} />
          <ellipse {...ring} transform="rotate(60 24 24)" />
          <ellipse {...ring} transform="rotate(120 24 24)" />
          <circle cx="24" cy="24" r="3.6" fill="white" />
          <circle cx="42.8" cy="21.1" r="2.2" fill="white" />
        </svg>
        <div style={{ display: 'flex', marginTop: 36, fontSize: 116, letterSpacing: 6 }}>Q-QUEST</div>
        <div style={{ display: 'flex', marginTop: 14, fontSize: 40, opacity: 0.85 }}>Quantum computing, made visible.</div>
      </div>
    ),
    size
  );
}
