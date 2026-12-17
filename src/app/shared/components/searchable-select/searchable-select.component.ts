import { CommonModule } from '@angular/common';
import {
  ConnectedPosition,
  OverlayModule,
  ScrollStrategyOptions
} from '@angular/cdk/overlay';
import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  Output,
  ViewChild,
  computed,
  forwardRef,
  inject,
  signal
} from '@angular/core';
import { ControlValueAccessor, FormsModule, NG_VALUE_ACCESSOR } from '@angular/forms';

@Component({
  selector: 'app-searchable-select',
  standalone: true,
  imports: [CommonModule, FormsModule, OverlayModule],
  templateUrl: './searchable-select.component.html',
  styleUrls: ['./searchable-select.component.css'],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => SearchableSelectComponent),
      multi: true
    }
  ]
})
export class SearchableSelectComponent implements ControlValueAccessor {
  private readonly scrollStrategies = inject(ScrollStrategyOptions);

  @ViewChild('triggerBtn') triggerBtn?: ElementRef<HTMLButtonElement>;
  @ViewChild('searchInput') searchInput?: ElementRef<HTMLInputElement>;
  @ViewChild('optionsList') optionsList?: ElementRef<HTMLDivElement>;

  private readonly _options = signal<readonly any[]>([]);
  private readonly _value = signal<any>(null);
  private readonly _disabledInput = signal(false);
  private readonly _disabledByForm = signal(false);

  @Input()
  set options(val: readonly any[] | null | undefined) {
    this._options.set(Array.isArray(val) ? val : []);
  }
  get options(): readonly any[] {
    return this._options();
  }

  @Input() valueKey = 'id';
  @Input() labelKey = 'name';
  @Input() subLabelKey?: string;
  @Input() searchKeys: string[] = [];
  @Input() placeholder = 'Select...';
  @Input() searchPlaceholder = 'Search...';
  @Input() emptyText = 'No matches found';
  @Input() clearable = true;
  @Input() size: 'sm' | 'md' = 'md';
  @Input() hasError = false;
  @Input() inputId?: string;
  @Input() nullOptionLabel?: string;
  @Input() createLabel?: string;

  @Input()
  set disabled(val: boolean) {
    this._disabledInput.set(!!val);
  }
  get disabled(): boolean {
    return this._disabledInput() || this._disabledByForm();
  }

  @Output() selectionChange = new EventEmitter<any>();
  @Output() createClick = new EventEmitter<string>();

  readonly isOpen = signal(false);
  readonly searchQuery = signal('');
  readonly highlightedIndex = signal(-1);
  readonly panelWidth = signal(240);

  readonly scrollStrategy = this.scrollStrategies.reposition({ autoClose: false });

  readonly overlayPositions: ConnectedPosition[] = [
    {
      originX: 'start',
      originY: 'bottom',
      overlayX: 'start',
      overlayY: 'top',
      offsetY: 4
    },
    {
      originX: 'start',
      originY: 'top',
      overlayX: 'start',
      overlayY: 'bottom',
      offsetY: -4
    },
    {
      originX: 'end',
      originY: 'bottom',
      overlayX: 'end',
      overlayY: 'top',
      offsetY: 4
    },
    {
      originX: 'end',
      originY: 'top',
      overlayX: 'end',
      overlayY: 'bottom',
      offsetY: -4
    }
  ];

  readonly selectedOption = computed(() => {
    const val = this._value();
    if (val === null || val === undefined || val === '') {
      return null;
    }
    return this._options().find(opt => this.valuesEqual(this.getVal(opt), val)) ?? null;
  });

  readonly filteredOptions = computed(() => {
    const list = this._options();
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) {
      return list;
    }
    return list.filter(opt => {
      const candidates: string[] = [];
      const label = this.getLabel(opt);
      if (label) candidates.push(label);
      const sub = this.getSubLabel(opt);
      if (sub) candidates.push(sub);
      if (this.searchKeys && this.searchKeys.length > 0) {
        for (const key of this.searchKeys) {
          const v = this.readPath(opt, key);
          if (v !== null && v !== undefined && v !== '') {
            candidates.push(String(v));
          }
        }
      }
      return candidates.some(text => text.toLowerCase().includes(q));
    });
  });

  readonly hasValue = computed(() => {
    const val = this._value();
    return val !== null && val !== undefined && val !== '';
  });

  private onChange: (value: any) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(value: any): void {
    this._value.set(value === undefined ? null : value);
  }

  registerOnChange(fn: (value: any) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this._disabledByForm.set(isDisabled);
    if (isDisabled && this.isOpen()) {
      this.close();
    }
  }

  toggle(): void {
    if (this.disabled) {
      return;
    }
    if (this.isOpen()) {
      this.close();
    } else {
      this.open();
    }
  }

  open(): void {
    if (this.disabled) {
      return;
    }
    const width = this.triggerBtn?.nativeElement?.getBoundingClientRect().width ?? 240;
    this.panelWidth.set(Math.max(width, 220));
    this.searchQuery.set('');
    this.isOpen.set(true);

    const list = this.filteredOptions();
    const current = this._value();
    const selectedIdx = current !== null && current !== undefined
      ? list.findIndex(opt => this.valuesEqual(this.getVal(opt), current))
      : -1;
    this.highlightedIndex.set(selectedIdx >= 0 ? selectedIdx : (list.length > 0 ? 0 : -1));

    setTimeout(() => {
      this.searchInput?.nativeElement?.focus();
      this.scrollHighlightedIntoView();
    }, 0);
  }

  close(): void {
    if (!this.isOpen()) {
      return;
    }
    this.isOpen.set(false);
    this.searchQuery.set('');
    this.highlightedIndex.set(-1);
    this.onTouched();
  }

  onSearchInput(value: string): void {
    this.searchQuery.set(value);
    const list = this.filteredOptions();
    this.highlightedIndex.set(list.length > 0 ? 0 : -1);
  }

  selectOption(option: any): void {
    const val = this.getVal(option);
    this._value.set(val);
    this.onChange(val);
    this.selectionChange.emit(option);
    this.close();
    this.triggerBtn?.nativeElement?.focus();
  }

  selectNull(): void {
    this._value.set(null);
    this.onChange(null);
    this.selectionChange.emit(null);
    this.close();
    this.triggerBtn?.nativeElement?.focus();
  }

  clearSelection(event: MouseEvent): void {
    event.stopPropagation();
    event.preventDefault();
    if (this.disabled) {
      return;
    }
    this._value.set(null);
    this.onChange(null);
    this.selectionChange.emit(null);
    this.onTouched();
  }

  onCreateClick(event: MouseEvent): void {
    event.stopPropagation();
    event.preventDefault();
    const query = this.searchQuery().trim();
    this.close();
    this.createClick.emit(query);
  }

  onTriggerKeydown(event: KeyboardEvent): void {
    if (this.disabled) {
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
      if (!this.isOpen()) {
        event.preventDefault();
        this.open();
      }
    }
  }

  onSearchKeydown(event: KeyboardEvent): void {
    const list = this.filteredOptions();
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (list.length > 0) {
          const next = this.highlightedIndex() < list.length - 1 ? this.highlightedIndex() + 1 : 0;
          this.highlightedIndex.set(next);
          this.scrollHighlightedIntoView();
        }
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (list.length > 0) {
          const prev = this.highlightedIndex() > 0 ? this.highlightedIndex() - 1 : list.length - 1;
          this.highlightedIndex.set(prev);
          this.scrollHighlightedIntoView();
        }
        break;
      case 'Enter':
        event.preventDefault();
        if (this.highlightedIndex() >= 0 && this.highlightedIndex() < list.length) {
          this.selectOption(list[this.highlightedIndex()]);
        } else if (list.length === 1) {
          this.selectOption(list[0]);
        }
        break;
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        this.close();
        this.triggerBtn?.nativeElement?.focus();
        break;
      case 'Tab':
        this.close();
        break;
    }
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    if (this.isOpen()) {
      const width = this.triggerBtn?.nativeElement?.getBoundingClientRect().width ?? 240;
      this.panelWidth.set(Math.max(width, 220));
    }
  }

  getVal(option: any): any {
    if (option === null || option === undefined) {
      return null;
    }
    return this.readPath(option, this.valueKey);
  }

  getLabel(option: any): string {
    if (option === null || option === undefined) {
      return '';
    }
    const v = this.readPath(option, this.labelKey);
    return v !== null && v !== undefined ? String(v) : '';
  }

  getSubLabel(option: any): string {
    if (!this.subLabelKey || option === null || option === undefined) {
      return '';
    }
    const v = this.readPath(option, this.subLabelKey);
    return v !== null && v !== undefined ? String(v) : '';
  }

  isSelected(option: any): boolean {
    const val = this._value();
    if (val === null || val === undefined || val === '') {
      return false;
    }
    return this.valuesEqual(this.getVal(option), val);
  }

  trackByOption = (_index: number, option: any): any => {
    const v = this.getVal(option);
    return v !== null && v !== undefined ? v : _index;
  };

  private valuesEqual(a: any, b: any): boolean {
    if (a === b) return true;
    if (a === null || a === undefined || b === null || b === undefined) return false;
    return String(a) === String(b);
  }

  private readPath(obj: any, path: string): any {
    if (!path || obj === null || obj === undefined) {
      return undefined;
    }
    if (!path.includes('.')) {
      return obj[path];
    }
    return path.split('.').reduce((acc, part) => (acc != null ? acc[part] : undefined), obj);
  }

  private scrollHighlightedIntoView(): void {
    const container = this.optionsList?.nativeElement;
    if (!container) return;
    const idx = this.highlightedIndex();
    if (idx < 0) return;
    const item = container.querySelector(`[data-option-index="${idx}"]`) as HTMLElement | null;
    if (item) {
      item.scrollIntoView({ block: 'nearest' });
    }
  }
}
