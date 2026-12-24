import { Plus, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { Skill } from "../api/types";
import { skillCategoryLabel } from "../content/skill-categories";

interface SkillTagInputProps {
  catalog: Skill[];
  selectedNames: string[];
  onChange: (nextNames: string[]) => void;
  placeholder?: string;
  id?: string;
}

export function SkillTagInput({
  catalog,
  selectedNames,
  onChange,
  placeholder = "Agregar skill (escribe para buscar o crear)...",
  id,
}: SkillTagInputProps) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);

  const selectedLower = useMemo(
    () => new Set(selectedNames.map((n) => n.toLowerCase())),
    [selectedNames],
  );

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog
      .filter((skill) => !selectedLower.has(skill.name.toLowerCase()))
      .filter((skill) => {
        if (!q) return true;
        return (
          skill.name.toLowerCase().includes(q) ||
          skill.aliases.some((alias) => alias.toLowerCase().includes(q))
        );
      })
      .slice(0, 8);
  }, [catalog, query, selectedLower]);

  const trimmedQuery = query.trim();
  const exactExistsInSelected = selectedLower.has(trimmedQuery.toLowerCase());
  const exactInCatalog = catalog.find(
    (s) => s.name.toLowerCase() === trimmedQuery.toLowerCase(),
  );

  const addSkillName = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    if (selectedLower.has(clean.toLowerCase())) return;
    onChange([...selectedNames, clean]);
    setQuery("");
    setIsOpen(false);
  };

  const removeSkillName = (name: string) => {
    onChange(selectedNames.filter((n) => n.toLowerCase() !== name.toLowerCase()));
  };

  return (
    <div className="relative">
      <div className="flex min-h-[var(--target-min)] flex-wrap items-center gap-1.5 rounded-[var(--radius-s)] border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/25">
        {selectedNames.map((name) => (
          <span
            key={name}
            className="inline-flex items-center gap-1 rounded-[var(--radius-s)] border border-[var(--line)] bg-[var(--surface-subtle)] px-2 py-0.5 text-xs font-medium text-[var(--ink)]"
          >
            {name}
            <button
              type="button"
              onClick={() => removeSkillName(name)}
              className="text-[var(--muted)] hover:text-[var(--ink)]"
              aria-label={`Quitar ${name}`}
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </span>
        ))}
        <input
          id={id}
          type="text"
          value={query}
          onFocus={() => setIsOpen(true)}
          onBlur={() => setTimeout(() => setIsOpen(false), 150)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && trimmedQuery) {
              e.preventDefault();
              addSkillName(exactInCatalog ? exactInCatalog.name : trimmedQuery);
            }
          }}
          placeholder={placeholder}
          className="min-w-[160px] flex-1 border-0 bg-transparent py-0.5 text-sm text-[var(--ink)] focus:outline-none focus:ring-0"
        />
      </div>

      {isOpen && (suggestions.length > 0 || (trimmedQuery && !exactExistsInSelected)) && (
        <div className="absolute z-30 mt-1 max-h-52 w-full overflow-y-auto rounded-[var(--radius-s)] border border-[var(--line)] bg-[var(--surface)] py-1 shadow-lg">
          {suggestions.map((skill) => (
            <button
              key={skill.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                addSkillName(skill.name);
              }}
              className="flex w-full items-center justify-between px-3 py-2 text-left text-sm text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
            >
              <span>{skill.name}</span>
              <span className="text-xs text-[var(--muted)]">{skillCategoryLabel(skill.category)}</span>
            </button>
          ))}
          {trimmedQuery && !exactInCatalog && !exactExistsInSelected && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                addSkillName(trimmedQuery);
              }}
              className="flex w-full items-center gap-1.5 border-t border-[var(--line)] px-3 py-2 text-left text-sm font-semibold text-[var(--accent)] hover:bg-[var(--surface-subtle)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Crear skill &ldquo;{trimmedQuery}&rdquo; al guardar
            </button>
          )}
        </div>
      )}
    </div>
  );
}
