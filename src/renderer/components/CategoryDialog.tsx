import { FormEvent, useState } from 'react';
import Dialog from './ui/Dialog';
import { categories } from '../lib/store';

type CategoryDialogProps = {
  open: boolean;
  onClose: () => void;
  onCreate?: (name: string) => void;
};

export default function CategoryDialog({
  open,
  onClose,
  onCreate,
}: CategoryDialogProps) {
  const [name, setName] = useState('');
  const existing = categories.use();
  const trimmed = name.trim();
  const taken = existing.includes(trimmed);

  const close = () => {
    setName('');
    onClose();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!trimmed || taken) return;
    categories.update((list) => [...list, trimmed]);
    onCreate?.(trimmed);
    close();
  };

  return (
    <Dialog open={open} onClose={close} title="New category">
      <form onSubmit={submit}>
        <label htmlFor="category-name" className="mb-2 block text-muted">
          Name
        </label>
        <input
          id="category-name"
          className="field w-full"
          placeholder="Reading now"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <p className="mt-2 min-h-6 text-sm text-danger" role="status">
          {taken ? 'You already have a category with this name.' : ''}
        </p>
        <div className="mt-4 flex gap-3">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!trimmed || taken}
          >
            Create category
          </button>
          <button type="button" className="btn btn-quiet" onClick={close}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}
