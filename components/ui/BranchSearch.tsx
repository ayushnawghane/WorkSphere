import { inputClass } from "@/components/ui/Field";
import { cn } from "@/lib/utils";

interface Person {
  employee_name: string;
  employee_code: string;
  branch_id: string | null;
  branch_name: string | null;
}

export interface PeopleFilter {
  search: string;
  branchId: string;
}

export function matchesFilter(person: Person, { search, branchId }: PeopleFilter): boolean {
  const text = search.trim().toLowerCase();
  return (
    (!branchId || person.branch_id === branchId) &&
    (!text || `${person.employee_name} ${person.employee_code}`.toLowerCase().includes(text))
  );
}

/** Name search, plus a branch filter when the people listed are in more than one. */
export function BranchSearch({
  people,
  value,
  onChange,
}: {
  people: Person[];
  value: PeopleFilter;
  onChange: (value: PeopleFilter) => void;
}) {
  const branches = [
    ...new Map(people.flatMap((p) => (p.branch_id && p.branch_name ? [[p.branch_id, p.branch_name]] : []))),
  ].sort((a, b) => a[1].localeCompare(b[1]));
  const several = branches.length > 1;

  return (
    <div className={cn("grid gap-2", several && "grid-cols-2")}>
      <input
        className={inputClass}
        type="search"
        aria-label="Search by name or code"
        placeholder="Name or code"
        value={value.search}
        onChange={(e) => onChange({ ...value, search: e.target.value })}
      />
      {several && (
        <select
          className={inputClass}
          aria-label="Branch"
          value={value.branchId}
          onChange={(e) => onChange({ ...value, branchId: e.target.value })}
        >
          <option value="">All branches</option>
          {branches.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
