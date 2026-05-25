"use client";

import { useMemo, useState, type FormEvent } from "react";

import Button from "@/components/Button";
import { useCustomers } from "@/stores/customer-store";
import type { Customer } from "@seed/schema";

/**
 * CustomerPicker — replaces the free-form Customer ID input on the return
 * form. Reads the merged seed+runtime list from useCustomers() and gives
 * cashiers an inline footer to add a brand-new customer without leaving
 * the page.
 *
 * Shape:
 *   - Collapsed: a button-styled field showing the picked customer's name +
 *     id chip, or "Select customer" if none.
 *   - Expanded: search input + filtered list + "+ Add new customer" footer.
 *     Picking a row collapses the picker and fires onSelect(customer).
 *   - Add form: name required; email + phone optional. Saving auto-selects
 *     the new customer.
 */

export interface CustomerPickerProps {
  /** Currently selected customer id, or empty string when none. */
  value: string;
  /** Called with the picked customer, or null when the cashier clears the
   *  selection. Caller can decide whether to autofill secondary fields
   *  (e.g. email) from the customer. */
  onSelect: (customer: Customer | null) => void;
  disabled?: boolean;
}

export default function CustomerPicker({
  value,
  onSelect,
  disabled,
}: CustomerPickerProps) {
  const { customers, findCustomer } = useCustomers();
  const [open, setOpen] = useState(false);

  const selected = value ? findCustomer(value) : undefined;

  // Display label for the collapsed field.
  const fieldLabel = selected ? selected.name : "Select customer";
  const fieldSub = selected
    ? selected.email
      ? `${selected.id} · ${selected.email}`
      : selected.id
    : "Pick from the list or add a new one";

  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs text-ink-soft">Customer</span>
      <div className="flex flex-col">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          disabled={disabled}
          className="
            h-14 px-4 flex items-center justify-between gap-3
            bg-(--surface-soft) border border-hairline text-left
            focus-visible:outline-none
            focus-visible:ring-2 focus-visible:ring-(--accent)
            focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface)
            disabled:opacity-50 disabled:cursor-not-allowed
          "
        >
          <span className="flex-1 min-w-0 flex flex-col">
            <span className="text-sm font-medium text-ink truncate">
              {fieldLabel}
            </span>
            <span className="text-xs text-ink-soft tabular-nums truncate">
              {fieldSub}
            </span>
          </span>
          <span className="flex items-center gap-2 shrink-0">
            {selected && !disabled && (
              <span
                role="button"
                tabIndex={0}
                aria-label="Clear selection"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    onSelect(null);
                  }
                }}
                className="
                  inline-flex items-center justify-center w-7 h-7
                  text-ink-soft hover:text-ink rounded-full
                  focus-visible:outline-none
                  focus-visible:ring-2 focus-visible:ring-(--accent)
                "
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </span>
            )}
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`text-ink-soft transition-transform ${open ? "rotate-180" : ""}`}
              aria-hidden="true"
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </span>
        </button>

        {open && (
          <PickerPanel
            customers={customers}
            selectedId={value}
            onPick={(customer) => {
              onSelect(customer);
              setOpen(false);
            }}
          />
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Panel — list + add form. Lives only while the picker is open so its local
// state (search query + add-form fields) is naturally reset on each open.
// ---------------------------------------------------------------------------

interface PickerPanelProps {
  customers: Customer[];
  selectedId: string;
  onPick: (customer: Customer) => void;
}

function PickerPanel({ customers, selectedId, onPick }: PickerPanelProps) {
  const [query, setQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const { addCustomer } = useCustomers();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) => {
      if (c.name.toLowerCase().includes(q)) return true;
      if (c.id.toLowerCase().includes(q)) return true;
      if (c.email && c.email.toLowerCase().includes(q)) return true;
      if (c.phone && c.phone.toLowerCase().includes(q)) return true;
      return false;
    });
  }, [customers, query]);

  return (
    <div className="border-x border-b border-hairline bg-(--surface) flex flex-col">
      {/* Search */}
      <div className="p-3 border-b border-hairline">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, email, id…"
          aria-label="Search customers"
          className="h-10 w-full px-3 bg-(--surface-soft) border border-hairline text-ink placeholder:text-(--ink-muted) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
        />
      </div>

      {/* List */}
      <div className="max-h-72 overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="p-4">
            <p className="text-sm text-(--ink-muted)">
              {customers.length === 0
                ? "No customers yet — add one below."
                : "No customers match the search."}
            </p>
          </div>
        ) : (
          <ul role="list">
            {filtered.map((customer) => {
              const isSelected = customer.id === selectedId;
              return (
                <li key={customer.id}>
                  <button
                    type="button"
                    onClick={() => onPick(customer)}
                    aria-pressed={isSelected}
                    className={`
                      w-full text-left px-4 py-2.5
                      border-b border-hairline last:border-b-0
                      focus-visible:outline-none
                      focus-visible:ring-2 focus-visible:ring-(--accent)
                      focus-visible:ring-inset
                      ${isSelected ? "bg-(--surface-soft)" : "active:bg-(--surface-soft)"}
                    `}
                  >
                    <div className="text-sm font-medium text-ink truncate">
                      {customer.name}
                    </div>
                    <div className="text-xs text-ink-soft tabular-nums truncate">
                      {customer.id}
                      {customer.email ? ` · ${customer.email}` : ""}
                      {customer.phone ? ` · ${customer.phone}` : ""}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Add-new footer */}
      <div className="border-t border-hairline">
        {addOpen ? (
          <AddCustomerForm
            onCancel={() => setAddOpen(false)}
            onCreate={(input) => {
              const created = addCustomer(input);
              onPick(created);
              setAddOpen(false);
            }}
          />
        ) : (
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="
              w-full h-12 px-4 inline-flex items-center justify-center gap-2
              text-sm font-medium text-(--accent)
              hover:bg-(--surface-soft)
              focus-visible:outline-none
              focus-visible:ring-2 focus-visible:ring-(--accent)
              focus-visible:ring-inset
            "
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Add new customer
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Inline add-customer form. Mounted only when the user opens it, so its local
// state resets cleanly on each invocation.
// ---------------------------------------------------------------------------

interface AddCustomerFormProps {
  onCancel: () => void;
  onCreate: (input: { name: string; email?: string; phone?: string }) => void;
}

function AddCustomerForm({ onCancel, onCreate }: AddCustomerFormProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Name is required.");
      return;
    }
    onCreate({
      name: trimmedName,
      email: email.trim() || undefined,
      phone: phone.trim() || undefined,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="p-4 flex flex-col gap-3"
      aria-label="Add a new customer"
    >
      <Field
        label="Name"
        required
        value={name}
        onChange={(v) => {
          setName(v);
          if (error) setError(null);
        }}
        autoFocus
        placeholder="Full name"
      />
      <Field
        label="Email (optional)"
        type="email"
        value={email}
        onChange={setEmail}
        placeholder="customer@example.com"
      />
      <Field
        label="Phone (optional)"
        type="tel"
        value={phone}
        onChange={setPhone}
        placeholder="+1 555 0100"
      />
      {error && (
        <p className="text-xs text-(--verdict-block)" role="alert">
          {error}
        </p>
      )}
      <div className="flex items-center justify-end gap-2 pt-1">
        <Button size="sm" variant="subtle" type="button" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" variant="primary" type="submit">
          Save customer
        </Button>
      </div>
    </form>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  required?: boolean;
  autoFocus?: boolean;
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  required,
  autoFocus,
}: FieldProps) {
  const id = `customer-field-${label.replace(/\s+/g, "-").toLowerCase()}`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs text-ink-soft">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        autoFocus={autoFocus}
        autoComplete="off"
        className="
          h-10 px-3
          bg-(--surface-soft) border border-hairline
          text-ink text-sm
          placeholder:text-(--ink-muted)
          focus-visible:outline-none
          focus-visible:ring-2 focus-visible:ring-(--accent)
          focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface)
        "
      />
    </div>
  );
}
