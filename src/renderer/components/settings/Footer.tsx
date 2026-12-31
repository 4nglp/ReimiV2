import { GitHubLogo } from '../ui/icons';

/** Who made the app, at the very end */
export default function Footer() {
  return (
    <footer className="mt-14 flex justify-center">
      <a
        href="https://github.com/4nglp"
        target="_blank"
        rel="noreferrer"
        title="4nglp on GitHub"
        className="group flex flex-col items-center gap-2.5 rounded-lg px-4 py-3 text-sm text-muted"
      >
        <GitHubLogo
          aria-hidden
          className="h-7 w-7 text-ink/75 transition-colors group-hover:text-ink"
        />
        <span>
          Developed by <span className="font-medium text-ink">4nglp</span>
        </span>
      </a>
    </footer>
  );
}
