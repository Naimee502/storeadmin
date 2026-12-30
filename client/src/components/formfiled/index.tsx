import React, { useState } from 'react';
import {
  FaCalendarAlt,
  FaClock,
  FaLock,
  FaEnvelope,
  FaPhone,
  FaMapMarkerAlt,
  FaHashtag,
  FaCheckSquare,
  FaDotCircle,
  FaImage,
  FaCaretDown,
  FaPlus,
  FaTrashAlt,
  FaHistory,
} from 'react-icons/fa';
import Select, { components, type MultiValue, type SingleValue } from 'react-select';
import CreatableSelect from 'react-select/creatable';
import { useIsCompact } from '../formpage/density';
import { useFieldVisible } from "../../hooks/useformmode";

export type InputType =
  | 'text'
  | 'email'
  | 'password'
  | 'date'
  | 'datetime-local'
  | 'time'
  | 'number'
  | 'tel'
  | 'url'
  | 'checkbox'
  | 'radio'
  | 'file'
  | 'select'
  | 'multiselect';

interface Option {
  label: string;
  value: string;
}

interface FormFieldProps {
  label: string;
  name?: string;
  type?: InputType;
  value?: any;
  onChange: (e: React.ChangeEvent<any> | { target: { name: string; value: any } }) => void;
  options?: Option[];
  error?: string;
  placeholder?: string;
  accept?: string;
  className?: string;
  previewUrl?: string | null;
  /** type="file" only — lets the picker select more than one file at once. */
  multiple?: boolean;
  multiline?: boolean;
  searchable?: boolean;
  icon?: React.ReactNode;
  disabled?: boolean;
  addable?: boolean;
  onAddNew?: () => void;
  required?: boolean;
  /** Optional history list shown inside the dropdown. */
  historyTitle?: string;
  historyHeaders?: string[];
  historyRows?: string[][];
  historyEmptyText?: string;
  /** Plain text/email/password inputs: native autocomplete hint. */
  autoComplete?: string;
  /** Block password-manager autofill: read-only until focused. */
  noAutofill?: boolean;
  /** Multiselect: one line ("Sales +2") with ticks in the list, so the box never grows. */
  collapsed?: boolean;
  /** Select / multiselect: offers "Add" for a typed value not in the list. */
  onCreate?: (text: string) => void;
  /** Select / multiselect: a remove icon on each option, asked once before it runs. */
  onRemoveOption?: (value: string) => void;
}

const defaultIcons: Partial<Record<InputType, React.ReactNode>> = {
  text: <FaHashtag />,
  email: <FaEnvelope />,
  password: <FaLock />,
  date: <FaCalendarAlt />,
  time: <FaClock />,
  number: <FaHashtag />,
  tel: <FaPhone />,
  url: <FaMapMarkerAlt />,
  checkbox: <FaCheckSquare />,
  radio: <FaDotCircle />,
  file: <FaImage />,
  select: <FaCaretDown />,
  multiselect: <FaCaretDown />,
};

// Shared mini history table (used inside dropdown menu + standalone panel)
export const HistoryTable = ({ headers, rows, emptyText }: { headers?: string[]; rows?: string[][]; emptyText?: string }) => (
  rows && rows.length > 0 ? (
    <table className="min-w-full text-xs">
      <thead className="bg-indigo-50 text-gray-600 sticky top-0">
        <tr>
          {(headers || []).map((h, i) => (
            <th key={i} className={`px-2.5 py-1.5 font-semibold whitespace-nowrap ${i === 0 ? 'text-left' : 'text-right'}`}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, ri) => (
          <tr key={ri} className="border-t border-gray-100">
            {row.map((cell, ci) => (
              <td key={ci} className={`px-2.5 py-1.5 whitespace-nowrap ${ci === 0 ? 'text-left font-medium' : 'text-right'}`}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  ) : (
    <div className="px-3 py-2.5 text-xs text-gray-400">{emptyText || 'No history found.'}</div>
  )
);

// History icon shown in the select control (next to clear and dropdown arrow)
// Collapsed multiselect: first label and a count instead of a chip per value.
const CollapsedValues = (props: any) => {
  const picked = props.getValue();
  if (!picked.length) return <components.ValueContainer {...props} />;
  const input = Array.isArray(props.children) ? props.children[props.children.length - 1] : null;
  return (
    <components.ValueContainer {...props}>
      <span className="truncate text-[13px] text-slate-800">
        {picked[0].label}
        {picked.length > 1 && <span className="ml-1 font-semibold text-indigo-600">+{picked.length - 1}</span>}
      </span>
      {input}
    </components.ValueContainer>
  );
};
// Dragging the chips' scrollbar must not open the dropdown.
const ScrollingValues = (props: any) => (
  <components.ValueContainer
    {...props}
    innerProps={{
      ...props.innerProps,
      onMouseDown: (e: React.MouseEvent<HTMLDivElement>) => {
        if (e.target === e.currentTarget && e.nativeEvent.offsetY >= e.currentTarget.clientHeight) e.stopPropagation();
      },
    }}
  />
);
const TickOption = (props: any) => (
  <components.Option {...props}>
    <span className="flex items-center gap-2">
      <input type="checkbox" readOnly checked={props.isSelected} className="h-3.5 w-3.5 accent-indigo-600" />
      {props.label}
    </span>
  </components.Option>
);

/** Option with a remove icon; the row itself asks before removing. */
const RemovableOption = (props: any) => {
  const [asking, setAsking] = useState(false);
  const stop = (run: () => void) => (e: React.MouseEvent) => { e.preventDefault(); e.stopPropagation(); run(); };
  if (props.data.__isNew__) {
    return (
      <components.Option {...props}>
        <span className="flex items-center gap-2 font-medium text-indigo-600"><FaPlus size={11} /> {props.children}</span>
      </components.Option>
    );
  }
  if (asking) {
    return (
      <div className="flex items-center justify-between gap-2 bg-rose-50 px-2.5 py-1.5 text-[13px]" onMouseDown={stop(() => {})}>
        <span className="min-w-0 truncate text-slate-700">Remove {props.label}?</span>
        <span className="flex shrink-0 gap-1.5">
          <button type="button" className="rounded bg-rose-600 px-2 py-0.5 text-[12px] font-medium text-white hover:bg-rose-700 cursor-pointer"
            onClick={stop(() => { setAsking(false); props.selectProps.onRemoveOption(props.data.value); })}>Remove</button>
          <button type="button" className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[12px] text-slate-600 hover:bg-slate-50 cursor-pointer"
            onClick={stop(() => setAsking(false))}>Keep</button>
        </span>
      </div>
    );
  }
  return (
    <components.Option {...props}>
      <span className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate">{props.children}</span>
        <button type="button" tabIndex={-1} title={`Remove ${props.label}`} aria-label={`Remove ${props.label}`}
          className={`shrink-0 rounded p-1 cursor-pointer ${props.isSelected ? "text-white/80 hover:text-white" : "text-slate-300 hover:bg-rose-50 hover:text-rose-600"}`}
          onMouseDown={stop(() => {})} onClick={stop(() => setAsking(true))}>
          <FaTrashAlt size={11} />
        </button>
      </span>
    </components.Option>
  );
};

const IndicatorsWithHistory = (props: any) => {
  const { historyTitle, onHistoryToggle, menuIsOpen } = props.selectProps as {
    historyTitle?: string;
    onHistoryToggle?: () => void;
    menuIsOpen?: boolean;
  };
  return (
    <components.IndicatorsContainer {...props}>
      {historyTitle && onHistoryToggle && !menuIsOpen && (
        <div
          title={historyTitle}
          onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); onHistoryToggle(); }}
          className="px-2 flex items-center cursor-pointer text-indigo-400 hover:text-indigo-600"
        >
          <FaHistory size={14} />
        </div>
      )}
      {props.children}
    </components.IndicatorsContainer>
  );
};

// Custom Dropdown Footer
const DropdownFooter = (props: any) => {
  const { addable, onAddNew } = props.selectProps as {
    addable?: boolean;
    onAddNew?: () => void;
  };

  return (
    <>
      <components.MenuList {...props}>{props.children}</components.MenuList>
      {addable && onAddNew && (
        <div
          onClick={() => {
            // Close the dropdown before opening the Add-New modal
            (document.activeElement as HTMLElement)?.blur();
            onAddNew();
          }}
          className="px-3 py-2 flex items-center gap-2 text-blue-600 cursor-pointer hover:bg-blue-50 border-t"
        >
          <FaPlus size={12} /> <span className="text-sm font-medium">Add New</span>
        </div>
      )}
    </>
  );
};

const FormFieldInner: React.FC<FormFieldProps> = ({
  label,
  name,
  type = 'text' as InputType,
  value,
  onChange,
  options = [],
  error,
  placeholder,
  accept,
  className = '',
  previewUrl = null,
  multiple = false,
  multiline = false,
  // One dropdown everywhere: searchable unless a caller asks for the plain one.
  searchable = true,
  icon,
  disabled,
  addable = false,
  onAddNew,
  required,
  historyTitle,
  historyHeaders,
  historyRows,
  historyEmptyText,
  autoComplete,
  noAutofill = false,
  collapsed = false,
  onCreate,
  onRemoveOption,
}) => {
  const [lockedForAutofill, setLockedForAutofill] = useState(noAutofill);
  // Inside a <FormPage>: shorter inputs and smaller labels (desktop density).
  const compact = useIsCompact();
  // Standalone history panel (opened via the clock icon in the select control)
  const [historyOpen, setHistoryOpen] = useState(false);

  // Close history when value changes (e.g., dropdown selection)
  React.useEffect(() => { setHistoryOpen(false); }, [value]);
  // Menu side and height from the space around the box, so the list and "Add New" stay on screen.
  const boxRef = React.useRef<HTMLDivElement>(null);
  const [menuPlace, setMenuPlace] = React.useState<{ placement: 'top' | 'bottom'; max: number }>({ placement: 'bottom', max: 240 });
  const placeMenu = () => {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r) return;
    const extra = addable && onAddNew ? 44 : 8;
    const below = window.innerHeight - r.bottom - 12 - extra;
    const above = r.top - 12 - extra;
    const top = below < 240 && above > below;
    setMenuPlace({ placement: top ? 'top' : 'bottom', max: Math.max(120, Math.min(240, top ? above : below)) });
  };

  const isCheckbox = type === 'checkbox';
  const isRadio = type === 'radio';
  const isFile = type === 'file';
  // A searchable dropdown stays a dropdown when empty, so "Add New" is still there.
  const isSelect = type === 'select' && (options.length > 0 || !!searchable || !!addable);
  const isMultiSelect = type === 'multiselect' && (options.length > 0 || !!searchable || !!addable);
  const finalIcon = icon ?? defaultIcons[type];

  const renderInput = () => {
    if (multiline) {
      return (
        <textarea
          id={name}
          name={name}
          value={value ?? ''}
          onChange={onChange}
          disabled={disabled}
          required={required}
          placeholder={placeholder}
          className={`w-full p-2 text-sm outline-none bg-transparent ${className}`}
        />
      );
    }

    if ((isSelect || isMultiSelect) && searchable) {
      const SelectWithCustom = (onCreate ? CreatableSelect : Select) as any;
      // Chips stay on one line and scroll sideways, so the box keeps its height.
      const chipScroll = isMultiSelect ? { flexWrap: 'nowrap', overflowX: 'auto', overflowY: 'hidden', padding: 0, margin: '0 0 0 8px' } : {};
      return (
        <div className="relative" ref={boxRef}>
        <SelectWithCustom
          inputId={name}
          name={name}
          options={options}
          isDisabled={disabled}
          value={
            isMultiSelect
              ? options.filter((opt) => (value || []).map(String).includes(String(opt.value)))
              : options.find((opt) => String(opt.value) === String(value ?? "")) || null
          }
          onChange={(selected: MultiValue<Option> | SingleValue<Option>) => {
          if (isMultiSelect) {
            const selectedArray = selected as MultiValue<Option>;
            onChange({
              target: {
                name,
                value: selectedArray ? selectedArray.map((opt) => opt.value) : [],
              },
            });
          } else {
            const selectedOption = selected as SingleValue<Option>;
            onChange({
              target: {
                name,
                value: selectedOption?.value || "",
              },
            });
          }
        }}
          isClearable
          isSearchable
          {...(onCreate ? { onCreateOption: onCreate, formatCreateLabel: (v: string) => `Add "${v}"` } : {})}
          isMulti={isMultiSelect}
          placeholder={placeholder || `Select ${label}`}
          components={{
            MenuList: DropdownFooter, IndicatorsContainer: IndicatorsWithHistory, IndicatorSeparator: () => null,
            ...(onRemoveOption ? { Option: RemovableOption } : {}),
            ...(isMultiSelect && collapsed ? { ValueContainer: CollapsedValues, Option: TickOption } : isMultiSelect ? { ValueContainer: ScrollingValues } : {}),
          }}
          {...(isMultiSelect && collapsed ? { hideSelectedOptions: false, closeMenuOnSelect: false } : {})}
          onRemoveOption={onRemoveOption}
          addable={addable}
          onAddNew={onAddNew}
          historyTitle={historyTitle}
          historyHeaders={historyHeaders}
          historyRows={historyRows}
          historyEmptyText={historyEmptyText}
          onHistoryToggle={() => setHistoryOpen((s) => !s)}
          onMenuOpen={() => {
            placeMenu();
            setHistoryOpen(false);
            // Nothing to pick yet: go straight to Add New.
            if (!options.length && addable && onAddNew) {
              (document.activeElement as HTMLElement)?.blur();
              onAddNew();
            }
          }}
          noOptionsMessage={({ inputValue }: { inputValue: string }) => (isMultiSelect && options.length && !inputValue ? "All selected" : "No options")}
          menuPortalTarget={typeof document !== 'undefined' ? document.body : undefined}
          menuPosition="fixed"
          menuPlacement={menuPlace.placement}
          maxMenuHeight={menuPlace.max}
          menuShouldScrollIntoView={false}
          styles={{
            menuPortal: (base: any) => ({ ...base, zIndex: 9999 }),
            noOptionsMessage: (base: any) => ({ ...base, fontSize: 12, padding: '6px 10px' }),
            valueContainer: (base: any) => ({ ...base, ...chipScroll }),
            multiValue: (base: any) => ({ ...base, flexShrink: 0 }),
            ...(compact
              ? {
                  control: (base: any, st: any) => ({
                    ...base,
                    minHeight: 32,
                    fontSize: 13,
                    borderRadius: 6,
                    borderColor: error ? '#ef4444' : st.isFocused ? '#6366f1' : '#cbd5e1',
                    boxShadow: st.isFocused ? '0 0 0 1px #6366f1' : 'none',
                  }),
                  valueContainer: (base: any) => ({ ...base, padding: '0 8px', flexWrap: 'nowrap', ...chipScroll }),
                  placeholder: (base: any) => ({ ...base, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }),
                  singleValue: (base: any) => ({ ...base, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }),
                  input: (base: any) => ({ ...base, margin: 0, padding: 0 }),
                  dropdownIndicator: (base: any) => ({ ...base, padding: 4 }),
                  clearIndicator: (base: any) => ({ ...base, padding: 4 }),
                  option: (base: any) => ({ ...base, fontSize: 13, padding: '6px 10px' }),
                }
              : {}),
            ...(isMultiSelect && collapsed
              ? {
                  valueContainer: (base: any) => ({ ...base, flexWrap: 'nowrap', padding: '0 8px' }),
                  option: (base: any, st: any) => ({ ...base, fontSize: 13, padding: '6px 10px', color: '#1e293b', backgroundColor: st.isFocused ? '#eef2ff' : 'white' }),
                }
              : {}),
          }}
        />
        {historyOpen && historyTitle && (
          <div className="absolute left-0 right-0 top-full mt-1 z-[9998] bg-white border border-indigo-200 rounded-lg shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-3 py-2 bg-indigo-50 border-b border-indigo-100">
              <span className="flex items-center gap-2 text-xs font-bold text-indigo-700">
                <FaHistory size={12} /> {historyTitle}
              </span>
              <span
                onClick={() => setHistoryOpen(false)}
                className="text-gray-400 hover:text-gray-600 cursor-pointer text-sm leading-none px-1"
              >
                ✕
              </span>
            </div>
            <div className="max-h-48 overflow-y-auto">
              <HistoryTable headers={historyHeaders} rows={historyRows} emptyText={historyEmptyText} />
            </div>
          </div>
        )}
        </div>
      );
    }

    if ((isSelect || isMultiSelect) && !searchable) {
      return (
        <select
          id={name}
          name={name}
          multiple={isMultiSelect}
          value={value}
          onChange={(e) => {
            const selected = Array.from(e.target.selectedOptions).map((opt) => opt.value);
            onChange({
              target: { name, value: isMultiSelect ? selected : e.target.value },
            });
          }}
          disabled={disabled}
          required={required}
          className={compact
            ? `w-full h-8 text-[13px] bg-white border border-slate-300 rounded-md px-2 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 ${className}`
            : `w-full text-sm bg-white border border-gray-300 rounded-lg px-3 py-2 outline-none ${className}`}
        >
          {!isMultiSelect && <option value="">Select {label}</option>}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      );
    }

    if (isRadio) {
      return (
        <div className="flex flex-wrap gap-4">
          {options.map((opt) => (
            <label key={opt.value} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name={name}
                value={opt.value}
                checked={value === opt.value}
                onChange={onChange}
              />
              {opt.label}
            </label>
          ))}
        </div>
      );
    }

    if (isCheckbox) {
      return (
        <input
          type="checkbox"
          id={name}
          name={name}
          checked={Boolean(value)}
          onChange={(e) =>
            onChange({
              target: { name, value: e.target.checked },
            })
          }
          className="h-5 w-5"
        />
      );
    }

    if (isFile) {
      // File input only; the preview is shown separately.
      return (
        <input
          type="file"
          id={name}
          name={name}
          accept={accept}
          multiple={multiple}
          onChange={onChange}
          disabled={disabled}
          className={compact
            ? 'w-full cursor-pointer text-xs text-transparent file:mr-2 file:rounded file:border-0 file:bg-slate-100 file:px-2 file:py-1 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-200'
            : 'w-full text-sm'}
        />
      );
    }

    // Native date input follows browser locale, so overlay a DD/MM/YYYY label on it.
    if (type === 'date') {
      const raw = value ?? '';
      // Accepts YYYY-MM-DD, a Date or an epoch.
      let ymd = String(raw);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd) && raw !== '') {
        const d = new Date(/^\d+$/.test(ymd) ? Number(ymd) : ymd);
        ymd = isNaN(d.getTime())
          ? ''
          : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
              d.getDate()
            ).padStart(2, '0')}`;
      }
      const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const shown = m ? `${m[3]}/${m[2]}/${m[1]}` : '';
      return (
        <span className="relative flex-1 flex items-center">
          <span
            aria-hidden
            className={`pointer-events-none absolute inset-y-0 left-0 flex items-center text-sm ${
              shown ? 'text-gray-900' : 'text-gray-400'
            }`}
          >
            {shown || 'DD/MM/YYYY'}
          </span>
          <input
            id={name}
            name={name}
            type="date"
            value={ymd}
            onChange={onChange}
            disabled={disabled}
            required={required}
            // Hide the native glyphs and focus highlight so they don't show through the overlay.
            className={`w-full text-sm bg-transparent outline-none text-transparent [&::-webkit-datetime-edit]:opacity-0 ${className}`}
          />
        </span>
      );
    }

    return (
      <input
        id={name}
        name={name}
        type={type}
        value={value ?? ''}
        onChange={onChange}
        disabled={disabled}
        required={required}
        placeholder={placeholder ?? (type === 'number' ? '0' : placeholder)}
        accept={accept}
        autoComplete={autoComplete ?? (noAutofill ? (type === 'password' ? 'new-password' : 'off') : undefined)}
        readOnly={noAutofill && lockedForAutofill}
        onFocus={noAutofill ? () => setLockedForAutofill(false) : undefined}
        data-lpignore={noAutofill ? 'true' : undefined}
        data-1p-ignore={noAutofill ? 'true' : undefined}
        className={`w-full text-sm bg-transparent outline-none ${className}`}
      />
    );
  };

  if (compact) {
    return (
      <div className="flex w-full flex-col gap-0.5">
        {label && (
          <label htmlFor={name} className="text-[12px] font-medium text-slate-600">
            {label}
            {required && <span className="ml-0.5 text-rose-500">*</span>}
          </label>
        )}
        {(isSelect || isMultiSelect || isCheckbox || isRadio) ? (
          renderInput()
        ) : (
          <div
            className={`flex items-center gap-2 rounded-md border bg-white px-2.5 ${
              multiline ? 'py-1.5' : 'h-8'
            } [&_input]:text-[13px] [&_textarea]:text-[13px] ${
              disabled ? 'bg-slate-50' : ''
            } ${
              error
                ? 'border-rose-400 focus-within:ring-1 focus-within:ring-rose-400'
                : 'border-slate-300 focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500'
            }`}
          >
            {finalIcon && <span className="text-[11px] text-slate-400">{finalIcon}</span>}
            {renderInput()}
          </div>
        )}
        {error && <p className="text-[11px] leading-tight text-rose-600">{error}</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full gap-1">
      <label htmlFor={name} className="text-sm font-medium text-gray-700">
        {label}
      </label>

      {(isSelect || isMultiSelect|| isCheckbox || isRadio) ? (
        renderInput()
      ) : (
        <div
          className={`flex items-center gap-2 border rounded-lg px-3 py-2 focus-within:ring-2 focus-within:ring-blue-500 ${
            error ? 'border-red-500' : 'border-gray-300'
          }`}
        >
          {finalIcon && (
            <span className="text-gray-400">{finalIcon}</span>
          )}
          {renderInput()}
        </div>
      )}

      {error && <p className="text-red-600 text-xs">{error}</p>}
    </div>
  );
};

// Hidden when a surrounding <FormRules> has this field switched off.
const FormField: React.FC<FormFieldProps> = (props) =>
  useFieldVisible(props.name) ? <FormFieldInner {...props} /> : null;

export default FormField;
