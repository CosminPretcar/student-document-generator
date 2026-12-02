import type { FormEvent } from 'react';

export interface DocumentFilterValues {
  search: string;
  course: string;
  from: string;
  to: string;
}

interface DocumentFiltersProps {
  values: DocumentFilterValues;
  onApply: (values: DocumentFilterValues) => void;
  onClear: () => void;
}

export function DocumentFilters({
  values,
  onApply,
  onClear,
}: DocumentFiltersProps) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onApply({
      search: String(form.get('search') ?? '').trim(),
      course: String(form.get('course') ?? '').trim(),
      from: String(form.get('from') ?? ''),
      to: String(form.get('to') ?? ''),
    });
  }

  return (
    <form className="admin-filters" onSubmit={submit}>
      <div className="admin-filter-field admin-filter-field--search">
        <label htmlFor="admin-search">Search student</label>
        <input
          id="admin-search"
          name="search"
          type="search"
          defaultValue={values.search}
          placeholder="Name or email"
        />
      </div>
      <div className="admin-filter-field">
        <label htmlFor="admin-course">Course</label>
        <input
          id="admin-course"
          name="course"
          type="text"
          defaultValue={values.course}
          placeholder="Any course"
          maxLength={150}
        />
      </div>
      <div className="admin-filter-field">
        <label htmlFor="admin-from">Generated from</label>
        <input id="admin-from" name="from" type="date" defaultValue={values.from} />
      </div>
      <div className="admin-filter-field">
        <label htmlFor="admin-to">Generated to</label>
        <input id="admin-to" name="to" type="date" defaultValue={values.to} />
      </div>
      <div className="admin-filter-actions">
        <button className="button button--primary" type="submit">
          Apply filters
        </button>
        <button className="admin-clear-button" type="button" onClick={onClear}>
          Clear
        </button>
      </div>
    </form>
  );
}
