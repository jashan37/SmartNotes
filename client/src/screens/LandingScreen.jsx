import { ArrowRight, AudioLines, Gauge, Globe, Link2, Lock, ScanText, Smartphone, Sparkles, Workflow } from 'lucide-react';
import { useEffect, useRef } from 'react';
import Logo from '../components/Logo.jsx';
import { navigate } from '../router.js';

const FEATURES = [
  {
    Icon: Sparkles,
    title: 'Writes with you',
    text: 'Ask for a draft, a summary or a rewrite. Watch it write into your note, then undo it in one step if you change your mind.',
    art: 'writing',
    wide: true,
  },
  {
    Icon: Globe,
    title: 'Researches for you',
    text: 'It reads Wikipedia and web pages, then adds what it found, with sources.',
  },
  {
    Icon: Workflow,
    title: 'Draws it out',
    text: 'Flowcharts, tables and checklists, made from a single sentence.',
    art: 'diagram',
  },
  {
    Icon: ScanText,
    title: 'Reads your handwriting',
    text: 'Take a photo of a page of notes and get clean, editable text.',
  },
  {
    Icon: AudioLines,
    title: 'Speak instead of typing',
    text: 'Dictate a note, or talk to the AI and hear its reply.',
    art: 'voice',
  },
  {
    Icon: Link2,
    title: 'Share a copy',
    text: 'Send a read-only link to a snapshot of your note. Anyone with it can read it and save their own copy.',
    art: 'share',
    full: true,
  },
];

const PROMISES = [
  { Icon: Lock, title: 'Private by default', text: 'Only you can see your notes and photos, unless you share a copy.' },
  { Icon: Gauge, title: 'Free, with fair limits', text: 'A daily AI allowance and photo storage for everyone, at no cost.' },
  { Icon: Smartphone, title: 'On every screen', text: 'Computer, tablet or phone. Add it to your Home Screen like an app.' },
];

// A link that changes the page inside the app instead of reloading it.
function AppLink({ to, className, children }) {
  const onClick = (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to);
  };
  return (
    <a href={to} className={className} onClick={onClick}>
      {children}
    </a>
  );
}

// Fades sections in as they scroll into view (skipped when the user prefers less motion, see landing.css).
function useRevealOnScroll(rootRef) {
  useEffect(() => {
    const items = rootRef.current.querySelectorAll('.lp-reveal');
    if (!('IntersectionObserver' in window)) {
      items.forEach((item) => item.classList.add('is-visible'));
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    );
    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [rootRef]);
}

// A drawing of the app (sidebar, note, AI panel) made with HTML, so it stays sharp at any size.
function ProductPreview() {
  return (
    <div className="lp-window" aria-hidden="true">
      <div className="lp-window-bar">
        <span />
        <span />
        <span />
      </div>
      <div className="lp-window-body">
        <div className="lp-mock-sidebar">
          <div className="lp-mock-search">Search</div>
          <p className="lp-mock-section">Today</p>
          <div className="lp-mock-item is-selected">
            <strong>Kyoto trip</strong>
            <span>9:41 AM&nbsp;&nbsp;Five slow days of…</span>
          </div>
          <div className="lp-mock-item">
            <strong>Cell biology</strong>
            <span>8:15 AM&nbsp;&nbsp;Mitochondria make…</span>
          </div>
          <p className="lp-mock-section">Previous 7 Days</p>
          <div className="lp-mock-item">
            <strong>Startup ideas</strong>
            <span>Monday&nbsp;&nbsp;A notes app that…</span>
          </div>
          <div className="lp-mock-item">
            <strong>Reading list</strong>
            <span>Sunday&nbsp;&nbsp;Sapiens, Atomic…</span>
          </div>
        </div>

        <div className="lp-mock-note">
          <p className="lp-mock-date">October 20, 2026 at 9:41 AM</p>
          <h3>Kyoto trip</h3>
          <p>
            Five slow days of temples, gardens and <mark>really good tofu</mark>.
          </p>
          <ul className="lp-mock-checklist">
            <li className="is-done">Book a ryokan in Higashiyama</li>
            <li className="is-done">Get the JR Pass</li>
            <li>Fushimi Inari at sunrise</li>
          </ul>
          <table className="lp-mock-table">
            <thead>
              <tr>
                <th>Day</th>
                <th>Plan</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Mon</td>
                <td>Kiyomizu-dera and Gion</td>
              </tr>
              <tr>
                <td>Tue</td>
                <td>Arashiyama bamboo grove</td>
              </tr>
              <tr>
                <td>Wed</td>
                <td>
                  Nishiki Market<span className="lp-caret" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="lp-mock-ai">
          <div className="lp-mock-ai-head">
            <Sparkles />
            AI
          </div>
          <div className="lp-mock-bubble is-user">Plan my days as a table</div>
          <div className="lp-mock-bubble is-ai">I added a day-by-day table to your note. Want a packing checklist too?</div>
          <div className="lp-mock-input">Ask AI…</div>
        </div>
      </div>
    </div>
  );
}

function FeatureArt({ kind }) {
  if (kind === 'writing') {
    return (
      <div className="lp-art lp-art-writing" aria-hidden="true">
        <span style={{ width: '82%' }} />
        <span style={{ width: '94%' }} />
        <span style={{ width: '68%' }} />
        <span className="is-typing" />
        <Sparkles className="lp-art-spark" />
      </div>
    );
  }
  if (kind === 'diagram') {
    return (
      <div className="lp-art lp-art-diagram" aria-hidden="true">
        <span>Idea</span>
        <i />
        <span>Draft</span>
        <i />
        <span className="is-accent">Note</span>
      </div>
    );
  }
  if (kind === 'share') {
    return (
      <div className="lp-art lp-art-share" aria-hidden="true">
        <span className="lp-art-url">{window.location.host}/s/k3J9dQ</span>
        <span className="lp-art-copy">Copy</span>
      </div>
    );
  }
  if (kind === 'voice') {
    return (
      <div className="lp-art lp-art-voice" aria-hidden="true">
        {[0.35, 0.7, 1, 0.55, 0.85, 0.45, 0.95, 0.6, 0.3, 0.75, 0.5].map((height, index) => (
          <span key={index} style={{ '--h': height, '--i': index }} />
        ))}
      </div>
    );
  }
  return null;
}

// The home page for people who aren't signed in.
export default function LandingScreen() {
  const rootRef = useRef(null);
  useRevealOnScroll(rootRef);

  useEffect(() => {
    document.title = 'SmartNotes: notes that think with you';
    return () => {
      document.title = 'SmartNotes';
    };
  }, []);

  return (
    <div className="landing" ref={rootRef}>
      <header className="lp-nav">
        <div className="lp-container lp-nav-inner">
          <AppLink to="/" className="lp-brand">
            <Logo size={28} />
            SmartNotes
          </AppLink>
          <nav className="lp-nav-links" aria-label="Account">
            <AppLink to="/login" className="lp-link">
              Sign in
            </AppLink>
            <AppLink to="/signup" className="lp-btn lp-btn-primary lp-btn-small">
              Get started
            </AppLink>
          </nav>
        </div>
      </header>

      <main>
        <section className="lp-hero">
          <div className="lp-container">
            <p className="lp-eyebrow lp-rise">
              <Sparkles aria-hidden="true" />
              Your notes, now with AI
            </p>
            <h1 className="lp-rise" style={{ '--delay': '80ms' }}>
              Notes that <span className="lp-marker">think</span>
              <br /> with you.
            </h1>
            <p className="lp-lead lp-rise" style={{ '--delay': '160ms' }}>
              A calm, beautiful place to write, with an AI that drafts, researches and draws right inside your notes.
            </p>
            <div className="lp-actions lp-rise" style={{ '--delay': '240ms' }}>
              <AppLink to="/signup" className="lp-btn lp-btn-primary">
                Get started for free
              </AppLink>
              <AppLink to="/login" className="lp-btn lp-btn-ghost">
                Sign in <ArrowRight aria-hidden="true" />
              </AppLink>
            </div>
            <p className="lp-fineprint lp-rise" style={{ '--delay': '300ms' }}>
              Free · Works on your phone · No card needed
            </p>
          </div>

          <div className="lp-container lp-preview lp-rise" style={{ '--delay': '380ms' }}>
            <div className="lp-glow" aria-hidden="true" />
            <ProductPreview />
          </div>
        </section>

        <section className="lp-section" aria-labelledby="features-title">
          <div className="lp-container">
            <div className="lp-section-head lp-reveal">
              <p className="lp-kicker">What it does</p>
              <h2 id="features-title">An assistant that lives in your notes.</h2>
              <p className="lp-section-lead">
                No copying and pasting between apps. Ask in plain words and SmartNotes edits the note you're looking at.
              </p>
            </div>

            <div className="lp-bento">
              {FEATURES.map(({ Icon, title, text, art, wide, full }) => (
                <article key={title} className={`lp-card lp-reveal${wide ? ' is-wide' : ''}${full ? ' is-full' : ''}`}>
                  <div className="lp-card-text">
                    <div className="lp-card-icon">
                      <Icon aria-hidden="true" />
                    </div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                  {art && <FeatureArt kind={art} />}
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-section lp-section-tight" aria-labelledby="promises-title">
          <div className="lp-container">
            <div className="lp-section-head lp-reveal">
              <p className="lp-kicker">Made with care</p>
              <h2 id="promises-title">Everything you'd expect from a notes app.</h2>
              <p className="lp-section-lead">
                Titles, headings, checklists, tables, highlights, colours, photos and four lovely fonts. Saved as you type.
              </p>
            </div>
            <div className="lp-promises">
              {PROMISES.map(({ Icon, title, text }) => (
                <div key={title} className="lp-promise lp-reveal">
                  <Icon aria-hidden="true" />
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-section">
          <div className="lp-container">
            <div className="lp-cta lp-reveal">
              <Logo size={56} />
              <h2>Your next great note starts here.</h2>
              <p>Create a free account in seconds.</p>
              <AppLink to="/signup" className="lp-btn lp-btn-accent">
                Create your free account
              </AppLink>
              <p className="lp-cta-signin">
                Already have an account? <AppLink to="/login">Sign in</AppLink>
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <span className="lp-brand lp-brand-small">
            <Logo size={20} />
            SmartNotes
          </span>
          <span>Built with Node.js, Express, MongoDB and React.</span>
          <span>© {new Date().getFullYear()} SmartNotes</span>
        </div>
      </footer>
    </div>
  );
}
