# GitHub Pages deployment check

## Verdict

GitHub Pages is suitable for the current prototype.

The app is a static Vite build, the generated `dist` directory is small, and the prepared datasets are only a few megabytes. No backend, database, authentication, or server-side routing is required for P0/P1.

## Current local verification

- `npm run build` succeeds.
- Build output: `dist/`.
- Local build size observed: about 2.8 MB.
- Prepared datasets observed: about 2.5 MB in `public/datasets`.
- No individual published dataset is close to GitHub's 100 MiB file limit.

## GitHub requirements

Use GitHub Pages with GitHub Actions:

1. Push this repository to GitHub.
2. In repository settings, open `Settings > Pages`.
3. Under `Build and deployment`, set `Source` to `GitHub Actions`.
4. Push to `main` or `master`.
5. The workflow in `.github/workflows/pages.yml` builds the app and deploys `dist`.

## Important Vite note

`vite.config.ts` currently uses `base: "./"`, which makes asset URLs relative and works for both root Pages sites and project Pages sites. If we later add client-side routing with deep URLs, revisit this and set the base explicitly to the repository path.

## Official references

- GitHub Pages limits: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
- GitHub Pages publishing sources: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- Vite static deployment guide: https://vite.dev/guide/static-deploy
