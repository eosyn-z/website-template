# Personal Portfolio & Knowledge Base

A fast, customizable personal website template with knowledge management features. No frameworks, just vanilla HTML/CSS/JS with a Node.js build system.

**Perfect for:** Developers, researchers, students, digital gardeners, anyone who wants a personal site!

## Documentation

**New here?** [QUICKSTART.md](QUICKSTART.md) - Get running in 5 minutes

**Full docs:** [docs/README.md](docs/README.md) - Complete guide

## Quick Start (For Developers)

```bash
npm install          # Install dependencies
npm run build        # Build manifest and gallery
npx serve .          # Serve locally at http://localhost:3000
```

## Easy Customization (No Coding!)

Everything is configured in `config/settings.txt`:

- Change site title, tagline, theme
- Toggle features on/off (desktop mode, galleries, etc.)
- Add nature gallery images (just paste URLs)
- Add Discord presence integration

See [docs/README.md](docs/README.md) for detailed instructions.

## Architecture

**Build Time:** `content/*.md` → `build.js` → `manifest.json`
**Runtime:** Browser loads `manifest.json`, displays pre-computed data

## Features

- ✅ Build-time citation system (arXiv, PubMed, nLab, DOI)
- ✅ Wiki-style backlinks `[[Article Name]]`
- ✅ Knowledge graph (pre-computed nodes/links)
- ✅ Full-text search with relevance scoring
- ✅ Notes system with edit history
- ✅ 5 themes (Dracula, Light, Nord, Monokai, Alice)
- ✅ Terminal interface
- ✅ GitHub Actions auto-build

## Frontmatter

See [docs/TEMPLATES.md](docs/TEMPLATES.md) for complete schema.

```yaml
---
title: "Article Title"
date: 2025-10-16
tags: [ai, math]
sources:
  - url: https://arxiv.org/abs/2301.00001
    title: "Paper Title"
    type: arxiv
    authors: ["Author 1", "Author 2"]
    year: 2023
---
```

## Wiki Links

Use `[[Article Title]]` to link between articles. Backlinks auto-computed.

## Themes

**Switching:** Dropdown in header or terminal command `theme alice`
**Custom themes:** See [docs/TEMPLATES.md](docs/TEMPLATES.md)

## API

```javascript
// Citations
getCitationsForPage(section, slug)
getCitationStats()
getPagesCitingSource(type, id)

// Knowledge Graph
getKnowledgeGraph()
getBacklinksForPage(section, slug)

// Search
searchArticles(query)
```

## Terminal Commands

```bash
help           # Show commands
theme          # Show current theme
theme [name]   # Switch theme
alice          # Quick switch to Alice
p, t, l, r     # Navigate sections
clear          # Clear terminal
status         # Show stats
```

## Deployment

### GitHub Pages (Recommended - Auto-Deploy)

1. **Create GitHub repository**
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/yourusername/yourrepo.git
   git push -u origin main
   ```

2. **Enable GitHub Pages**
   - Go to repository Settings > Pages
   - Source: GitHub Actions
   - Done! The included workflow auto-builds on every push

3. **Your site will be live at:**
   `https://yourusername.github.io/yourrepo/`

### Manual Deploy (Netlify/Vercel)

- Build command: `npm run build`
- Publish directory: `.` (root)
- Auto-deploys on git push when connected

## Configuration

**Content folders:** Edit `build.js` CONFIG
**Discord presence:** Edit `settings.txt`
**Themes:** Edit `themes.js`

## Troubleshooting

**Build fails:** `rm -rf node_modules && npm install && npm run build`
**Citations not showing:** Check frontmatter YAML, verify build succeeded
**Theme not applying:** Clear browser cache, check localStorage enabled

## Project Structure

```
├── content/          # Your markdown content
│   ├── projects/
│   ├── thoughts/
│   ├── learning/
│   └── resources/
├── docs/            # Documentation
│   ├── README.md        # Complete guide
│   └── TEMPLATES.md     # Content templates
├── gallery/         # Images
│   ├── art/         # Local art images
│   └── images.json  # Generated gallery data
├── games/           # Game scripts
├── pages/           # Additional HTML pages
├── config/          # Configuration
│   ├── settings.txt     # Main config
│   └── motd.txt         # Message of the day
├── build.js         # Build script (Node.js)
├── themes.js        # Theme system
├── script.js        # Main runtime
└── manifest.json    # Generated metadata

---

**No frameworks • Pure performance • Open source**
