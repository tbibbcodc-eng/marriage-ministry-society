import { raw } from 'hono/html';
import type { Space, Viewer } from '../types';
import { ROLE_LABEL } from '../types';

type LayoutProps = {
  siteName: string;
  title?: string;
  viewer: Viewer | null;
  spaces?: Space[];
  current?: string;
  flash?: string | null;
  children?: any;
  wide?: boolean;
};

export const Layout = (p: LayoutProps) => {
  const title = p.title ? `${p.title} · ${p.siteName}` : p.siteName;
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <title>{title}</title>
        <meta name="theme-color" content="#F5F2ED" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="icon" href="/seal.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/icon-192.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="The Society" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;600;700&family=Caladea:ital,wght@0,400;0,700;1,400&display=swap"
        />
        <link rel="stylesheet" href="/styles.css" />
      </head>
      <body>
        <header class="topbar">
          <a class="brand" href={p.viewer ? '/home' : '/'}>
            <img src="/seal.svg" alt="" width="36" height="36" />
            <span>{p.siteName}</span>
          </a>
          <nav class="nav" aria-label="Main">
            {p.viewer ? (
              <>
                <a href="/home" class={p.current === 'home' ? 'on' : ''}>Home</a>
                <a href="/track" class={p.current === 'track' ? 'on' : ''}>The Track</a>
                <a href="/sessions" class={p.current === 'sessions' ? 'on' : ''}>Sessions</a>
                <a href="/vault" class={p.current === 'vault' ? 'on' : ''}>The Vault</a>
                {(p.spaces || []).filter((s) => s.kind === 'feed').map((s) => (
                  <a href={`/s/${s.slug}`} class={p.current === `s:${s.slug}` ? 'on' : ''}>{s.name}</a>
                ))}
                {p.viewer.isAdmin ? <a href="/admin" class={p.current === 'admin' ? 'on' : ''}>Admin</a> : null}
              </>
            ) : (
              <>
                <a href="/login">Sign in</a>
                <a href="/join" class="btn btn-primary btn-sm">Join the Society</a>
              </>
            )}
          </nav>
          {p.viewer ? (
            <div class="me">
              <a href="/me" title="Your account">
                <span class="avatar">{p.viewer.user.name.slice(0, 1).toUpperCase()}</span>
                <span class="me-name">{p.viewer.user.name}</span>
                {p.viewer.couple ? <span class="chip">{ROLE_LABEL[p.viewer.couple.role]}</span> : null}
              </a>
            </div>
          ) : null}
        </header>
        {p.flash ? <div class="flash" role="status">{p.flash}</div> : null}
        <main class={p.wide ? 'main wide' : 'main'}>{p.children}</main>
        <footer class="footer">
          <span>{p.siteName}</span>
          <span>Married Believers Who Build The Local Church.</span>
          <span>Romans 16:3–5 KJV · Est. 2026</span>
        </footer>
        <script src="/app.js" defer></script>
      </body>
    </html>
  );
};

/** Renders trusted HTML produced by renderText(). */
export const Html = ({ html }: { html: string }) => <>{raw(html)}</>;

export const Empty = ({ children }: { children?: any }) => <div class="empty">{children}</div>;
