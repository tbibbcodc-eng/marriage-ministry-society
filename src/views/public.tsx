export const Landing = () => (
  <>
    <section class="hero">
      <p class="eyebrow">Marriage & Ministry Society</p>
      <h1>Your first ministry<br />is your marriage.</h1>
      <p class="subline">Married Believers Who Build The Local Church.</p>
      <p class="lede">
        The Society mentors married people who serve in the local church, so their first ministry, their marriage,
        stays as strong as their public service.
      </p>
      <div class="cta-row">
        <a class="btn btn-primary" href="/join">Join the Society →</a>
        <a class="btn btn-secondary" href="/login">Sign in</a>
      </div>
    </section>
    <section class="pillars">
      <div class="card">
        <h3>Mentorable</h3>
        <p>Open to being taught, at any age.</p>
      </div>
      <div class="card">
        <h3>Married</h3>
        <p>Engaged or currently married for any length of time.</p>
      </div>
      <div class="card">
        <h3>Ministry</h3>
        <p>Currently serving your local assembly or supporting the home while your spouse does.</p>
      </div>
    </section>
    <section class="card card-pad">
      <h2>The Track</h2>
      <p>
        Ten levels from Relational Distress to Multiplier. Every level has a together step that husband and wife take
        side by side. A new level opens every 30 days, and only when both of you have finished the last one.
      </p>
    </section>
  </>
);

export const JoinForm = ({ error, values }: { error?: string | null; values?: Record<string, string> }) => {
  const v = values || {};
  return (
    <section class="narrow">
      <h1>Join the Society</h1>
      <p class="muted">One membership per couple. We will email both of you a sign-in link.</p>
      {error ? <p class="error">{error}</p> : null}
      <form method="post" action="/join" class="form">
        <label>
          Couple name <small>as you want it shown, for example "Tim & Jenn Bibb"</small>
          <input name="couple_name" required value={v.couple_name || ''} />
        </label>
        <label>
          Church or assembly you serve <small>optional</small>
          <input name="church" value={v.church || ''} />
        </label>
        <fieldset>
          <legend>You</legend>
          <label>Your name<input name="name_a" required value={v.name_a || ''} /></label>
          <label>Your email<input name="email_a" type="email" required value={v.email_a || ''} /></label>
        </fieldset>
        <fieldset>
          <legend>Your spouse</legend>
          <label>Spouse's name<input name="name_b" required value={v.name_b || ''} /></label>
          <label>Spouse's email<input name="email_b" type="email" required value={v.email_b || ''} /></label>
        </fieldset>
        <label class="check">
          <input type="checkbox" name="agree" required /> We are married or engaged, serving a local church, and open to being taught.
        </label>
        <button class="btn btn-primary" type="submit">Join the Society →</button>
      </form>
    </section>
  );
};

export const LoginForm = ({ error, next }: { error?: string | null; next?: string }) => (
  <section class="narrow">
    <h1>Sign in</h1>
    <p class="muted">No password. We email you a link that signs you in.</p>
    {error ? <p class="error">{error}</p> : null}
    <form method="post" action="/login" class="form">
      <input type="hidden" name="next" value={next || ''} />
      <label>
        Email
        <input name="email" type="email" required autocomplete="email" autofocus />
      </label>
      <button class="btn btn-primary" type="submit">Email me a sign-in link →</button>
    </form>
    <p class="muted">Not a member yet? <a href="/join">Join the Society</a>.</p>
  </section>
);

export const LinkSent = ({ email, devLink, failed }: { email: string; devLink?: string | null; failed?: boolean }) => (
  <section class="narrow">
    <h1>{failed ? 'We could not send the email' : 'Check your email'}</h1>
    {failed ? (
      <p class="error">The Society's email is not switched on yet, so no link went to {email}. Tell the Society and try again later.</p>
    ) : (
      <p>We sent a sign-in link to <strong>{email}</strong>. It works once and expires in 20 minutes.</p>
    )}
    {devLink ? (
      <div class="card card-pad dev">
        <p><strong>Dev mode:</strong> no email key is set, so here is the link.</p>
        <p><a href={devLink}>{devLink}</a></p>
      </div>
    ) : null}
  </section>
);

export const Message = ({ title, children }: { title: string; children?: any }) => (
  <section class="narrow">
    <h1>{title}</h1>
    {children}
  </section>
);
