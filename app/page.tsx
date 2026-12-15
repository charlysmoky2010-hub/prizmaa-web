'use client';

import { useEffect, useMemo, useState } from 'react';

type Locale = 'en' | 'de' | 'tr';
type Section = 'All' | 'Culture' | 'Community' | 'Wellbeing' | 'Events' | 'Opportunities';

const entries = [
  { id: 'lambda', type: 'Community', icon: '◎', tone: 'mint', url: 'https://lambda-bb.de/projekte/queeres-jugendzentrum/' },
  { id: 'coc', type: 'Community', icon: '✳', tone: 'violet', url: 'https://www.cocamsterdam.nl/en/thema/jong-en-out/' },
  { id: 'ihlia', type: 'Culture', icon: '⌘', tone: 'pink', url: 'https://ihlia.nl/en/' },
  { id: 'track', type: 'Community', icon: '◎', tone: 'mint', url: 'https://www.queere-jugend-nrw.de/projekte/track-emsdetten' },
  { id: 'greven', type: 'Community', icon: '◎', tone: 'mint', url: 'https://www.vse-nrw.de/der-vse/vse-muensterland/einrichtungen/muenster/track/standorte/' },
  { id: 'lengerich', type: 'Community', icon: '◎', tone: 'mint', url: 'https://www.jz-lengerich.de/standard-titel-2/queer-express-1' },
  { id: 'massar', type: 'Community', icon: '✳', tone: 'violet', url: 'https://www.awo-msl-re.de/einrichtung/lsbti-jugendgruppe-massar' },
  { id: 'pride', type: 'Events', icon: '✦', tone: 'blue', url: 'https://thessalonikipride.com/the-organization/?lang=en' },
  { id: 'spod', type: 'Wellbeing', icon: '♡', tone: 'peach', url: 'https://spod.org.tr/suna-sozer-topluluk-merkezi-kapilarini-aciyor/' },
  { id: 'kaos', type: 'Culture', icon: '↗', tone: 'gold', url: 'https://kaosgldernegi.org/en/' },
] as const;

const copy = {
  en: {
    announcement: 'THE CULTURE & COMMUNITY DISCOVERY PORTAL',
    topNote: 'INDEPENDENT · HUMAN-CENTRED · EUROPEAN',
    nav: ['Discover', 'Regions', 'About'],
    cta: 'Explore directory',
    heroEyebrow: 'A PLACE TO FIND YOUR PEOPLE & YOUR CULTURE',
    heroTitle: 'Queer culture.',
    heroAccent: 'Closer together.',
    heroText: 'Discover independent culture, welcoming communities, creative events and opportunities across Europe and the Mediterranean.',
    explore: 'Explore the portal',
    what: 'What is PRIZMAA?',
    safeNote: 'Built around culture, belonging and safer discovery — not dating or matchmaking.',
    artAlt: 'Abstract illustration representing connected cultural communities',
    core: 'FIND\nYOUR\nSPACE',
    artTags: ['CULTURE', 'COMMUNITY', 'POSSIBILITY'],
    artCaption: 'A connected cultural universe',
    statsLabel: 'Portal focus',
    stats: ['Discover culture', 'Find community', 'Explore opportunities', 'Meet ideas, not algorithms'],
    regionEyebrow: 'EXPLORE BY REGION',
    regionTitle: 'A wider world,',
    regionAccent: 'within reach.',
    regionIntro: 'PRIZMAA connects regional queer culture and community. Pins appear only where a public visitor address could be confirmed.',
    mapTitle: 'VERIFIED PUBLISHED ADDRESSES',
    mapIntro: 'Select an address to view it on the map. Pins show addresses published by the organisation or a trusted local source; an address does not guarantee drop-in access.',
    mapOpen: 'Open in Google Maps',
    mapPoints: 'CONFIRMED ADDRESSES',
    mapDisclaimer: 'Eight published addresses are pinned. SPoD and Kaos GL remain in the directory, but are not pinned because a public address could not be confirmed. Check directly whether visits or events are available at each address.',
    mapLocations: {
      track: { title: 'Track Emsdetten · Queertreff', place: 'Rheiner Straße 28 · Emsdetten' },
      greven: { title: 'Track Greven · Queertreff', place: 'Friedrich-Ebert-Straße 3 · Greven' },
      lengerich: { title: 'Queer Express · Lengerich', place: 'Bergstraße 16 · Lengerich' },
      massar: { title: 'Massar · Queere Jugendgruppe', place: 'Hochstraße 12 · Münster' },
      lambda: { title: 'Lambda Queeres Jugendzentrum', place: 'Sonnenburger Straße 69 · Berlin' },
      coc: { title: 'COC Amsterdam · Young & Out', place: 'Corantijnstraat 25 · Amsterdam' },
      ihlia: { title: 'IHLIA LGBTI Heritage', place: 'Oosterdokskade 143 · Amsterdam' },
      pride: { title: 'Thessaloniki Pride', place: 'Afentouli 7 · Thessaloniki' },
    },
    mapAlt: 'Abstract, non-geographic network illustration',
    mapNote: 'CONCEPT NETWORK · NOT TO SCALE',
    regionList: 'REGIONAL STARTING POINTS',
    areaCount: '05 AREAS',
    regionDisclaimer: 'Regional hubs are editorial focus areas. Specific organisations and venues appear only after verification.',
    directoryEyebrow: 'THE PRIZMAA DIRECTORY',
    directoryTitle: 'Find what',
    directoryAccent: 'moves you.',
    directoryIntro: 'A carefully organised starting point for culture, connection and creative life.',
    categories: { All: 'All', Culture: 'Culture', Community: 'Community', Wellbeing: 'Wellbeing', Events: 'Events', Opportunities: 'Opportunities' },
    searchPlaceholder: 'Search themes, topics or places...',
    searchLabel: 'Search directory',
    searchKey: 'SEARCH',
    sourceLabel: 'OFFICIAL SOURCE',
    officialSite: 'Official site',
    noResults: 'No entries match that search. Try another word or choose “All”.',
    checkedTitle: 'Checked against official sources · December 2026.',
    checkedText: "Links lead to the organisations' own websites. Opening hours, programmes and age rules can change; confirm details directly before attending. A listing is informational, not an endorsement.",
    aboutEyebrow: 'THE IDEA BEHIND PRIZMAA',
    aboutTitle: 'More visibility.',
    aboutAccent: 'More possibility.',
    aboutText1: 'PRIZMAA brings independent queer culture, creative work, community organisations and opportunities into one thoughtful discovery experience.',
    aboutText2: 'It is not a dating service. It is a cultural portal designed to help people discover places to learn, create, participate and belong.',
    collaboration: 'Talk about a collaboration',
    footerLine: 'BEYOND IDENTITY. INTO POSSIBILITY.',
    footerRights: '© 2026 PRIZMAA · CULTURE & COMMUNITY',
    languageLabel: 'Choose language',
    cards: {
      lambda: { title: 'Lambda Queeres Jugendzentrum', place: 'Berlin · ages 14–21', detail: 'Open youth centre for queer teens and young adults, with drop-ins, groups, creative activities and advice.' },
      coc: { title: 'COC Amsterdam · Young & Out', place: 'Amsterdam · up to 18', detail: 'Peer-led meetups for LGBTQIA+ young people. Check the official page for details about the next gathering.' },
      ihlia: { title: 'IHLIA LGBTI Heritage', place: 'Amsterdam · culture & archives', detail: 'LGBTQIA+ history, a public exhibition space, books, archives and a programme of talks and workshops.' },
      track: { title: 'Track Emsdetten · Queertreff', place: 'Emsdetten · ages 14–25', detail: 'A queer youth meet-up at Albert-Heitjans-Haus. Published schedule: the 2nd and 4th Wednesday of each month, 17:00–20:00; check for changes before visiting.' },
      greven: { title: 'Track Greven · Queertreff', place: 'Greven · youth meet-up', detail: 'A local Track youth meet-up at Kesselhaus. The published schedule is the 1st and 3rd Monday of each month, 18:00–21:00; confirm the current programme before visiting.' },
      lengerich: { title: 'Queer Express · Lengerich', place: 'Lengerich · ages 14–27', detail: 'An open queer youth meet-up at Jugendzentrum Lengerich, run with Track. Published schedule: the 2nd and 4th Monday of each month, 17:30–20:30; check for changes before visiting.' },
      massar: { title: 'Massar · Queere Jugendgruppe', place: 'Münster · young people with migration/refugee backgrounds', detail: 'A welcoming group for queer young people with migration or refugee backgrounds, with meetups, shared activities and support. Check the current schedule and participation details directly with AWO.' },
      pride: { title: 'Thessaloniki Pride', place: 'Thessaloniki · year-round', detail: 'Community organisation behind the annual Pride and year-round workshops, training, exhibitions and campaigns. Check the official page for current dates.' },
      spod: { title: 'SPoD · Suna Sözer Community Centre', place: 'Istanbul · community programme', detail: 'Community-led workshops, gatherings and support work. Participation conditions vary; check the current programme directly.' },
      kaos: { title: 'Kaos GL · Culture & Education', place: 'Ankara · Türkiye-wide work', detail: 'Cultural studies, publications, exhibitions, media projects and human-rights education from an LGBTQIA+ organisation based in Ankara.' },
    },
  },
  de: {
    announcement: 'PORTAL FÜR QUEERE KULTUR UND COMMUNITY',
    topNote: 'UNABHÄNGIG · MENSCHENZENTRIERT · EUROPAWEIT',
    nav: ['Entdecken', 'Regionen', 'Über uns'],
    cta: 'Verzeichnis entdecken',
    heroEyebrow: 'EIN ORT FÜR MENSCHEN, KULTUR UND ZUGEHÖRIGKEIT',
    heroTitle: 'Queere Kultur.',
    heroAccent: 'Näher zusammen.',
    heroText: 'Entdecke unabhängige Kultur, offene Communities, kreative Veranstaltungen und Möglichkeiten in Europa und im Mittelmeerraum.',
    explore: 'Portal entdecken',
    what: 'Was ist PRIZMAA?',
    safeNote: 'Im Mittelpunkt stehen Kultur, Zugehörigkeit und sicheres Entdecken — nicht Dating oder Partnervermittlung.',
    artAlt: 'Abstrakte Illustration vernetzter kultureller Communities',
    core: 'FINDE\nDEINEN\nORT',
    artTags: ['KULTUR', 'COMMUNITY', 'MÖGLICHKEITEN'],
    artCaption: 'Ein vernetzter Kulturraum',
    statsLabel: 'Schwerpunkte des Portals',
    stats: ['Kultur entdecken', 'Community finden', 'Möglichkeiten entdecken', 'Ideen statt Algorithmen'],
    regionEyebrow: 'NACH REGION ENTDECKEN',
    regionTitle: 'Eine größere Welt,',
    regionAccent: 'ganz nah.',
    regionIntro: 'PRIZMAA verbindet regionale queere Kultur und Community. Markierungen erscheinen nur dort, wo eine öffentliche Besuchsadresse bestätigt werden konnte.',
    mapTitle: 'VERÖFFENTLICHTE UND GEPRÜFTE ADRESSEN',
    mapIntro: 'Wähle eine Adresse aus, um sie auf der Karte zu sehen. Markiert sind Adressen, die von der Organisation oder einer verlässlichen lokalen Quelle veröffentlicht wurden; eine Adresse bedeutet nicht automatisch, dass spontane Besuche möglich sind.',
    mapOpen: 'In Google Maps öffnen',
    mapPoints: 'BESTÄTIGTE ADRESSEN',
    mapDisclaimer: 'Acht veröffentlichte Adressen sind markiert. SPoD und Kaos GL bleiben im Verzeichnis, werden aber nicht auf der Karte markiert, da keine öffentliche Adresse bestätigt werden konnte. Bitte direkt prüfen, ob Besuche oder Veranstaltungen an der jeweiligen Adresse möglich sind.',
    mapLocations: {
      track: { title: 'Track Emsdetten · Queertreff', place: 'Rheiner Straße 28 · Emsdetten' },
      greven: { title: 'Track Greven · Queertreff', place: 'Friedrich-Ebert-Straße 3 · Greven' },
      lengerich: { title: 'Queer Express · Lengerich', place: 'Bergstraße 16 · Lengerich' },
      massar: { title: 'Massar · Queere Jugendgruppe', place: 'Hochstraße 12 · Münster' },
      lambda: { title: 'Lambda Queeres Jugendzentrum', place: 'Sonnenburger Straße 69 · Berlin' },
      coc: { title: 'COC Amsterdam · Young & Out', place: 'Corantijnstraat 25 · Amsterdam' },
      ihlia: { title: 'IHLIA LGBTI Heritage', place: 'Oosterdokskade 143 · Amsterdam' },
      pride: { title: 'Thessaloniki Pride', place: 'Afentouli 7 · Thessaloniki' },
    },
    mapAlt: 'Abstrakte, nicht geografische Netzwerkillustration',
    mapNote: 'KONZEPTNETZWERK · NICHT MASSSTABSGETREU',
    regionList: 'REGIONALE AUSGANGSPUNKTE',
    areaCount: '05 REGIONEN',
    regionDisclaimer: 'Die Regionen sind redaktionelle Schwerpunkte. Konkrete Organisationen und Orte werden erst nach Prüfung aufgenommen.',
    directoryEyebrow: 'DAS PRIZMAA-VERZEICHNIS',
    directoryTitle: 'Finde, was',
    directoryAccent: 'dich bewegt.',
    directoryIntro: 'Ein sorgfältig geordneter Einstieg in Kultur, Begegnung und kreatives Leben.',
    categories: { All: 'Alle', Culture: 'Kultur', Community: 'Community', Wellbeing: 'Wohlbefinden', Events: 'Veranstaltungen', Opportunities: 'Möglichkeiten' },
    searchPlaceholder: 'Themen, Inhalte oder Orte suchen...',
    searchLabel: 'Verzeichnis durchsuchen',
    searchKey: 'SUCHEN',
    sourceLabel: 'OFFIZIELLE QUELLE',
    officialSite: 'Offizielle Website',
    noResults: 'Keine Einträge gefunden. Suche mit einem anderen Begriff oder wähle „Alle“.',
    checkedTitle: 'Anhand offizieller Quellen geprüft · Dezember 2026.',
    checkedText: 'Die Links führen zu den Websites der Organisationen. Öffnungszeiten, Programme und Altersregeln können sich ändern. Bitte bestätige die Angaben direkt vor einem Besuch. Ein Eintrag ist Information, keine Empfehlung.',
    aboutEyebrow: 'DIE IDEE HINTER PRIZMAA',
    aboutTitle: 'Mehr Sichtbarkeit.',
    aboutAccent: 'Mehr Möglichkeiten.',
    aboutText1: 'PRIZMAA bündelt unabhängige queere Kultur, kreative Arbeit, Community-Organisationen und Möglichkeiten in einer übersichtlichen Entdeckungsplattform.',
    aboutText2: 'PRIZMAA ist kein Datingdienst. Das Kulturportal hilft dabei, Orte zum Lernen, Gestalten, Mitmachen und Dazugehören zu entdecken.',
    collaboration: 'Über Zusammenarbeit sprechen',
    footerLine: 'ÜBER IDENTITÄT HINAUS. HIN ZU NEUEN MÖGLICHKEITEN.',
    footerRights: '© 2026 PRIZMAA · KULTUR & COMMUNITY',
    languageLabel: 'Sprache wählen',
    cards: {
      lambda: { title: 'Lambda Queeres Jugendzentrum', place: 'Berlin · 14–21 Jahre', detail: 'Offener Treff für queere Jugendliche und junge Erwachsene mit Gruppen, kreativen Aktivitäten, Beratung und offenen Angeboten.' },
      coc: { title: 'COC Amsterdam · Young & Out', place: 'Amsterdam · bis 18 Jahre', detail: 'Peer-Angebote und Treffen für junge LGBTQIA+-Menschen. Informationen zum nächsten Treffen stehen auf der offiziellen Seite.' },
      ihlia: { title: 'IHLIA LGBTI Heritage', place: 'Amsterdam · Kultur & Archiv', detail: 'LGBTQIA+-Geschichte, öffentlicher Ausstellungsraum, Bücher, Archivbestände sowie Gespräche und Workshops.' },
      track: { title: 'Track Emsdetten · Queertreff', place: 'Emsdetten · 14–25 Jahre', detail: 'Ein queerer Jugendtreff im Albert-Heitjans-Haus. Veröffentlichter Rhythmus: jeden 2. und 4. Mittwoch im Monat von 17:00 bis 20:00 Uhr; bitte vor dem Besuch auf Änderungen prüfen.' },
      greven: { title: 'Track Greven · Queertreff', place: 'Greven · Jugendtreff', detail: 'Ein lokaler Track-Jugendtreff im Kesselhaus. Laut veröffentlichtem Plan jeden 1. und 3. Montag im Monat von 18:00 bis 21:00 Uhr; bitte das aktuelle Programm vor dem Besuch bestätigen.' },
      lengerich: { title: 'Queer Express · Lengerich', place: 'Lengerich · 14–27 Jahre', detail: 'Ein offener queerer Jugendtreff im Jugendzentrum Lengerich, gemeinsam mit Track. Laut veröffentlichtem Plan jeden 2. und 4. Montag im Monat von 17:30 bis 20:30 Uhr; bitte Änderungen prüfen.' },
      massar: { title: 'Massar · Queere Jugendgruppe', place: 'Münster · junge Menschen mit Migrations-/Fluchterfahrung', detail: 'Eine offene Gruppe für queere junge Menschen mit Migrations- oder Fluchthintergrund, mit Treffen, gemeinsamen Aktivitäten und Unterstützung. Aktuelle Zeiten und Teilnahmebedingungen bitte direkt bei der AWO erfragen.' },
      pride: { title: 'Thessaloniki Pride', place: 'Thessaloniki · ganzjährig', detail: 'Organisation des jährlichen Pride sowie ganzjähriger Workshops, Schulungen, Ausstellungen und Kampagnen. Aktuelle Termine bitte offiziell prüfen.' },
      spod: { title: 'SPoD · Suna Sözer Community Centre', place: 'Istanbul · Community-Angebote', detail: 'Community-getragene Workshops, Treffen und Unterstützungsangebote. Teilnahmebedingungen können variieren; bitte das aktuelle Programm prüfen.' },
      kaos: { title: 'Kaos GL · Kultur & Bildung', place: 'Ankara · Aktivitäten in der Türkei', detail: 'Kulturforschung, Publikationen, Ausstellungen, Medienprojekte und Menschenrechtsbildung einer LGBTQIA+-Organisation aus Ankara.' },
    },
  },
  tr: {
    announcement: 'QUEER KÜLTÜR VE TOPLULUK KEŞİF PORTALI',
    topNote: 'BAĞIMSIZ · İNSAN ODAKLI · AVRUPA',
    nav: ['Keşfet', 'Bölgeler', 'Hakkında'],
    cta: 'Rehberi keşfet',
    heroEyebrow: 'KENDİ İNSANLARINI VE KÜLTÜRÜNÜ KEŞFET',
    heroTitle: 'Queer kültür.',
    heroAccent: 'Birbirimize daha yakın.',
    heroText: 'Avrupa ve Akdeniz genelinde bağımsız kültürü, kapsayıcı toplulukları, yaratıcı etkinlikleri ve fırsatları keşfet.',
    explore: 'Portalını keşfet',
    what: 'PRIZMAA nedir?',
    safeNote: 'Kültür, aidiyet ve daha güvenli keşif için tasarlandı — flört veya eşleştirme hizmeti değil.',
    artAlt: 'Birbirine bağlı kültürel toplulukları temsil eden soyut illüstrasyon',
    core: 'KENDİ\nALANINI\nBUL',
    artTags: ['KÜLTÜR', 'TOPLULUK', 'OLASILIKLAR'],
    artCaption: 'Birbirine bağlı bir kültür evreni',
    statsLabel: 'Portalın odak alanları',
    stats: ['Kültürü keşfet', 'Topluluğunu bul', 'Fırsatları keşfet', 'Algoritmalar değil, fikirler'],
    regionEyebrow: 'BÖLGEYE GÖRE KEŞFET',
    regionTitle: 'Daha geniş bir dünya,',
    regionAccent: 'sana daha yakın.',
    regionIntro: 'PRIZMAA, bölgesel queer kültür ve toplulukları bir araya getirir. Haritada yalnızca halka açık ziyaret adresi doğrulanabilen yerler işaretlenir.',
    mapTitle: 'YAYIMLANMIŞ VE DOĞRULANMIŞ ADRESLER',
    mapIntro: 'Haritada görmek için bir adres seç. İşaretler, kuruluşun veya güvenilir bir yerel kaynağın yayımladığı adresleri gösterir; adres bilgisi kendiliğinden ziyaret kabul edildiği anlamına gelmez.',
    mapOpen: 'Google Haritalar’da aç',
    mapPoints: 'DOĞRULANMIŞ ADRESLER',
    mapDisclaimer: 'Haritada yayımlanmış sekiz adres işaretlidir. SPoD ve Kaos GL rehberde yer almaya devam ediyor; ancak halka açık bir adres doğrulanamadığı için haritada gösterilmiyor. Ziyaret veya etkinliklerin ilgili adreste yapılıp yapılmadığını kuruluşla doğrudan kontrol et.',
    mapLocations: {
      track: { title: 'Track Emsdetten · Queertreff', place: 'Rheiner Straße 28 · Emsdetten' },
      greven: { title: 'Track Greven · Queertreff', place: 'Friedrich-Ebert-Straße 3 · Greven' },
      lengerich: { title: 'Queer Express · Lengerich', place: 'Bergstraße 16 · Lengerich' },
      massar: { title: 'Massar · Queere Jugendgruppe', place: 'Hochstraße 12 · Münster' },
      lambda: { title: 'Lambda Queeres Jugendzentrum', place: 'Sonnenburger Straße 69 · Berlin' },
      coc: { title: 'COC Amsterdam · Young & Out', place: 'Corantijnstraat 25 · Amsterdam' },
      ihlia: { title: 'IHLIA LGBTI Heritage', place: 'Oosterdokskade 143 · Amsterdam' },
      pride: { title: 'Thessaloniki Pride', place: 'Afentouli 7 · Selanik' },
    },
    mapAlt: 'Coğrafi olmayan soyut ağ illüstrasyonu',
    mapNote: 'KONSEPT AĞI · ÖLÇEKLİ DEĞİL',
    regionList: 'BÖLGESEL BAŞLANGIÇ NOKTALARI',
    areaCount: '05 BÖLGE',
    regionDisclaimer: 'Bölgeler editoryal odak alanlarıdır. Belirli kurum ve mekânlar yalnızca doğrulandıktan sonra eklenecektir.',
    directoryEyebrow: 'PRIZMAA REHBERİ',
    directoryTitle: 'Sana ilham',
    directoryAccent: 'verenleri bul.',
    directoryIntro: 'Kültür, topluluk ve yaratıcı yaşam için özenle düzenlenmiş bir keşif başlangıcı.',
    categories: { All: 'Tümü', Culture: 'Kültür', Community: 'Topluluk', Wellbeing: 'İyi oluş', Events: 'Etkinlikler', Opportunities: 'Fırsatlar' },
    searchPlaceholder: 'Konu, tema veya yer ara...',
    searchLabel: 'Rehberde ara',
    searchKey: 'ARA',
    sourceLabel: 'RESMÎ KAYNAK',
    officialSite: 'Resmî site',
    noResults: 'Aramana uygun kayıt bulunamadı. Başka bir kelime dene veya “Tümü”nü seç.',
    checkedTitle: 'Aralık 2026 · Resmî kaynaklar kontrol edildi.',
    checkedText: 'Bağlantılar kuruluşların kendi sitelerine gider. Açılış saatleri, programlar ve yaş koşulları değişebilir; katılmadan önce bilgileri doğrudan kuruluşla doğrula. Kayıtlar bilgilendirme amaçlıdır, onay anlamına gelmez.',
    aboutEyebrow: 'PRIZMAA’NIN ARKASINDAKİ FİKİR',
    aboutTitle: 'Daha fazla görünürlük.',
    aboutAccent: 'Daha fazla olasılık.',
    aboutText1: 'PRIZMAA; bağımsız queer kültürü, yaratıcı üretimi, topluluk kuruluşlarını ve fırsatları tek bir keşif deneyiminde buluşturur.',
    aboutText2: 'PRIZMAA bir flört hizmeti değildir. Öğrenmek, üretmek, katılmak ve ait hissetmek için kültürel alanları keşfetmeye yardımcı olan bir portaldır.',
    collaboration: 'İş birliğini konuşalım',
    footerLine: 'KİMLİĞİN ÖTESİNDE. YENİ OLASILIKLARA DOĞRU.',
    footerRights: '© 2026 PRIZMAA · KÜLTÜR VE TOPLULUK',
    languageLabel: 'Dil seç',
    cards: {
      lambda: { title: 'Lambda Queeres Jugendzentrum', place: 'Berlin · 14–21 yaş', detail: 'Queer gençler ve genç yetişkinler için açık gençlik merkezi; buluşmalar, gruplar, yaratıcı etkinlikler ve danışmanlık sunar.' },
      coc: { title: 'COC Amsterdam · Young & Out', place: 'Amsterdam · 18 yaşına kadar', detail: 'LGBTQIA+ gençler için akran öncülüğünde buluşmalar. Bir sonraki etkinliğin ayrıntılarını resmî sayfadan kontrol et.' },
      ihlia: { title: 'IHLIA LGBTI Heritage', place: 'Amsterdam · kültür ve arşiv', detail: 'LGBTQIA+ tarihi, halka açık sergi alanı, kitaplar, arşivler, söyleşiler ve atölyeler.' },
      track: { title: 'Track Emsdetten · Queertreff', place: 'Emsdetten · 14–25 yaş', detail: 'Albert-Heitjans-Haus’ta 14–25 yaş arası gençler için queer buluşması. Yayımlanan program: her ayın 2. ve 4. çarşambası 17.00–20.00; gitmeden önce değişiklikleri kontrol et.' },
      greven: { title: 'Track Greven · Queertreff', place: 'Greven · gençlik buluşması', detail: 'Kesselhaus’ta düzenlenen yerel Track gençlik buluşması. Yayımlanan programa göre her ayın 1. ve 3. pazartesi günü 18.00–21.00; gitmeden önce güncel programı doğrula.' },
      lengerich: { title: 'Queer Express · Lengerich', place: 'Lengerich · 14–27 yaş', detail: 'Track iş birliğiyle Jugendzentrum Lengerich’te düzenlenen açık queer gençlik buluşması. Yayımlanan programa göre her ayın 2. ve 4. pazartesi günü 17.30–20.30; değişiklikleri kontrol et.' },
      massar: { title: 'Massar · Queer gençlik grubu', place: 'Münster · göç veya mülteci geçmişi olan gençler', detail: 'Göç veya mülteci geçmişi olan queer gençler için buluşmalar, ortak etkinlikler ve destek sunan açık grup. Güncel saatleri ve katılım koşullarını AWO’dan doğrudan öğren.' },
      pride: { title: 'Thessaloniki Pride', place: 'Selanik · yıl boyunca', detail: 'Yıllık Pride etkinliğinin yanı sıra yıl boyunca atölyeler, eğitimler, sergiler ve kampanyalar düzenleyen topluluk kuruluşu. Güncel tarihleri resmî sayfadan kontrol et.' },
      spod: { title: 'SPoD · Suna Sözer Topluluk Merkezi', place: 'İstanbul · topluluk programı', detail: 'Topluluk odaklı atölyeler, buluşmalar ve destek çalışmaları. Katılım koşulları değişebilir; güncel programı doğrudan kontrol et.' },
      kaos: { title: 'Kaos GL · Kültür ve Eğitim', place: 'Ankara · Türkiye genelinde çalışmalar', detail: 'Ankara merkezli LGBTQIA+ kuruluşunun kültür araştırmaları, yayınları, sergileri, medya projeleri ve insan hakları eğitimleri.' },
    },
  },
} as const;

const filters: Section[] = ['All', 'Culture', 'Community', 'Wellbeing', 'Events', 'Opportunities'];

const mapLocations = [
  { id: 'track', address: 'Albert-Heitjans-Haus, Rheiner Straße 28, 48282 Emsdetten, Germany', url: 'https://www.queere-jugend-nrw.de/projekte/track-emsdetten' },
  { id: 'greven', address: 'Kesselhaus, Friedrich-Ebert-Straße 3, 48268 Greven, Germany', url: 'https://www.vse-nrw.de/der-vse/vse-muensterland/einrichtungen/muenster/track/standorte/' },
  { id: 'lengerich', address: 'Jugendzentrum Lengerich, Bergstraße 16, 49525 Lengerich, Germany', url: 'https://www.jz-lengerich.de/standard-titel-2/queer-express-1' },
  { id: 'massar', address: 'AWO Geschäftsstelle, Hochstraße 12, 48151 Münster, Germany', url: 'https://www.awo-msl-re.de/einrichtung/lsbti-jugendgruppe-massar' },
  { id: 'lambda', address: 'Sonnenburger Straße 69, 10437 Berlin, Germany', url: 'https://lambda-bb.de/ueber-lambda-bb/kontakt/' },
  { id: 'coc', address: 'Corantijn Community Center, Corantijnstraat 25, 1058 DB Amsterdam, Netherlands', url: 'https://www.cocamsterdam.nl/en/thema/jong-en-out/' },
  { id: 'ihlia', address: 'OBA Oosterdok, Oosterdokskade 143, 1011 DL Amsterdam, Netherlands', url: 'https://ihlia.nl/en/about-us/contact/' },
  { id: 'pride', address: 'Afentouli 7, 54630 Thessaloniki, Greece', url: 'https://thessalonikipride.com/contact/?lang=en' },
] as const;
type MapLocationId = typeof mapLocations[number]['id'];


export default function Home() {
  const [locale, setLocale] = useState<Locale>('en');
  const [localeReady, setLocaleReady] = useState(false);
  const [active, setActive] = useState<Section>('All');
  const [query, setQuery] = useState('');
  const [selectedMap, setSelectedMap] = useState<MapLocationId>('track');
  const t = copy[locale];

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('prizmaa-language');
      if (saved === 'en' || saved === 'de' || saved === 'tr') setLocale(saved);
    } catch {
      // The portal still works when browser storage is unavailable.
    }
    setLocaleReady(true);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    if (localeReady) {
      try {
        window.localStorage.setItem('prizmaa-language', locale);
      } catch {
        // Language selection remains available for the current visit.
      }
    }
  }, [locale, localeReady]);

  const activeMap = mapLocations.find((location) => location.id === selectedMap) ?? mapLocations[0];
  const mapEmbedUrl = 'https://maps.google.com/maps?q=' + encodeURIComponent(activeMap.address) + '&output=embed';
  const mapOpenUrl = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(activeMap.address);

  const visible = useMemo(() => entries.filter((entry) => {
    const matchesType = active === 'All' || entry.type === active;
    const card = t.cards[entry.id];
    const haystack = (card.title + ' ' + card.detail + ' ' + card.place + ' ' + t.categories[entry.type]).toLowerCase();
    return matchesType && haystack.includes(query.toLowerCase().trim());
  }), [active, query, t]);

  return (
    <main className="site-shell">
      <div className="announcement"><span className="live-dot" /> {t.announcement} <span className="announcement-right">{t.topNote}</span></div>
      <header className="topbar">
        <a className="brand" href="#" aria-label="PRIZMAA home"><span className="brand-mark">P</span><span>PRIZMAA<span className="brand-dot">.</span></span></a>
        <nav className="nav-links" aria-label="Main navigation">
          <a href="#discover">{t.nav[0]}</a><a href="#regions">{t.nav[1]}</a><a href="#about">{t.nav[2]}</a>
        </nav>
        <div className="topbar-actions">
          <div className="language-switch" role="group" aria-label={t.languageLabel}>
            {(['en', 'de', 'tr'] as Locale[]).map((language) => <button key={language} type="button" className={locale === language ? 'language-button active' : 'language-button'} aria-pressed={locale === language} onClick={() => setLocale(language)}>{language.toUpperCase()}</button>)}
          </div>
          <a className="header-cta" href="#directory">{t.cta} <span>↗</span></a>
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> {t.heroEyebrow}</div>
          <h1>{t.heroTitle}<br /><em>{t.heroAccent}</em></h1>
          <p className="hero-lede">{t.heroText}</p>
          <div className="hero-actions"><a className="button-primary" href="#directory">{t.explore} <span>↗</span></a><a className="button-quiet" href="#about">{t.what} <span>↓</span></a></div>
          <div className="hero-footnote"><span className="tiny-star">✳</span> {t.safeNote}</div>
        </div>
        <div className="hero-art" aria-label={t.artAlt}>
          <div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" /><div className="art-orbit orbit-three" />
          <div className="art-core"><span className="core-symbol">P</span><span className="core-label">{t.core.split('\n').map((line) => <span key={line}>{line}<br /></span>)}</span></div>
          <span className="art-tag tag-one">{t.artTags[0]} <b>✳</b></span><span className="art-tag tag-two">{t.artTags[1]} <b>◎</b></span><span className="art-tag tag-three">{t.artTags[2]} <b>↗</b></span>
          <span className="art-caption">{t.artCaption}</span>
        </div>
      </section>

      <section className="stats-strip" aria-label={t.statsLabel}>
        {t.stats.map((stat, index) => <div key={stat}><strong>0{index + 1}</strong><span>{stat}</span></div>)}
      </section>

      <section className="region-section" id="regions">
        <div className="section-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> {t.regionEyebrow}</div><h2>{t.regionTitle}<br /><em>{t.regionAccent}</em></h2></div><p>{t.regionIntro}</p></div>
        <div className="region-board real-map-board">
          <div className="live-map-panel">
            <div className="map-panel-heading">
              <span>{t.mapTitle}</span>
              <a href={mapOpenUrl} target="_blank" rel="noopener noreferrer">{t.mapOpen} ↗</a>
            </div>
            <iframe
              className="map-embed"
              src={mapEmbedUrl}
              title={t.mapLocations[selectedMap].title + ' — map'}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
            <p className="map-panel-note">{t.mapIntro}</p>
          </div>
          <div className="region-list">
            <div className="region-list-top"><span>{t.mapPoints}</span><span>05</span></div>
            {mapLocations.map((location, index) => (
              <button
                className={selectedMap === location.id ? 'region-row map-location-row selected' : 'region-row map-location-row'}
                type="button"
                key={location.id}
                aria-pressed={selectedMap === location.id}
                onClick={() => setSelectedMap(location.id)}
              >
                <span className="region-index">0{index + 1}</span>
                <span className="map-location-copy">
                  <strong>{t.mapLocations[location.id].title}</strong>
                  <small>{t.mapLocations[location.id].place}</small>
                </span>
                <span className="region-arrow">↗</span>
              </button>
            ))}
            <p className="region-disclaimer">{t.mapDisclaimer}</p>
          </div>
        </div>
      </section>

      <section className="directory-section" id="discover">
        <div className="section-heading directory-heading" id="directory"><div><div className="eyebrow"><span className="eyebrow-line" /> {t.directoryEyebrow}</div><h2>{t.directoryTitle} <em>{t.directoryAccent}</em></h2></div><p>{t.directoryIntro}</p></div>
        <div className="directory-controls">
          <div className="filter-tabs" role="group" aria-label={t.directoryEyebrow}>
            {filters.map((filter) => <button key={filter} type="button" className={active === filter ? 'filter-tab active' : 'filter-tab'} aria-pressed={active === filter} onClick={() => setActive(filter)}>{t.categories[filter]}</button>)}
          </div>
          <label className="search-box"><span>⌕</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.searchPlaceholder} aria-label={t.searchLabel} /><kbd>{t.searchKey}</kbd></label>
        </div>
        <div className="directory-grid">
          {visible.map((entry) => {
            const card = t.cards[entry.id];
            return <article className="directory-card" key={entry.id}>
              <div className={'card-icon ' + entry.tone}>{entry.icon}</div><div className="card-meta"><span>{t.categories[entry.type].toUpperCase()}</span><span>{t.sourceLabel}</span></div>
              <h3>{card.title}</h3><p>{card.detail}</p><div className="card-bottom"><span>{card.place}</span><a className="card-source-link" href={entry.url} target="_blank" rel="noopener noreferrer">{t.officialSite} ↗</a></div>
            </article>;
          })}
          {visible.length === 0 && <div className="empty-state">{t.noResults}</div>}
        </div>
        <div className="directory-note"><span className="note-icon">✳</span><p><strong>{t.checkedTitle}</strong> {t.checkedText}</p></div>
      </section>

      <section className="about-section" id="about">
        <div className="about-stamp">P<span>✳</span></div><div><div className="eyebrow"><span className="eyebrow-line" /> {t.aboutEyebrow}</div><h2>{t.aboutTitle}<br /><em>{t.aboutAccent}</em></h2></div>
        <div className="about-copy"><p>{t.aboutText1}</p><p>{t.aboutText2}</p><a href="#directory" className="text-link">{t.collaboration} <span>↗</span></a></div>
      </section>

      <footer className="footer"><a className="brand footer-brand" href="#"><span className="brand-mark">P</span><span>PRIZMAA<span className="brand-dot">.</span></span></a><span>{t.footerLine}</span><span>{t.footerRights}</span></footer>
    </main>
  );
}
