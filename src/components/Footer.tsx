// About strip at the bottom of every screen: who built this, and where to find the code.
// TODO(Chase): fill these in before sharing the link.
const ABOUT = {
  name: "Chase [Lastname]",
  linkedInUrl: "https://www.linkedin.com/in/YOUR-PROFILE",
  githubUrl: "https://github.com/YOUR-USERNAME/northstar-demo",
};

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <p>
          Built by <span className="font-medium text-slate-700">{ABOUT.name}</span> with Claude Code.
          Northstar Health Plan is fictional; all data is synthetic.
        </p>
        <nav className="flex gap-4">
          <a href={ABOUT.linkedInUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-600 hover:text-brand-700">
            LinkedIn
          </a>
          <a href={ABOUT.githubUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-600 hover:text-brand-700">
            GitHub repo
          </a>
        </nav>
      </div>
    </footer>
  );
}
