# Q-QUEST

**Quantum computing, made visible.**

Q-QUEST is an interactive, beginner-friendly quantum computing learning environment. It pairs a visually rich, animated website with a browser-based quantum circuit workbench so learners can explore gates, circuits, state vectors, probabilities, and the mathematics behind quantum operations.

> **Project status:** Actively developed. This README describes features present in the repository; additional ideas in the design specifications are not necessarily implemented.

## Motivation

Q-Quest grew out of my own experience learning quantum computing through circuits, mathematics and Qiskit. I wanted a place where learners could connect the abstract operations to visible changes in quantum states and measurement results, without needing to configure a Python environment for every experiment.

The browser simulator is implemented in TypeScript; Qiskit is part of the learning and export workflow, not the execution engine in the browser.

**Project website:** [Q-Quest](https://project-q-quest.vercel.app/)

## Explore the application

| Route | What you'll find |
| --- | --- |
| `/` | Cinematic landing experience |
| `/loading` | Animated transition into the main site, with a Skip button |
| `/home` | Interactive homepage, 3D visuals, and exploration links |
| `/sandbox/circuit` | Quantum circuit builder and simulator |
| `/sandbox/research` | Quantum learning resources sourced from *Beyond the Bit* |
| `/about` | Project and creator information |
| `/website-resources` | Project source, copyright, permission, and privacy information |

## Current features

### Quantum circuit playground
- Place gates into an editable multi-qubit circuit using the gate library and canvas.
- Explore essential, phase, rotation, controlled, interaction, and utility operations.
- Simulate circuits locally and sample measurement outcomes, including circuits that keep using a qubit after it has been measured.
- Inspect a selected qubit's Bloch-vector coordinates, measurement probabilities, gate matrices, and circuit evolution.
- Generate and copy OpenQASM 3 text from a circuit.
- Use sample circuits, the guided interface tour, and editing controls.
- Download a ZIP containing the circuit PNG, OpenQASM 3, JSON, and Qiskit Python code. Restore the last saved draft in the browser or import its JSON file.
- See clear popup messages when the workbench reaches its qubit, gate, or timeline limits.

The simulator is educational software running in the browser, **not a connection to a physical quantum processor**. It should not be represented as a general-purpose or noise-aware quantum computer.

### Website and learning resources
- Cinematic transitions, a clear opening scroll cue, scrolling interactions, 3D scenes, and motion effects.
- Responsive pages and a configurable theme in supported sections.
- Research resources that retrieve recent posts from the [Beyond the Bit](https://beyond-the-bit.hashnode.dev/) RSS feed. Feed availability and external images depend on the external source.
- An About page and links to the source repository.
- A sitemap, `robots.txt`, and preview cards for shared links.

## Tech stack

| Area | Technology |
| --- | --- |
| Application | Next.js 16 (App Router), React 19, TypeScript |
| Styles | Tailwind CSS, CSS Modules |
| Motion | GSAP, Lenis |
| 3D | Three.js |
| Quantum logic | Custom TypeScript simulation: state vectors, and density matrices after a mid-circuit measurement |
| Visitor statistics | Vercel Web Analytics |
| Quality checks | TypeScript, oxlint, Node.js test runner |
| Package manager | npm (`package-lock.json`) |

See [package.json](package.json) for ranges and runtime and development declarations, and [package-lock.json](package-lock.json) for the complete resolved graph. For example, Next.js ^16.4.6 resolves to 16.4.6, oxlint ^1.25.0 resolves to 1.94.0, and TypeScript ^5 resolves to 5.9.3. React and React DOM are pinned directly at 19.2.8. [Circuit export](app/sandbox/circuit/circuit-export.ts) uses JSZip. The repository does not currently declare a database or external authentication service in `package.json`. Browser-saved circuits remain local to that browser unless exported.

## Getting started

### Prerequisites
- Node.js 22.12+ on a supported release line for the application and quality checks. The lockfile records Node >=20.9 for Next.js and ^20.19.0 or >=22.12.0 for oxlint.
- npm

### Installation

```bash
git clone https://github.com/Akash-Kishore/Q-Quest.git
cd Q-Quest
npm ci
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000).

### Production build

```bash
npm run build
npm run start
```

### Quality checks

```bash
npm run typecheck
npm run lint
npm run test:quantum
```

These commands are defined in [package.json](package.json). The test command uses Node’s TypeScript stripping support.

## Repository map

```text
app/
  page.tsx                 # Landing page
  loading/                 # Animated loading experience
  home/                    # Homepage and interactive scenes
  sandbox/
    circuit/
      CircuitComposer.tsx  # Circuit workbench UI
      quantum.ts           # Quantum operations / simulation
      quantum.test.ts      # Simulator tests
      circuit-export.ts    # Circuit PNG and Qiskit export
      error.tsx            # Recovery page if the workbench fails
    research/              # Learning resource feed
  about/                   # Project / creator
  website-resources/       # Source, copyright and privacy
  site.ts                  # Public address of the site
  robots.ts, sitemap.ts    # Search engine files
  opengraph-image.tsx      # Preview image for shared links
components/                # Shared UI and visual components
public/                    # Static assets
Designs/                   # Design references
Images/                    # Design imagery
Notes and Other Resources/ # Project planning and specifications
```

The `Prompts/` directory contains development/design material and is not required as an application route.

## Deployment

**Recommended for this Next.js app: [Vercel](https://vercel.com/new)**, which supports Next.js, server-side rendering/revalidation, and GitHub-based automatic deployments.

1. Sign in to Vercel with GitHub.
2. Import [Akash-Kishore/Q-Quest](https://github.com/Akash-Kishore/Q-Quest).
3. Choose the `main` branch and the repository root (`./`).
4. Keep the automatically detected **Next.js** framework preset.
5. Use the default build settings (`npm run build`) and deploy.
6. After deployment, verify the landing page, circuit workbench, and RSS-backed research section.

The research route uses Next.js server-side data fetching with revalidation, so **do not switch to a static export without checking that feature**. Vercel's Hobby plan is free for qualifying **personal, non-commercial** projects, subject to usage limits. Other use cases may need a different plan or host.

The project website is linked above; deployment behavior may differ from the current repository snapshot.

## Development notes

- The circuit simulator is implemented in `app/sandbox/circuit/quantum.ts`; its tests live alongside it.
- The [research page](app/sandbox/research/page.tsx) reads [the Beyond the Bit RSS feed](https://beyond-the-bit.hashnode.dev/rss.xml). If it cannot fetch the feed, it links to the publication. The [root layout](app/layout.tsx) loads fonts and symbols from Google Fonts and Fontshare. See [Third-Party Notices](THIRD_PARTY_NOTICES.md) for the font families, external imagery, prototype and unused starter assets, and outstanding provenance.
- The sitemap and preview cards use the address in `app/site.ts`. Change it there if the site moves.
- `next.config.ts` includes image-host allowlisting for remote imagery and a local development origin.
- Protect secrets: use environment variables for future integrations and never commit `.env` credentials.
- The Phase 2 document under `Notes and Other Resources/` is a **design roadmap**, not a guarantee that AI tutors, cloud persistence, or every proposed export format is already available.

## Contributing

Issues and pull requests are welcome. For a code change, create a branch, keep the change focused, and run the quality checks above before submitting a PR. Explain any impact on simulator correctness, accessibility, or performance.

## Copyright and licensing

Copyright © 2026 Akash Kishore. Q-Quest's eligible original source code, documentation, visual materials, and written content are proprietary and all rights are reserved, subject to applicable statutory rights, third-party licenses, and any express written permissions. Public source availability does not grant a general right to copy, modify, redistribute, sublicense, or commercially exploit the project.

See the project [copyright notice](COPYRIGHT.md), [proprietary license](LICENSE), [ownership notice](NOTICE.md), [third-party notices](THIRD_PARTY_NOTICES.md), and [IP policy](docs/IP_POLICY.md). These notices are not a government copyright registration and do not claim protection over ideas, methods, ordinary functionality, or the Q-Quest name by itself.

## Creator

Developed by [Akash Kishore](https://github.com/Akash-Kishore).

- [Beyond the Bit](https://beyond-the-bit.hashnode.dev/)
- [LinkedIn](https://www.linkedin.com/in/akashkishore/)

---

*Q-QUEST — learn quantum computing by seeing, building, and experimenting.*
