'use client';

import { useMemo, useState } from 'react';

type Section = 'All' | 'Culture' | 'Community' | 'Wellbeing' | 'Events' | 'Opportunities';

const entries = [
  {
    title: 'Lambda Queeres Jugendzentrum',
    type: 'Community',
    place: 'Berlin · ages 14–21',
    detail: 'Open youth centre for queer teens and young adults, with drop-ins, groups, creative activities and advice.',
    icon: '◎',
    tone: 'mint',
    url: 'https://lambda-bb.de/projekte/queeres-jugendzentrum/',
  },
  {
    title: 'COC Amsterdam · Young & Out',
    type: 'Community',
    place: 'Amsterdam · up to 18',
    detail: 'Peer-led meetups for LGBTQIA+ young people, including those who are still figuring things out. Check the official page for the next gathering.',
    icon: '✳',
    tone: 'violet',
    url: 'https://www.cocamsterdam.nl/en/thema/jong-en-out/',
  },
  {
    title: 'IHLIA LGBTI Heritage',
    type: 'Culture',
    place: 'Amsterdam · culture & archives',
    detail: 'LGBTQIA+ history, a public exhibition space, books, archives and a programme of talks and workshops.',
    icon: '⌘',
    tone: 'pink',
    url: 'https://ihlia.nl/en/',
  },
  {
    title: 'Track · Räume für junge Queers',
    type: 'Community',
    place: 'Münsterland · incl. Emsdetten',
    detail: 'Youth drop-ins and advice for LGBTQIA+ young people up to 27. Current locations include Münster, Emsdetten, Greven and Lengerich.',
    icon: '◎',
    tone: 'mint',
    url: 'https://www.vse-nrw.de/der-vse/vse-muensterland/einrichtungen/muenster/track/',
  },
  {
    title: 'Thessaloniki Pride',
    type: 'Events',
    place: 'Thessaloniki · year-round',
    detail: 'Community organisation behind the annual Pride and year-round workshops, training, exhibitions and campaigns. Check the official page for current dates.',
    icon: '✦',
    tone: 'blue',
    url: 'https://thessalonikipride.com/the-organization/?lang=en',
  },
  {
    title: 'SPoD · Suna Sözer Community Centre',
    type: 'Wellbeing',
    place: 'Istanbul · community programme',
    detail: 'Community-led workshops, gatherings and support work. Activity eligibility and participation conditions vary, so check the current programme directly.',
    icon: '♡',
    tone: 'peach',
    url: 'https://spod.org.tr/suna-sozer-topluluk-merkezi-kapilarini-aciyor/',
  },
  {
    title: 'Kaos GL · Culture & Education',
    type: 'Culture',
    place: 'Ankara · Türkiye-wide work',
    detail: 'Cultural studies, publications, exhibitions, media projects and human-rights education from an LGBTQIA+ organisation based in Ankara.',
    icon: '↗',
    tone: 'gold',
    url: 'https://kaosgldernegi.org/en/',
  },
] as const;

const filters: Section[] = ['All', 'Culture', 'Community', 'Wellbeing', 'Events', 'Opportunities'];

export default function Home() {
  const [active, setActive] = useState<Section>('All');
  const [query, setQuery] = useState('');
  const visible = useMemo(() => entries.filter((entry) => {
    const matchesType = active === 'All' || entry.type === active;
    const haystack = `${entry.title} ${entry.detail} ${entry.place} ${entry.type}`.toLowerCase();
    return matchesType && haystack.includes(query.toLowerCase().trim());
  }), [active, query]);

  return (
    <main className="site-shell">
      <div className="announcement"><span className="live-dot" /> THE CULTURE & COMMUNITY DISCOVERY PORTAL <span className="announcement-right">INDEPENDENT · HUMAN-CENTRED · EUROPEAN</span></div>
      <header className="topbar">
        <a className="brand" href="#" aria-label="PRIZMAA home"><span className="brand-mark">P</span><span>PRIZMAA<span className="brand-dot">.</span></span></a>
        <nav className="nav-links" aria-label="Main navigation">
          <a href="#discover">Discover</a><a href="#regions">Regions</a><a href="#about">About</a>
        </nav>
        <a className="header-cta" href="#directory">Explore directory <span>↗</span></a>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> A PLACE TO FIND YOUR PEOPLE & YOUR CULTURE</div>
          <h1>Queer culture.<br /><em>Closer together.</em></h1>
          <p className="hero-lede">Discover independent culture, welcoming communities, creative events and opportunities across Europe and the Mediterranean.</p>
          <div className="hero-actions"><a className="button-primary" href="#directory">Explore the portal <span>↗</span></a><a className="button-quiet" href="#about">What is PRIZMAA? <span>↓</span></a></div>
          <div className="hero-footnote"><span className="tiny-star">✳</span> Built around culture, belonging and safer discovery — not dating or matchmaking.</div>
        </div>
        <div className="hero-art" aria-label="Abstract illustration representing connected cultural communities">
          <div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" /><div className="art-orbit orbit-three" />
          <div className="art-core"><span className="core-symbol">P</span><span className="core-label">FIND<br />YOUR<br />SPACE</span></div>
          <span className="art-tag tag-one">CULTURE <b>✳</b></span><span className="art-tag tag-two">COMMUNITY <b>◎</b></span><span className="art-tag tag-three">POSSIBILITY <b>↗</b></span>
          <span className="art-caption">A connected cultural universe</span>
        </div>
      </section>

      <section className="stats-strip" aria-label="Portal focus">
        <div><strong>01</strong><span>Discover culture</span></div><div><strong>02</strong><span>Find community</span></div><div><strong>03</strong><span>Explore opportunities</span></div><div><strong>04</strong><span>Meet ideas, not algorithms</span></div>
      </section>

      <section className="region-section" id="regions">
        <div className="section-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> EXPLORE BY REGION</div><h2>A wider world,<br /><em>within reach.</em></h2></div><p>PRIZMAA is being shaped as a regional guide to queer-friendly culture and community. These are starting points, not verified venue pins.</p></div>
        <div className="region-board">
          <div className="region-map">
            <div className="map-grid" />
            <svg className="map-lines" viewBox="0 0 700 360" role="img" aria-label="Abstract, non-geographic network illustration">
              <path d="M92 235 C170 80 275 90 340 166 S490 255 605 95" />
              <path d="M92 235 C210 300 290 280 340 166 S500 90 605 95" />
              <path d="M170 100 C260 145 280 220 420 255" />
              <path d="M340 166 L420 255 L605 95" />
              {[[92,235],[170,100],[340,166],[420,255],[605,95]].map(([x,y], i) => <g key={i}><circle cx={x} cy={y} r="15" className="map-halo" /><circle cx={x} cy={y} r="5" className="map-point" /></g>)}
            </svg>
            <span className="map-label label-berlin">BERLIN</span><span className="map-label label-amsterdam">AMSTERDAM</span><span className="map-label label-munster">MÜNSTERLAND</span><span className="map-label label-thess">THESSALONIKI</span><span className="map-label label-istanbul">ISTANBUL</span>
            <div className="map-note">CONCEPT NETWORK · NOT TO SCALE</div>
          </div>
          <div className="region-list">
            <div className="region-list-top"><span>REGIONAL STARTING POINTS</span><span>05 AREAS</span></div>
            {['Berlin','Amsterdam','Münsterland','Thessaloniki','Istanbul'].map((city, i) => <div className="region-row" key={city}><span className="region-index">0{i+1}</span><strong>{city}</strong><span className="region-arrow">↗</span></div>)}
            <p className="region-disclaimer">Regional hubs are editorial focus areas. Specific organisations and venues will only appear after verification.</p>
          </div>
        </div>
      </section>

      <section className="directory-section" id="discover">
        <div className="section-heading directory-heading" id="directory"><div><div className="eyebrow"><span className="eyebrow-line" /> THE PRIZMAA DIRECTORY</div><h2>Find what <em>moves you.</em></h2></div><p>A carefully organised starting point for culture, connection and creative life.</p></div>
        <div className="directory-controls">
          <div className="filter-tabs" role="group" aria-label="Filter directory">
            {filters.map((filter) => <button key={filter} className={active === filter ? 'filter-tab active' : 'filter-tab'} onClick={() => setActive(filter)}>{filter}</button>)}
          </div>
          <label className="search-box"><span>⌕</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search themes and topics..." aria-label="Search themes and topics" /><kbd>SEARCH</kbd></label>
        </div>
        <div className="directory-grid">
          {visible.map((entry) => <article className="directory-card" key={entry.title}>
            <div className={`card-icon ${entry.tone}`}>{entry.icon}</div><div className="card-meta"><span>{entry.type.toUpperCase()}</span><span>OFFICIAL SOURCE</span></div>
            <h3>{entry.title}</h3><p>{entry.detail}</p><div className="card-bottom"><span>{entry.place}</span><a className="card-source-link" href={entry.url} target="_blank" rel="noopener noreferrer">Official site ↗</a></div>
          </article>)}
          {visible.length === 0 && <div className="empty-state">No themes match that search. Try another word or choose “All”.</div>}
        </div>
        <div className="directory-note"><span className="note-icon">✳</span><p><strong>Checked against official sources · December 2026.</strong> These links lead to the organisations' own websites. Opening hours, programmes and age rules can change; confirm details with each organisation before attending. A listing is informational, not an endorsement.</p></div>
      </section>

      <section className="about-section" id="about">
        <div className="about-stamp">P<span>✳</span></div><div><div className="eyebrow"><span className="eyebrow-line" /> THE IDEA BEHIND PRIZMAA</div><h2>More visibility.<br /><em>More possibility.</em></h2></div>
        <div className="about-copy"><p>PRIZMAA brings independent queer culture, creative work, community organisations and opportunities into one thoughtful discovery experience.</p><p>It is not a dating service. It is a cultural portal designed to help people discover places to learn, create, participate and belong.</p><a href="#directory" className="text-link">Talk about a collaboration <span>↗</span></a></div>
      </section>

      <footer className="footer"><a className="brand footer-brand" href="#"><span className="brand-mark">P</span><span>PRIZMAA<span className="brand-dot">.</span></span></a><span>BEYOND IDENTITY. INTO POSSIBILITY.</span><span>© 2026 PRIZMAA · CULTURE & COMMUNITY</span></footer>
    </main>
  );
}
