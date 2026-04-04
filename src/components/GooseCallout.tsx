export default function GooseCallout({
  children,
  author = "Chief Gander",
}: {
  children: React.ReactNode;
  author?: string;
}) {
  return (
    <div className="relative bg-surface-container-lowest p-6 rounded-xl shadow-lg border border-outline-variant/10 rotate-1">
      <div className="flex gap-4 items-start">
        <div className="w-12 h-12 flex-shrink-0 bg-primary-container rounded-full flex items-center justify-center">
          <span className="material-symbols-outlined text-on-primary-container text-3xl">
            lightbulb
          </span>
        </div>
        <div>
          <p className="font-[family-name:var(--font-headline)] font-bold text-on-surface mb-1">
            {author}
          </p>
          <div className="text-sm text-on-surface-variant font-[family-name:var(--font-body)] leading-relaxed">
            {children}
          </div>
        </div>
      </div>
      <div className="absolute -bottom-3 left-10 w-6 h-6 bg-surface-container-lowest border-r border-b border-outline-variant/10 transform rotate-45" />
    </div>
  );
}
