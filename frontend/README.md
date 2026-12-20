# Frontend (`career-hub`)

React 18 + Vite + strict TypeScript + Tailwind CSS + TanStack Query interface for editing the master career profile, curating target CV views, inspecting quality alerts and `profile.json`, and syncing updates to LinkedIn and GitHub.

## Structure

- `src/api/`: Strict TypeScript models (`types.ts`) and typed HTTP client (`client.ts`).
- `src/components/`: Reusable accessible controls (`Badge`, `Modal`, `SkillTagInput`, `Toast`, `ThemeToggle`).
- `src/pages/`: `ProfileEditor`, `ViewBuilder`, `PreviewPane`, and `SyncCenter`.
- `src/index.css`: `SVN11X/standards` CSS design tokens (light and dark themes, focus rings, reduced motion).

## Commands

```powershell
npm install
npm run dev
npm run build
```
