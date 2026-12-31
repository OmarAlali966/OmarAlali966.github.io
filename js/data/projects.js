/* ============================================================
   PROJECTS DATA
   ------------------------------------------------------------
   HOW TO ADD A NEW PROJECT:
   1. Copy an object from FEATURED_PROJECTS or FUTURE_PROJECTS.
   2. Fill in the fields \u2014 the Projects, Project Detail, and
      Security Lab pages render automatically from this file.
   ============================================================ */

const FEATURED_PROJECTS = [
   {
      id: "spanish-dominoes",
      name: "Spanish Dominoes",
      tagline: "A free Spanish course in 28 short lessons, one per domino tile, with accounts that keep your progress on every device.",
      status: "Completed",
      detailPage: "project-spanish-dominoes.html",
      liveUrl: "https://omaralali.com/spanish-dominoes.html",
      problem: "Most beginner courses let you reread and tap through, so new words fade within days, and it is never clear what to study next.",
      solution: "One button always leads to the right next step. Each lesson teaches 8 words, 1 rule, 4 sentences and 1 conversation, and reviews return just before you would forget them.",
      overview: "Spanish Dominoes is a Latin American Spanish course for beginners, set in a 3D courtyard. Every finished lesson lays one tile of a double-six domino set. Anyone can start without an account, and signing up keeps what they have already learned.",
      architecture: "A vanilla JavaScript front end runs the lessons and saves every answer in the browser first, so it keeps working if the connection drops. The FSRS algorithm schedules reviews and Three.js draws the courtyard. Accounts and progress go through a Vercel serverless function (/api/spanish) backed by Upstash Redis, and progress from different devices is merged.",
      technologies: ["JavaScript (Vanilla)", "Three.js", "FSRS spaced repetition", "Vercel Serverless Functions", "Upstash Redis", "ElevenLabs voice"],
      features: [
        "28 lessons, 224 words, and a recording for every word and sentence",
        "Spaced repetition that schedules each word, rule and sentence separately",
        "Listening, sentence building, typing and conversation exercises",
        "Accounts with no email needed, a recovery code, and full account deletion",
        "Progress that follows you between phone and computer"
      ],
      skillsDemonstrated: ["Password hashing with salted scrypt", "Session tokens stored only as hashes", "Rate limiting on login, sign-up and password reset", "CORS allowlisting", "Collecting as little personal data as possible"],
      screenshots: [
        { id: "shot-1", caption: "Spanish Dominoes home, with the 3D courtyard", src: "assets/projects/spanish-dominoes/home.jpg" },
        { id: "shot-2", caption: "Flashcard decks", src: "assets/projects/spanish-dominoes/flashcards.jpg" }
      ],
      lessonsLearned: [
        "The page and its API are on different domains, where browsers block login cookies, so sessions use a token in the Authorization header instead.",
        "Saving in the browser first and syncing afterwards means a dropped connection never loses an answer.",
        "Not asking for an email means less personal data to protect, but it needs another way back in, so each account gets a one-time recovery code."
      ]
   },
   {
      id: "scam-checker",
      name: "Scam Checker",
      tagline: "A free tool that tells people if a link, email, text message or screenshot is a scam, with a risk score and the exact reasons.",
      status: "Completed",
      detailPage: "scam-check.html",
      liveUrl: "https://omaralali.com/scam-check.html",
      role: "Designed and built the detection engine, the serverless API and the front end.",
      problem: "Phishing links, fake toll and delivery texts, and spoofed emails keep getting more convincing, and most people have no quick way to check one before they click.",
      solution: "Paste anything suspicious, or drop a screenshot, and get a clear verdict backed by real evidence: domain age, look-alike spelling, live page behavior, email authentication results and phishing blocklists.",
      overview: "Scam Checker is a public, no-account security tool. It uses no AI. Every verdict comes from transparent rules plus live threat-intelligence lookups, and the page lists exactly which checks ran and what they found. Nothing the user pastes is stored.",
      architecture: "A vanilla HTML, CSS and JavaScript front end sends the text to a Vercel serverless function (/api/scam-check). The engine extracts and refangs links, then runs checks in parallel: look-alike and homoglyph detection against 50+ commonly impersonated brands, RDAP domain age via the IANA bootstrap registry, DNS-over-HTTPS (A, MX, SPF, DMARC), an SSRF-guarded live page fetch that follows redirects and inspects login forms, and the OpenPhish feed, with optional Google Safe Browsing, VirusTotal and URLhaus. Emails get SPF/DKIM/DMARC parsing, display-name spoofing and Reply-To checks. Screenshots are read on the user's device with Tesseract.js OCR, so images never leave the browser.",
      technologies: ["JavaScript (Vanilla)", "Vercel Serverless Functions", "RDAP / DNS over HTTPS", "OpenPhish", "Tesseract.js OCR", "Google Safe Browsing / VirusTotal APIs"],
      features: [
        "Checks links, full emails, text messages and screenshots",
        "Risk score from 0 to 100 with every reason listed",
        "Look-alike domain, punycode and brand impersonation detection",
        "Domain age, DNS and email authentication (SPF, DKIM, DMARC) checks",
        "Safe live page fetch with redirect following and fake login detection",
        "25+ scam-wording patterns, including Arabic scam phrases",
        "No AI, no account, nothing stored"
      ],
      skillsDemonstrated: ["Phishing analysis", "Email authentication (SPF, DKIM, DMARC)", "Threat intelligence and IOC lookups", "SSRF prevention", "Secure serverless API design", "Front-end UI/UX"],
      screenshots: [
        { id: "shot-1", caption: "A fake USPS text read from a screenshot and scored 96 / Likely Scam", src: "assets/projects/scam-checker/scam-checker-result.jpg" }
      ],
      lessonsLearned: [
        "A single red flag is rarely proof, so the engine combines many weighted signals and shows its reasoning instead of a bare yes or no.",
        "Fetching user-supplied URLs on a server is an SSRF risk; every hop is checked against private and cloud-metadata IP ranges.",
        "Big brands own look-alike domains through brand-protection registrars, so registrar data helps avoid false alarms."
      ]
   },
   {
      id: "porchlight",
            name: "PorchLight",
      tagline: "A restaurant discovery web app that finds real tables nearby based on ZIP code and budget.",
          status: "Completed",
          detailPage: "project-porchlight.html",
          liveUrl: "https://porchlight-lime.vercel.app",
          role: "Designed and developed the application from concept to implementation.",
          problem: "Deciding where to eat nearby usually means bouncing between several apps and manually cross-checking location, price, and hours before landing on a choice.",
          solution: "A single-purpose search flow that asks for only a ZIP code and a budget per person, then returns real nearby restaurants that match - no account, no filters to configure, no back-and-forth.",
          overview: "PorchLight is a personal business-idea project: a fast, no-account restaurant discovery tool. Enter a ZIP code and a budget tier, and it surfaces real restaurants nearby that fit, pulling live data so results stay current.",
          architecture: "A lightweight vanilla HTML, CSS, and JavaScript front end handles the search form, budget tiers, and results rendering, while a Vercel-hosted serverless API layer (/api/search and /api/photo) queries the Google Places API for nearby restaurants and proxies their photos, keeping API keys off the client. The interface is fully localized in English, Spanish, and Arabic, with automatic right-to-left layout for Arabic.",
          technologies: ["HTML5", "CSS3", "JavaScript (Vanilla)", "Google Places API", "Vercel Serverless Functions", "Vercel Hosting", "Google Fonts"],
          languages: ["English", "Spanish", "Arabic (RTL)"],
          features: [
            "Search restaurants using ZIP code",
            "Budget-based filtering across four price tiers",
            "Fast and intuitive interface",
            "Responsive, modern UI",
            "Multilingual support (English, Spanish, Arabic)",
            "Mobile-friendly, fully responsive design"
          ],
          skillsDemonstrated: ["Front-end UI/UX design", "API integration (Google Places)", "Serverless backend development", "Internationalization and RTL layout", "Responsive, mobile-first design", "Deployment on Vercel"],
          screenshots: [
            { id: "shot-1", caption: "PorchLight home - ZIP code and budget search", src: "assets/projects/porchlight/porchlight-home.png" },
            { id: "shot-2", caption: "Search results - nearby restaurants matching budget", src: "assets/projects/porchlight/porchlight-results.png" },
            { id: "shot-3", caption: "Spanish language interface", src: "assets/projects/porchlight/porchlight-spanish.png" },
            { id: "shot-4", caption: "Arabic interface with right-to-left layout", src: "assets/projects/porchlight/porchlight-arabic-rtl.png" }
          ],
          lessonsLearned: [
            "Narrowing the input to just a ZIP code and a budget removes decision fatigue and gets users to results faster than filter-heavy apps.",
            "Proxying third-party API calls through serverless functions keeps API keys secure while still serving live data.",
            "Building full right-to-left support from the start made the Arabic experience feel native rather than mirrored."
          ]
   }
   ];

const FUTURE_PROJECTS = [
   {
          id: "sentinel-soc-lab",
          name: "Microsoft Sentinel SOC Lab",
          tagline: "A simulated SOC environment built around Microsoft Sentinel.",
          status: "Planned",
          summary: "A future lab focused on Sentinel analytics rules, workbooks, and end-to-end alert triage in a simulated SOC environment."
   },
   {
          id: "azure-security-lab",
          name: "Azure Security Lab",
          tagline: "Applying cloud security fundamentals within Microsoft Azure.",
          status: "Planned",
          summary: "A future lab exploring Azure identity, network security, and Defender for Cloud, mirroring the AWS platform's approach."
   },
   {
          id: "threat-hunting-lab",
          name: "Threat Hunting Lab",
          tagline: "Proactive, hypothesis-driven threat hunting exercises.",
          status: "Planned",
          summary: "A future lab practicing hypothesis-driven threat hunting using KQL and MITRE ATT&CK-mapped scenarios."
   },
   {
          id: "detection-engineering-lab",
          name: "Detection Engineering Lab",
          tagline: "Building and tuning custom detection rules.",
          status: "Planned",
          summary: "A future lab focused on writing, testing, and tuning custom detection content to reduce false positives."
   },
   {
          id: "active-directory-lab",
          name: "Active Directory Lab",
          tagline: "Hardening and attacking a simulated AD environment.",
          status: "Planned",
          summary: "A future lab covering AD hardening, common attack paths, and detection strategies in a controlled lab environment."
   },
   {
          id: "cloud-incident-response-lab",
          name: "Cloud Incident Response Lab",
          tagline: "End-to-end incident response in a cloud environment.",
          status: "Planned",
          summary: "A future lab simulating a full incident response lifecycle in the cloud, from detection through containment and lessons learned."
   }
   ];
